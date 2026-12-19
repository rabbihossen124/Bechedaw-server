import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw?: string): string[] => {
  if (!raw) return ['http://localhost:3000'];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbDbName: process.env.MONGODB_DB_NAME || 'bechedaw',
  clientUrls: parseOrigins(process.env.CLIENT_URL),
  betterAuthUrl: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
  betterAuthJwksUrl:
    process.env.BETTER_AUTH_JWKS_URL ||
    `${process.env.BETTER_AUTH_URL || 'http://localhost:3000'}/api/auth/jwks`,
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3-flash-preview',
  adminName: process.env.ADMIN_NAME || 'Bechedaw Admin',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
};
