import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from './app';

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

