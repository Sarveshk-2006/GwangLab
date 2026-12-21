import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const REQUIRED_ENV_VARS = ['MONGODB_URI', 'JWT_SECRET', 'GEMINI_API_KEY'] as const;

export function requireEnvVar(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function validateRequiredEnv(): void {
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }
}

export function parseCorsOrigins(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function parseTimeoutMs(raw?: string, fallback = 15000): number {
  if (!raw || !raw.trim()) return fallback;
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(60_000, Math.max(1_000, Math.round(n)));
}

export interface AppEnv {
  port: number;
  nodeEnv: string;
  mongodbUri: string;
  jwtSecret: string;
  geminiApiKey: string;
  geminiModel: string;
  corsOrigins: string[];
  allowDevResetCode: boolean;
  cvServiceUrl: string;
  cvServiceApiKey: string;
  cvServiceTimeoutMs: number;
  googleClientId: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
}

export function getEnv(): AppEnv {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawCvUrl = process.env.CV_SERVICE_URL;
  const cvServiceUrl =
    rawCvUrl !== undefined
      ? rawCvUrl.trim().replace(/\/+$/, '')
      : nodeEnv !== 'production'
      ? 'http://127.0.0.1:8001'
      : '';

  return {
    port: Number(process.env.PORT || 5000),
    nodeEnv,
    get mongodbUri(): string {
      return requireEnvVar('MONGODB_URI');
    },
    get jwtSecret(): string {
      return requireEnvVar('JWT_SECRET');
    },
    get geminiApiKey(): string {
      return requireEnvVar('GEMINI_API_KEY');
    },
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
    allowDevResetCode: process.env.ALLOW_DEV_RESET_CODE === 'true',
    cvServiceUrl,
    cvServiceApiKey: process.env.CV_SERVICE_API_KEY?.trim() || '',
    cvServiceTimeoutMs: parseTimeoutMs(process.env.CV_SERVICE_TIMEOUT_MS, 15000),
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
    smtpHost: process.env.SMTP_HOST?.trim() || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER?.trim() || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM?.trim() || 'no-reply@gwanglab.app',
  };
}
