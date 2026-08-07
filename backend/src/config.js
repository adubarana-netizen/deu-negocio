/**
 * Configuração central do backend — lê apenas process.env (via dotenv na raiz).
 * Nunca importe este módulo no client mobile.
 */
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config({
  path: path.join(__dirname, '..', '.env'),
});
dotenv.config({
  path: path.join(__dirname, '..', '..', '.env'),
});

function req(name, fallback = '') {
  const v = process.env[name];
  if (v == null || String(v).trim() === '') return fallback;
  return String(v).trim();
}

function ensureSecret(name, bytes = 32) {
  const existing = req(name);
  if (existing) return existing;
  // Dev fallback estável por máquina (não use em produção sem .env)
  return crypto.createHash('sha256').update(`deu-negocio-dev|${name}`).digest('hex').slice(0, bytes * 2);
}

/** Pasta do pacote backend/ (funciona no monorepo local e no Render com Root Directory=backend) */
const backendRoot = path.join(__dirname, '..');
const monorepoRoot = path.join(__dirname, '..', '..');
const sqliteDefault = path.join(backendRoot, 'data', 'deu-negocio.sqlite');

const config = {
  port: Number(req('PORT', '3333')) || 3333,
  adminToken: req('ADMIN_TOKEN'),
  jwtSecret: ensureSecret('JWT_SECRET', 32),
  dataEncryptionKey: ensureSecret('DATA_ENCRYPTION_KEY', 32),
  aiWorkerSecret: ensureSecret('AI_WORKER_SECRET', 32),
  corsOrigins: req('CORS_ORIGINS', '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  allowPreviewSimulate: req('ALLOW_PREVIEW_SIMULATE', 'false') === 'true',
  /**
   * Dev LAN: true permite confirmar IAP sem secret RC.
   * Release/Play: false (ou defina REVENUECAT_SECRET_API_KEY).
   */
  allowUnverifiedIap: req('ALLOW_UNVERIFIED_IAP', 'true') === 'true',
  isProduction: req('NODE_ENV', 'development') === 'production',
  sqlitePath: req('SQLITE_PATH', sqliteDefault),
  backendRoot,
  monorepoRoot,
  revenueCatWebhookAuth: req('REVENUECAT_WEBHOOK_AUTH'),
  /** Se true e SMTP ausente, devolve o código na API só para teste local */
  emailDevCode: req('EMAIL_DEV_CODE', 'true') === 'true',

  smtp: {
    host: req('SMTP_HOST'),
    port: Number(req('SMTP_PORT', '587')) || 587,
    secure: req('SMTP_SECURE', 'false') === 'true',
    user: req('SMTP_USER'),
    pass: req('SMTP_PASS'),
    from: req('SMTP_FROM') || req('SMTP_USER'),
  },

  database: {
    url: req('DATABASE_URL'),
    host: req('DATABASE_HOST', 'localhost'),
    port: Number(req('DATABASE_PORT', '5432')) || 5432,
    user: req('DATABASE_USER'),
    password: req('DATABASE_PASSWORD'),
    name: req('DATABASE_NAME', 'deu_negocio'),
  },

  cloudflare: {
    accountId: req('CLOUDFLARE_ACCOUNT_ID'),
    apiToken: req('CLOUDFLARE_API_TOKEN'),
    aiWorkerEndpoint: req('AI_WORKER_ENDPOINT'),
  },

  revenueCat: {
    apiKeyGoogle: req('REVENUECAT_API_KEY_GOOGLE'),
    apiKeyApple: req('REVENUECAT_API_KEY_APPLE'),
    secretApiKey: req('REVENUECAT_SECRET_API_KEY'),
  },

  /** URLs públicas (engatilhadas — preencher após hospedar / Play Console) */
  privacyPolicyUrl: req('PRIVACY_POLICY_URL'),
  supportEmail: req('SUPPORT_EMAIL', 'suporte@deunegocio.app'),
};

module.exports = config;
