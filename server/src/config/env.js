import dotenv from 'dotenv';

dotenv.config();

const parsePort = (rawPort) => {
  const port = Number(rawPort ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT environment variable: "${rawPort}". Expected an integer between 1 and 65535.`);
  }
  return port;
};

const parseClientOrigins = (rawOrigin) => {
  if (!rawOrigin || rawOrigin.trim() === '') {
    return ['http://localhost:5173'];
  }
  return rawOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parsePort(process.env.PORT),
  mongodbUri: process.env.MONGODB_URI?.trim() || '',
  clientOrigins: parseClientOrigins(process.env.CLIENT_ORIGIN),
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
    errors.push(
      'MONGODB_URI must start with "mongodb://" or "mongodb+srv://".'
    );
  } else if (env.mongodbUri.includes('<username>') || env.mongodbUri.includes('<password>')) {
    warnings.push(
      'MONGODB_URI still contains placeholder credentials. Replace them in server/.env to connect to MongoDB Atlas.'
    );
  }

  return { warnings, errors };
};
