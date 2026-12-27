import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env reliably regardless of the current working directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parsePort = (rawPort) => {
  const port = Number(rawPort ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `Invalid PORT environment variable: "${rawPort}". Expected an integer between 1 and 65535.`
    );
  }
  return port;
};

const parseClientOrigins = (rawOrigin) => {
  if (!rawOrigin || rawOrigin.trim() === '') {
    return ['http://localhost:5173'];
  }
  return rawOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

const PLACEHOLDER_JWT_SECRETS = new Set([
  'your_jwt_secret_key_here',
  'replace_with_your_own_secret',
  'replace_with_a_strong_random_secret_min_32_chars',
]);

export const PLACEHOLDER_GEMINI_KEYS = new Set([
  'replace_with_your_gemini_api_key',
  'your_gemini_api_key_here',
]);

export const isPlaceholderGeminiKey = (rawKey) => {
  if (typeof rawKey !== 'string') return false;
  const trimmed = rawKey.trim();
  return trimmed.length > 0 && PLACEHOLDER_GEMINI_KEYS.has(trimmed);
};

export const getGeminiConfigDiagnostics = () => ({
  geminiKeyPresent: Boolean(env.geminiApiKey),
  geminiKeyIsPlaceholder: isPlaceholderGeminiKey(env.geminiApiKey),
  geminiModel: env.geminiModel,
  nodeEnv: env.nodeEnv,
});

const parseIntervalMs = (rawValue) => {
  const parsed = Number(rawValue ?? 3000);
  if (!Number.isInteger(parsed) || parsed < 1000) {
    return 3000;
  }
  return parsed;
};

const parsePositiveInt = (rawValue, fallback) => {
  const parsed = Number(rawValue ?? fallback);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parsePort(process.env.PORT),
  mongodbUri: process.env.MONGODB_URI?.trim() || '',
  jwtSecret: process.env.JWT_SECRET?.trim() || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  clientOrigins: parseClientOrigins(process.env.CLIENT_ORIGIN),
  simulatorEnabled: process.env.SIMULATOR_ENABLED !== 'false',
  simulatorIntervalMs: parseIntervalMs(process.env.SIMULATOR_INTERVAL_MS),
  wsHeartbeatIntervalMs: parsePositiveInt(process.env.WS_HEARTBEAT_INTERVAL_MS, 30000),
  wsMaxConnections: parsePositiveInt(process.env.WS_MAX_CONNECTIONS, 500),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  moderationTimeoutMs: parsePositiveInt(process.env.MODERATION_TIMEOUT_MS, 6000),
};

export const validateEnv = () => {
  const warnings = [];
  const errors = [];

  if (!env.mongodbUri) {
    warnings.push(
      'MONGODB_URI is not set. Database connection will be skipped until configured in server/.env.'
    );
  } else if (
    !env.mongodbUri.startsWith('mongodb://') &&
    !env.mongodbUri.startsWith('mongodb+srv://')
  ) {
    errors.push('MONGODB_URI must start with "mongodb://" or "mongodb+srv://".');
  } else if (env.mongodbUri.includes('<username>') || env.mongodbUri.includes('<password>')) {
    warnings.push(
      'MONGODB_URI still contains placeholder credentials. Replace them in server/.env to connect to MongoDB Atlas.'
    );
  }

  if (!env.jwtSecret) {
    const message = 'JWT_SECRET is not set in server/.env. Authentication endpoints require JWT_SECRET.';
    if (env.isProduction) {
      errors.push(message);
    } else {
      warnings.push(message);
    }
  } else if (PLACEHOLDER_JWT_SECRETS.has(env.jwtSecret)) {
    const message =
      'JWT_SECRET is still using a placeholder value. Replace it in server/.env with a strong random secret.';
    if (env.isProduction) {
      errors.push(message);
    } else {
      warnings.push(message);
    }
  } else if (env.jwtSecret.length < 32) {
    warnings.push('JWT_SECRET is shorter than 32 characters. Use a longer random secret for better security.');
  }

  return { warnings, errors };
};
