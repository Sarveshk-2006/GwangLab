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

export interface AppEnv {
  port: number;
  nodeEnv: string;
  mongodbUri: string;
  jwtSecret: string;
  geminiApiKey: string;
  corsOrigins: string[];
  allowDevResetCode: boolean;
  googleClientId: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
}

export function getEnv(): AppEnv {
  return {
    port: Number(process.env.PORT || 5000),
    nodeEnv: process.env.NODE_ENV || 'development',
    get mongodbUri(): string {
      return requireEnvVar('MONGODB_URI');
    },
    get jwtSecret(): string {
      return requireEnvVar('JWT_SECRET');
    },
    get geminiApiKey(): string {
      return requireEnvVar('GEMINI_API_KEY');
    },
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
    allowDevResetCode: process.env.ALLOW_DEV_RESET_CODE === 'true',
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
    smtpHost: process.env.SMTP_HOST?.trim() || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER?.trim() || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM?.trim() || 'no-reply@gwanglab.app',
  };
}
