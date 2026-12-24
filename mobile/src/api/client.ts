import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { normalizeApiBaseUrl } from '../utils/apiUrl';

const TOKEN_KEY = 'gwanglab_auth_token';
const DEFAULT_API_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:5000/api' : 'http://127.0.0.1:5000/api';

export const API_URL = normalizeApiBaseUrl(process.env.EXPO_PUBLIC_API_URL, DEFAULT_API_URL);

export function isNetworkUnavailableError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.code === 'NETWORK_UNAVAILABLE' || err.code === 'REQUEST_TIMEOUT' || err.status === 0)
  );
}

export async function getStoredToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setStoredToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') localStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearStoredToken(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;
/** Exceeds backend Gemini retry budget (3 x 12s + 1.7s = 37.7s) so server fallbacks return cleanly. */
export const AI_REQUEST_TIMEOUT_MS = 45_000;

export interface CvQualityIssue {
  code: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface CvQualityReport {
  passed: boolean;
  issues: CvQualityIssue[];
  metrics: {
    width: number;
    height: number;
    faceCount: number;
    brightness: number;
    overexposedRatio: number;
    laplacianVariance: number;
    faceHeightRatio: number | null;
    centerOffsetX: number | null;
    centerOffsetY: number | null;
    yawDeg: number | null;
    pitchDeg: number | null;
    rollDeg: number | null;
  };
}

export interface CvConfidence {
  score: number;
  level: 'high' | 'medium' | 'low';
  reasons: string[];
  components?: {
    sharpness: number;
    lighting: number;
    headPose: number;
    symmetry: number;
  };
}

export type ZonePolygonMap = Record<string, Array<[number, number]>>;

export interface V2HeatmapGrid {
  rows: number;
  cols: number;
  oiliness: number[];
  redness: number[];
  texture: number[];
  hydration: number[];
}

export interface V2ValidateResponse {
  quality: CvQualityReport;
  confidence: CvConfidence;
  landmarkCount: number;
  zones: Record<string, { pixelCount: number; bbox: [number, number, number, number]; polygonNorm: Array<[number, number]> }>;
  tZone: { members: string[]; totalPixelCount: number };
  uZone: { members: string[]; totalPixelCount: number };
  processingMs: number;
}

export interface V2ScanResult {
  _id: string;
  algorithmVersion: string;
  analysisStatus?: 'completed' | 'rejected_quality' | 'failed';
  overallScore: number;
  strongestMetric: string;
  weakestMetric: string;
  observations: string[];
  photoRetained: boolean;
  photoDataUrl?: string;
  thumbnailDataUrl?: string;
  createdAt: string;
  imageQuality?: {
    passed: boolean;
    issues: CvQualityIssue[];
    brightness: number;
    overexposedRatio: number;
    laplacianVariance: number;
    faceCount: number;
    yawDeg: number | null;
    pitchDeg: number | null;
    rollDeg: number | null;
  };
  confidence?: CvConfidence;
  heatmapGrid?: V2HeatmapGrid;
  heatmapFaceMask?: number[];
  faceOvalPolygon?: Array<[number, number]>;
  zonePolygons?: ZonePolygonMap;
  scoringWeights?: Record<string, number>;
  disclaimer?: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {},
  onUnauthorized?: () => void
): Promise<T> {
  const token = await getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(
        'Request timed out. Please check your connection and try again.',
        408,
        'REQUEST_TIMEOUT'
      );
    }
    throw new ApiError(
      'Unable to reach the GwangLab server. Verify the backend is running and try again.',
      0,
      'NETWORK_UNAVAILABLE'
    );
  } finally {
    if (timer) clearTimeout(timer);
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { error: text || 'Unexpected response from server' };
  }

  if (res.status === 401 && onUnauthorized) {
    await clearStoredToken();
    onUnauthorized();
  }

  if (!res.ok) {
    const msg =
      typeof json.error === 'string' ? json.error : `Request failed (${res.status})`;
    const code = typeof json.code === 'string' ? json.code : undefined;
    throw new ApiError(msg, res.status, code, json);
  }

  return json as T;
}
