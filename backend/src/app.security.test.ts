import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from './app';
import { parseTrustProxy, validateRequiredEnv } from './config/env';

let server: http.Server;
let baseUrl = '';

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to obtain ephemeral server address');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

test('GET /api/health returns 200 with Helmet security headers and hides x-powered-by', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
  const body = (await res.json()) as { status?: string; service?: string };
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'gwanglab-backend');
});

test('protected routes return 401 when unauthenticated', async () => {
  const endpoints: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/auth/me' },
    { method: 'PUT', path: '/api/users/profile', body: { name: 'QA' } },
    { method: 'GET', path: '/api/users/export' },
    { method: 'GET', path: '/api/skin-profile' },
    { method: 'GET', path: '/api/scans' },
    { method: 'GET', path: '/api/scans/cv-status' },
    { method: 'POST', path: '/api/scans/validate', body: { imageBase64: 'AAAA' } },
    { method: 'POST', path: '/api/scans/analyze', body: { imageBase64: 'AAAA' } },
    { method: 'GET', path: '/api/routines' },
    { method: 'POST', path: '/api/routines/generate', body: {} },
    { method: 'GET', path: '/api/routine-logs' },
    { method: 'POST', path: '/api/ai/chat', body: { message: 'hello' } },
    { method: 'GET', path: '/api/ingredients' },
    { method: 'GET', path: '/api/products/wishlist' },
    { method: 'GET', path: '/api/notifications/preferences' },
  ];

  for (const ep of endpoints) {
    const res = await fetch(`${baseUrl}${ep.path}`, {
      method: ep.method,
      headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
      body: ep.body ? JSON.stringify(ep.body) : undefined,
    });
    assert.equal(res.status, 401, `Expected 401 for ${ep.method} ${ep.path}, got ${res.status}`);
  }
});

test('CORS allowlist allows origin-less requests and blocks disallowed origins', async () => {
  const noOriginRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(noOriginRes.status, 200);

  const evilOriginRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://evil.example' },
  });
  assert.notEqual(evilOriginRes.headers.get('access-control-allow-origin'), 'https://evil.example');
});

test('JSON payload limits allow 1.5MB on /api/scans (hits auth 401) and reject 1.5MB on /api/auth/login with 413', async () => {
  const payload = JSON.stringify({ imageBase64: 'A'.repeat(1_500_000) });

  const scansRes = await fetch(`${baseUrl}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
  assert.equal(scansRes.status, 401);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
  assert.equal(loginRes.status, 413);
});

test('malformed JSON body returns 400 without leaking a stack trace', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email": bad json',
  });
  assert.equal(res.status, 400);
  const text = await res.text();
  assert.ok(!text.includes('node_modules'));
  assert.ok(!text.includes('\n    at '));
});

test('parseTrustProxy returns safe numeric hop counts and defaults safely by environment', () => {
  assert.equal(parseTrustProxy(undefined, 'production'), 1);
  assert.equal(parseTrustProxy(undefined, 'development'), false);
  assert.equal(parseTrustProxy('false', 'production'), false);
  assert.equal(parseTrustProxy('0', 'production'), false);
  assert.equal(parseTrustProxy('true', 'development'), 1);
  assert.equal(parseTrustProxy('2', 'production'), 2);
});

test('validateRequiredEnv rejects ALLOW_DEV_RESET_CODE=true in production', () => {
  const prev = {
    NODE_ENV: process.env.NODE_ENV,
    ALLOW_DEV_RESET_CODE: process.env.ALLOW_DEV_RESET_CODE,
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };
  try {
    process.env.NODE_ENV = 'production';
    process.env.ALLOW_DEV_RESET_CODE = 'true';
    process.env.MONGODB_URI = 'mongodb://localhost:27017/test';
    process.env.JWT_SECRET = 'test-only-placeholder-not-a-secret';
    process.env.GEMINI_API_KEY = 'test-only-placeholder-not-a-secret';
    assert.throws(() => validateRequiredEnv(), /ALLOW_DEV_RESET_CODE/);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('trust proxy=1 accepts X-Forwarded-For without express-rate-limit validation errors', async () => {
  const prevTrustProxy = process.env.TRUST_PROXY;
  let proxyServer: http.Server | undefined;
  try {
    process.env.TRUST_PROXY = '1';
    const proxyApp = createApp();
    assert.equal(proxyApp.get('trust proxy'), 1);
    proxyServer = http.createServer(proxyApp);
    await new Promise<void>((resolve) => proxyServer!.listen(0, '127.0.0.1', () => resolve()));
    const addr = proxyServer.address();
    assert.ok(addr && typeof addr !== 'string');
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.10',
      },
      body: '{}',
    });
    assert.notEqual(res.status, 500);
    assert.ok([400, 401, 429].includes(res.status));
  } finally {
    if (prevTrustProxy === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrustProxy;
    if (proxyServer) {
      await new Promise<void>((resolve, reject) =>
        proxyServer!.close((err) => (err ? reject(err) : resolve()))
      );
    }
  }
});

