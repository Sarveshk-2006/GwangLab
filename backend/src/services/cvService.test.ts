import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../utils/validation';
import {
  analyzeImageWithCv,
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

const sampleZone = (zone: string) => ({
  zone,
  pixelCount: 5000,
  meanL: 62.1,
  medianL: 62.0,
  p90L: 66.5,
  meanA: 11.4,
  medianA: 11.2,
  meanB: 15.0,
  stdL: 3.1,
  stdA: 1.4,
  stdB: 1.8,
  specularRatio: 0.04,
  localContrast: 1.1,
  elevatedRedRatio: 0.05,
  luminosity: 88,
  hydrationSebumBalance: 90,
  poreTexture: 83,
  toneEvenness: 84,
  barrierRedness: 92,
  oilinessLevel: 15,
  rednessLevel: 8,
  textureLevel: 17,
  hydrationLevel: 90,
  levels: {
    oiliness: 'low',
    redness: 'low',
    texture: 'low',
    dehydration: 'low',
  },
  summary: `${zone} appears visually balanced and calm.`,
});

test('analyzeImageWithCv parses completed response cleanly', async () => {
  const payload = {
    analysisStatus: 'completed',
    algorithmVersion: 'kglow-mp478-lab-v2.0.0',
    quality: SAMPLE_VALID_RESPONSE.quality,
    confidence: SAMPLE_VALID_RESPONSE.confidence,
    landmarkCount: 478,
    overallScore: 87,
    metrics: {
      luminosity: 88,
      hydrationSebumBalance: 90,
      poreTexture: 83,
      toneEvenness: 84,
      barrierRedness: 92,
    },
    strongestMetric: 'Barrier Redness',
    weakestMetric: 'Pore Texture',
    scoringWeights: {
      hydrationSebumBalance: 0.25,
      luminosity: 0.22,
      poreTexture: 0.2,
      toneEvenness: 0.18,
      barrierRedness: 0.15,
    },
    zones: {
      tZone: sampleZone('tZone'),
      uZone: sampleZone('uZone'),
    },
    tZone: sampleZone('tZone'),
    uZone: sampleZone('uZone'),
    heatmapGrid: {
      rows: 12,
      cols: 12,
      oiliness: Array(144).fill(0.1),
      redness: Array(144).fill(0.05),
      texture: Array(144).fill(0.2),
      hydration: Array(144).fill(0.8),
    },
    heatmapFaceMask: Array(144).fill(1),
    faceOvalPolygon: [[0.5, 0.2], [0.6, 0.5]],
    zonePolygons: { forehead: [[0.4, 0.25], [0.6, 0.25]] },
    landmarksSummary: {
      foreheadCenter: { x: 0.5, y: 0.25 },
      noseCenter: { x: 0.5, y: 0.5 },
      leftCheekCenter: { x: 0.62, y: 0.55 },
      rightCheekCenter: { x: 0.38, y: 0.55 },
      chinCenter: { x: 0.5, y: 0.78 },
      leftUnderEye: { x: 0.6, y: 0.44 },
      rightUnderEye: { x: 0.4, y: 0.44 },
    },
    observations: ['Strongest visual indicator: Barrier Redness (92/100).'],
    processingMs: 112.4,
    disclaimer: 'Cosmetic indicators only.',
  };

  const okFetch = (async () =>
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  const res = await analyzeImageWithCv(Buffer.from('fake-jpeg'), 'image/jpeg', {
    cvServiceUrl: 'http://127.0.0.1:8001',
    fetchImpl: okFetch,
  });
  assert.equal(res.analysisStatus, 'completed');
  if (res.analysisStatus === 'completed') {
    assert.equal(res.overallScore, 87);
    assert.equal(res.landmarkCount, 478);
  }
});

test('analyzeImageWithCv parses rejected_quality response cleanly', async () => {
  const payload = {
    analysisStatus: 'rejected_quality',
    algorithmVersion: 'kglow-mp478-lab-v2.0.0',
    quality: {
      ...SAMPLE_VALID_RESPONSE.quality,
      passed: false,
      issues: [{ code: 'TOO_DARK', message: 'Lighting is too dark.', severity: 'error' }],
    },
    confidence: {
      score: 20,
      level: 'low',
      reasons: ['Lighting is too dark.'],
      components: { sharpness: 0.2, lighting: 0, headPose: 0, symmetry: 0 },
    },
    landmarkCount: 0,
    metrics: null,
    overallScore: null,
    zones: null,
    tZone: null,
    uZone: null,
    heatmapGrid: null,
    observations: [],
    processingMs: 14.2,
    disclaimer: 'Cosmetic indicators only.',
  };

  const okFetch = (async () =>
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  const res = await analyzeImageWithCv(Buffer.from('fake-jpeg'), 'image/jpeg', {
    cvServiceUrl: 'http://127.0.0.1:8001',
    fetchImpl: okFetch,
  });
  assert.equal(res.analysisStatus, 'rejected_quality');
  assert.equal(res.overallScore, null);
});

test('analyzeImageWithCv maps malformed JSON to 502 and unreachable to 503', async () => {
  const badFetch = (async () =>
    new Response(JSON.stringify({ analysisStatus: 'completed', overallScore: 'nope' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;
  const downFetch = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof fetch;

  await assert.rejects(
    () =>
      analyzeImageWithCv(Buffer.from('bytes'), 'image/jpeg', {
        cvServiceUrl: 'http://127.0.0.1:8001',
        fetchImpl: badFetch,
      }),
    (err: unknown) =>
      err instanceof AppError && err.statusCode === 502 && err.code === 'CV_BAD_RESPONSE'
  );
  await assert.rejects(
    () =>
      analyzeImageWithCv(Buffer.from('bytes'), 'image/jpeg', {
        cvServiceUrl: 'http://127.0.0.1:8001',
        fetchImpl: downFetch,
      }),
    (err: unknown) =>
      err instanceof AppError && err.statusCode === 503 && err.code === 'CV_SERVICE_UNAVAILABLE'
  );
});

