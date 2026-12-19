import { z } from 'zod';
import { getEnv } from '../config/env';
import { AppError } from '../utils/validation';

export const ALLOWED_CV_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedCvMimeType = (typeof ALLOWED_CV_MIME_TYPES)[number];

export const MAX_CV_BUFFER_BYTES = 4 * 1024 * 1024; // 4 MB aligned with /api/scans limit

const cvIssueSchema = z.object({
  code: z.string().min(1),
  message: z.string(),
  severity: z.enum(['error', 'warning']),
});

const cvQualitySchema = z.object({
  passed: z.boolean(),
  issues: z.array(cvIssueSchema),
  metrics: z.object({
    width: z.number(),
    height: z.number(),
    faceCount: z.number().int().min(0),
    brightness: z.number(),
    overexposedRatio: z.number(),
    laplacianVariance: z.number(),
    faceHeightRatio: z.number().nullable(),
    centerOffsetX: z.number().nullable(),
    centerOffsetY: z.number().nullable(),
    yawDeg: z.number().nullable(),
    pitchDeg: z.number().nullable(),
    rollDeg: z.number().nullable(),
  }),
});

const cvConfidenceSchema = z.object({
  score: z.number().int().min(0).max(100),
  level: z.enum(['high', 'medium', 'low']),
  reasons: z.array(z.string()),
  components: z.object({
    sharpness: z.number(),
    lighting: z.number(),
    headPose: z.number(),
    symmetry: z.number(),
  }),
});

const cvZoneMetaSchema = z.object({
  pixelCount: z.number().int().min(0),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  polygonNorm: z.array(z.tuple([z.number(), z.number()])),
});

const cvZoneGroupSchema = z.object({
  members: z.array(z.string()),
  totalPixelCount: z.number().int().min(0),
});

export const cvValidateResponseSchema = z.object({
  landmarkCount: z.number().int().min(0),
  quality: cvQualitySchema,
  confidence: cvConfidenceSchema,
  zones: z.record(z.string(), cvZoneMetaSchema),
  tZone: cvZoneGroupSchema,
  uZone: cvZoneGroupSchema,
  processingMs: z.number().min(0),
});

const cvPointSchema = z.object({
  x: z.number(),
  y: z.number(),
});

const cvScoredZoneSchema = z.object({
  zone: z.enum([
    'tZone',
    'uZone',
    'underEye',
    'underEyeLeft',
    'underEyeRight',
    'forehead',
    'nose',
    'leftCheek',
    'rightCheek',
    'chin',
  ]),
  pixelCount: z.number().int().min(0),
  meanL: z.number(),
  medianL: z.number(),
  p90L: z.number(),
  meanA: z.number(),
  medianA: z.number(),
  meanB: z.number(),
  stdL: z.number(),
  stdA: z.number(),
  stdB: z.number(),
  specularRatio: z.number(),
  localContrast: z.number(),
  elevatedRedRatio: z.number(),
  luminosity: z.number().min(0).max(100),
  hydrationSebumBalance: z.number().min(0).max(100),
  poreTexture: z.number().min(0).max(100),
  toneEvenness: z.number().min(0).max(100),
  barrierRedness: z.number().min(0).max(100),
  oilinessLevel: z.number().min(0).max(100),
  rednessLevel: z.number().min(0).max(100),
  textureLevel: z.number().min(0).max(100),
  hydrationLevel: z.number().min(0).max(100),
  levels: z.object({
    oiliness: z.enum(['low', 'moderate', 'elevated']),
    redness: z.enum(['low', 'moderate', 'elevated']),
    texture: z.enum(['low', 'moderate', 'elevated']),
    dehydration: z.enum(['low', 'moderate', 'elevated']),
  }),
  summary: z.string(),
});

export const cvAnalyzeRejectedSchema = z.object({
  analysisStatus: z.literal('rejected_quality'),
  algorithmVersion: z.string().min(1),
  quality: cvQualitySchema,
  confidence: cvConfidenceSchema,
  landmarkCount: z.number().int().min(0),
  metrics: z.null(),
  overallScore: z.null(),
  zones: z.null(),
  tZone: z.null(),
  uZone: z.null(),
  heatmapGrid: z.null(),
  observations: z.array(z.string()),
  processingMs: z.number().min(0),
  disclaimer: z.string(),
});

export const cvAnalyzeCompletedSchema = z.object({
  analysisStatus: z.literal('completed'),
  algorithmVersion: z.string().min(1),
  quality: cvQualitySchema,
  confidence: cvConfidenceSchema,
  landmarkCount: z.number().int().min(0),
  overallScore: z.number().int().min(0).max(100),
  metrics: z.object({
    luminosity: z.number().min(0).max(100),
    hydrationSebumBalance: z.number().min(0).max(100),
    poreTexture: z.number().min(0).max(100),
    toneEvenness: z.number().min(0).max(100),
    barrierRedness: z.number().min(0).max(100),
  }),
  strongestMetric: z.string().min(1),
  weakestMetric: z.string().min(1),
  scoringWeights: z.record(z.string(), z.number()),
  zones: z.record(z.string(), cvScoredZoneSchema),
  tZone: cvScoredZoneSchema,
  uZone: cvScoredZoneSchema,
  heatmapGrid: z.object({
    rows: z.number().int().min(4).max(32),
    cols: z.number().int().min(4).max(32),
    oiliness: z.array(z.number()),
    redness: z.array(z.number()),
    texture: z.array(z.number()),
    hydration: z.array(z.number()),
  }),
  heatmapFaceMask: z.array(z.number().int().min(0).max(1)),
  faceOvalPolygon: z.array(z.tuple([z.number(), z.number()])),
  zonePolygons: z.record(z.string(), z.array(z.tuple([z.number(), z.number()]))),
  landmarksSummary: z.object({
    foreheadCenter: cvPointSchema,
    noseCenter: cvPointSchema,
    leftCheekCenter: cvPointSchema,
    rightCheekCenter: cvPointSchema,
    chinCenter: cvPointSchema,
    leftUnderEye: cvPointSchema,
    rightUnderEye: cvPointSchema,
  }).passthrough(),
  observations: z.array(z.string()),
  processingMs: z.number().min(0),
  disclaimer: z.string(),
});

