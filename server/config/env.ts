import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';

dotenv.config();

export const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const databaseUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.SUPABASE_DB_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  '';

// Only create local ./data directory when running a persistent local Node server without DATABASE_URL
const dataDir = path.resolve(process.cwd(), './data');
if (!isServerless && !databaseUrl && !fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'vyaparmantra-dev-secret-change-in-production',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',
  DATABASE_URL: databaseUrl,
  DB_MODE: (databaseUrl ? 'postgres' : isServerless ? 'unconfigured' : 'local') as
    | 'local'
    | 'postgres'
    | 'unconfigured',
  DB_PATH: process.env.DB_PATH || path.join(dataDir, 'vyaparmantra.db'),
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  MAX_UPLOAD_SIZE_MB: Number(process.env.MAX_UPLOAD_SIZE_MB || 10),
};

export function getIntegrationStatus() {
  const hasPostgres = Boolean(env.DATABASE_URL);
  const dbConfigured = hasPostgres || !isServerless;
  return {
    runtime: isServerless ? 'vercel-serverless' : 'node-server',
    nodeVersion: process.version,
    dbConfigured,
    dbMode: hasPostgres ? 'postgres' : isServerless ? 'unconfigured' : 'local',
    persistence: hasPostgres
      ? 'cloud-postgres'
      : isServerless
        ? 'not-configured'
        : 'persistent-disk',
    supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY),
    geminiConfigured: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 10),
    geminiModel: env.GEMINI_MODEL,
    ocrEngine: 'tesseract.js + pdf-parse',
  };
}
