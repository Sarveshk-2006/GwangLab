import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../utils/validation';
import {
  checkCvServiceHealth,
  CvValidateResponse,
  validateAndExtractWithCv,
} from './cvService';

const SAMPLE_VALID_RESPONSE: CvValidateResponse = {
  landmarkCount: 478,
  quality: {
    passed: true,
    issues: [],
    metrics: {
      width: 864,
      height: 1152,
      faceCount: 1,
      brightness: 171.6,
      overexposedRatio: 0,
      laplacianVariance: 168.8,
      faceHeightRatio: 0.364,
      centerOffsetX: -0.001,
      centerOffsetY: -0.097,
      yawDeg: -0.31,
      pitchDeg: 8.87,
      rollDeg: 0.01,
    },
  },
  confidence: {
    score: 94,
    level: 'high',
    reasons: ['Clear lighting, sharp focus, balanced framing, and straight-on pose.'],
    components: { sharpness: 1, lighting: 1, headPose: 0.787, symmetry: 0.992 },
  },
  zones: {
    forehead: { pixelCount: 10582, bbox: [280, 260, 300, 70], polygonNorm: [[0.5, 0.25]] },
  },
  tZone: { members: ['forehead', 'nose', 'chin'], totalPixelCount: 19433 },
  uZone: { members: ['leftCheek', 'rightCheek'], totalPixelCount: 9783 },
  processingMs: 142.5,
};

test('validateAndExtractWithCv parses valid response and forwards X-CV-Service-Key', async () => {
  let capturedUrl = '';
  let capturedHeader: string | undefined;

  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(url);
    const headers = init?.headers as Record<string, string> | undefined;
    capturedHeader = headers?.['X-CV-Service-Key'];
    return new Response(JSON.stringify(SAMPLE_VALID_RESPONSE), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const result = await validateAndExtractWithCv(Buffer.from('fake-jpeg-bytes'), 'image/jpeg', {
    cvServiceUrl: 'http://127.0.0.1:8001/',
    cvServiceApiKey: 'secret-test-key',
    fetchImpl: mockFetch,
  });

  assert.equal(capturedUrl, 'http://127.0.0.1:8001/v1/validate-and-extract');
  assert.equal(capturedHeader, 'secret-test-key');
  assert.equal(result.landmarkCount, 478);
  assert.equal(result.confidence.level, 'high');
});

test('validateAndExtractWithCv maps unreachable / timeout to 503 CV_SERVICE_UNAVAILABLE', async () => {
  const failingFetch = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof fetch;

  await assert.rejects(
    () =>
      validateAndExtractWithCv(Buffer.from('bytes'), 'image/jpeg', {
        cvServiceUrl: 'http://127.0.0.1:8001',
        fetchImpl: failingFetch,
      }),
    (err: unknown) =>
      err instanceof AppError && err.statusCode === 503 && err.code === 'CV_SERVICE_UNAVAILABLE'
  );
});

test('validateAndExtractWithCv maps malformed CV JSON to 502 CV_BAD_RESPONSE', async () => {
  const badFetch = (async () =>
    new Response(JSON.stringify({ landmarkCount: 'oops' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  await assert.rejects(
    () =>
      validateAndExtractWithCv(Buffer.from('bytes'), 'image/jpeg', {
        cvServiceUrl: 'http://127.0.0.1:8001',
        fetchImpl: badFetch,
      }),
    (err: unknown) =>
      err instanceof AppError && err.statusCode === 502 && err.code === 'CV_BAD_RESPONSE'
  );
});

test('validateAndExtractWithCv rejects unsupported MIME type and empty buffer with 400', async () => {
  await assert.rejects(
    () =>
      validateAndExtractWithCv(Buffer.from('bytes'), 'application/pdf', {
        cvServiceUrl: 'http://127.0.0.1:8001',
      }),
    (err: unknown) =>
      err instanceof AppError && err.statusCode === 400 && err.code === 'INVALID_IMAGE_TYPE'
  );

  await assert.rejects(
    () =>
      validateAndExtractWithCv(Buffer.alloc(0), 'image/jpeg', {
        cvServiceUrl: 'http://127.0.0.1:8001',
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'EMPTY_IMAGE'
  );
});

test('checkCvServiceHealth returns true on healthy 200 and false on error', async () => {
  const okFetch = (async () =>
    new Response(JSON.stringify({ status: 'ok', modelLoaded: true }), { status: 200 })) as typeof fetch;
  const errFetch = (async () => {
    throw new Error('ECONNREFUSED');
  }) as typeof fetch;

  assert.equal(
    await checkCvServiceHealth({ cvServiceUrl: 'http://127.0.0.1:8001', fetchImpl: okFetch }),
    true
  );
  assert.equal(
    await checkCvServiceHealth({ cvServiceUrl: 'http://127.0.0.1:8001', fetchImpl: errFetch }),
    false
  );
});

