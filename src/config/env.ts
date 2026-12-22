import dotenv from 'dotenv';

dotenv.config();

const stripTrailingSlash = (url: string): string => url.replace(/\/+$/, '');

const parseOrigins = (raw?: string): string[] => {
  const defaults = ['http://localhost:3000', 'https://bechedawcom.vercel.app'];
  const parsed = raw
    ? raw
        .split(',')
        .map((origin) => stripTrailingSlash(origin.trim()))
        .filter(Boolean)
    : [];
  return Array.from(new Set([...defaults, ...parsed]));
};

const betterAuthUrl = stripTrailingSlash(
  (process.env.BETTER_AUTH_URL || 'http://localhost:3000').trim(),
);

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbDbName: process.env.MONGODB_DB_NAME || 'bechedaw',
  clientUrls: parseOrigins(process.env.CLIENT_URL),
  betterAuthUrl,
  betterAuthJwksUrl:
    process.env.BETTER_AUTH_JWKS_URL?.trim() || `${betterAuthUrl}/api/auth/jwks`,
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3-flash-preview',
  adminName: process.env.ADMIN_NAME || 'Bechedaw Admin',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
};
