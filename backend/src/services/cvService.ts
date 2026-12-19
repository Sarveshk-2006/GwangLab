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

const cvZoneSchema = z.object({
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
  quality: z.object({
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
  }),
  confidence: z.object({
    score: z.number().int().min(0).max(100),
    level: z.enum(['high', 'medium', 'low']),
    reasons: z.array(z.string()),
    components: z.object({
      sharpness: z.number(),
      lighting: z.number(),
      headPose: z.number(),
      symmetry: z.number(),
    }),
  }),
  zones: z.record(z.string(), cvZoneSchema),
  tZone: cvZoneGroupSchema,
  uZone: cvZoneGroupSchema,
  processingMs: z.number().min(0),
});

export type CvValidateResponse = z.infer<typeof cvValidateResponseSchema>;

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
    res = await fetchFn(`${baseUrl}/v1/validate-and-extract`, {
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

  const parsed = cvValidateResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new AppError(
      'Received malformed response from skin analysis service',
      502,
      'CV_BAD_RESPONSE'
    );
  }

  return parsed.data;
}