export const cvAnalyzeResponseSchema = z.discriminatedUnion('analysisStatus', [
  cvAnalyzeCompletedSchema,
  cvAnalyzeRejectedSchema,
]);

export type CvValidateResponse = z.infer<typeof cvValidateResponseSchema>;
export type CvAnalyzeResponse = z.infer<typeof cvAnalyzeResponseSchema>;
export type CvAnalyzeCompleted = z.infer<typeof cvAnalyzeCompletedSchema>;

export interface CvClientOptions {
  cvServiceUrl?: string;
  cvServiceApiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function getFileExtension(mimeType: AllowedCvMimeType): string {
  switch (mimeType) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'jpg';
  }
}

async function postImageToCv<T>(
  endpointPath: string,
  schema: z.ZodType<T>,
  imageBuffer: Buffer,
  mimeType: string,
  options: CvClientOptions = {}
): Promise<T> {
  const normalizedMime = mimeType.toLowerCase().trim() as AllowedCvMimeType;
  if (!ALLOWED_CV_MIME_TYPES.includes(normalizedMime)) {
    throw new AppError(
      'Unsupported image type. Allowed: image/jpeg, image/png, image/webp.',
      400,
      'INVALID_IMAGE_TYPE'
    );
  }

  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new AppError('Image payload is empty.', 400, 'EMPTY_IMAGE');
  }

  if (imageBuffer.length > MAX_CV_BUFFER_BYTES) {
    throw new AppError('Image exceeds maximum allowed size (4 MB).', 413, 'IMAGE_TOO_LARGE');
  }

  const cfg = getEnv();
  const baseUrl = (options.cvServiceUrl ?? cfg.cvServiceUrl).replace(/\/+$/, '');
  if (!baseUrl) {
    throw new AppError(
      'Skin analysis service is temporarily unavailable',
      503,
      'CV_SERVICE_UNAVAILABLE'
    );
  }

  const apiKey = options.cvServiceApiKey ?? cfg.cvServiceApiKey;
  const timeoutMs = options.timeoutMs ?? cfg.cvServiceTimeoutMs;
  const fetchFn = options.fetchImpl ?? fetch;

  const form = new FormData();
  const bytes = new Uint8Array(imageBuffer);
  const blob = new Blob([bytes], { type: normalizedMime });
  form.append('file', blob, `scan.${getFileExtension(normalizedMime)}`);

  const headers: Record<string, string> = {};
  if (apiKey) {
    headers['X-CV-Service-Key'] = apiKey;
  }

  let res: Response;
  try {
    res = await fetchFn(`${baseUrl}${endpointPath}`, {
      method: 'POST',
      headers,
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new AppError(
      'Skin analysis service is temporarily unavailable',
      503,
      'CV_SERVICE_UNAVAILABLE'
    );
  }

  if (res.status === 400) {
    throw new AppError('Image could not be processed by the analysis service.', 400, 'CV_BAD_IMAGE');
  }
  if (res.status === 413) {
    throw new AppError('Image exceeds maximum allowed size.', 413, 'IMAGE_TOO_LARGE');
  }
  if (!res.ok) {
    throw new AppError(
      'Skin analysis service is temporarily unavailable',
      503,
      'CV_SERVICE_UNAVAILABLE'
    );
  }

  let rawJson: unknown;
  try {
    rawJson = await res.json();
  } catch {
    throw new AppError(
      'Received malformed response from skin analysis service',
      502,
      'CV_BAD_RESPONSE'
    );
  }

  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    throw new AppError(
      'Received malformed response from skin analysis service',
      502,
      'CV_BAD_RESPONSE'
    );
  }

  return parsed.data;
}

export async function checkCvServiceHealth(options: CvClientOptions = {}): Promise<boolean> {
  const cfg = getEnv();
  const baseUrl = (options.cvServiceUrl ?? cfg.cvServiceUrl).replace(/\/+$/, '');
  if (!baseUrl) return false;

  const fetchFn = options.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(`${baseUrl}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(options.timeoutMs ?? 3000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string; modelLoaded?: boolean };
    return data.status === 'ok' && data.modelLoaded === true;
  } catch {
    return false;
  }
}

export async function validateAndExtractWithCv(
  imageBuffer: Buffer,
  mimeType: string,
  options: CvClientOptions = {}
): Promise<CvValidateResponse> {
  return postImageToCv(
    '/v1/validate-and-extract',
    cvValidateResponseSchema,
    imageBuffer,
    mimeType,
    options
  );
}

export async function analyzeImageWithCv(
  imageBuffer: Buffer,
  mimeType: string,
  options: CvClientOptions = {}
): Promise<CvAnalyzeResponse> {
  return postImageToCv('/v1/analyze', cvAnalyzeResponseSchema, imageBuffer, mimeType, options);
}
