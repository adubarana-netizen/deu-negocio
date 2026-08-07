/**
 * Carrega o .env da raiz do monorepo e gera o runtime client-safe.
 * Uso: node scripts/generate-runtime-config.mjs
 *
 * IMPORTANTE: nunca injeta CLOUDFLARE_API_TOKEN, DATABASE_*, ADMIN_TOKEN
 * nem REVENUECAT_SECRET_API_KEY no bundle do APP MOBILE.
 * ADMIN_TOKEN só vai para o painel desktop (admin/), que não entra no APK.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const envPath = path.join(root, '.env');

dotenv.config({ path: envPath });

function esc(value) {
  return JSON.stringify(String(value ?? ''));
}

/** Somente valores seguros para o client (APK / NW.js / www) */
const clientEnv = {
  API_BASE_URL: process.env.API_BASE_URL || '',
  ALLOW_PREVIEW_SIMULATE: process.env.ALLOW_PREVIEW_SIMULATE === 'true' ? 'true' : 'false',
  REVENUECAT_API_KEY_GOOGLE: process.env.REVENUECAT_API_KEY_GOOGLE || '',
  REVENUECAT_API_KEY_APPLE: process.env.REVENUECAT_API_KEY_APPLE || '',
  /** Engatilhado: preencher após hospedar a política / abrir Play Console */
  PRIVACY_POLICY_URL: process.env.PRIVACY_POLICY_URL || '',
  SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'suporte@deunegocio.app',
};

const banner = `/**
 * GERADO AUTOMATICAMENTE — não edite à mão.
 * Fonte: .env (raiz) via scripts/generate-runtime-config.mjs
 * Contém apenas chaves públicas / URLs do client.
 * NUNCA inclui AI_WORKER_SECRET, tokens Cloudflare, DB ou JWT.
 */
`;

const body = `${banner}window.__ENV__ = {
  API_BASE_URL: ${esc(clientEnv.API_BASE_URL)},
  ALLOW_PREVIEW_SIMULATE: ${esc(clientEnv.ALLOW_PREVIEW_SIMULATE)},
  REVENUECAT_API_KEY_GOOGLE: ${esc(clientEnv.REVENUECAT_API_KEY_GOOGLE)},
  REVENUECAT_API_KEY_APPLE: ${esc(clientEnv.REVENUECAT_API_KEY_APPLE)},
  PRIVACY_POLICY_URL: ${esc(clientEnv.PRIVACY_POLICY_URL)},
  SUPPORT_EMAIL: ${esc(clientEnv.SUPPORT_EMAIL)},
};
`;

const targets = [
  path.join(root, 'app', 'nw-app', 'data', 'env.generated.js'),
  path.join(root, 'app', 'src', 'data', 'env.generated.js'),
  path.join(root, 'mobile', 'www', 'data', 'env.generated.js'),
];

for (const file of targets) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body, 'utf8');
}

/** Config do painel Admin desktop (NW.js) — inclui ADMIN_TOKEN; NÃO vai no APK */
const adminBanner = `/**
 * GERADO AUTOMATICAMENTE — não edite à mão.
 * Fonte: .env (raiz) via scripts/generate-runtime-config.mjs
 * Só para o painel Admin no PC. Nunca copiar para mobile/www.
 */
`;
const adminBody = `${adminBanner}window.__ADMIN_ENV__ = {
  API_BASE_URL: ${esc('http://127.0.0.1:3333')},
  API_BASE_URL_LAN: ${esc(clientEnv.API_BASE_URL || 'http://127.0.0.1:3333')},
  ADMIN_TOKEN: ${esc(process.env.ADMIN_TOKEN || '')},
};
`;

const adminTargets = [
  path.join(root, 'admin', 'js', 'admin-env.generated.js'),
  path.join(root, 'admin', 'nw-app', 'js', 'admin-env.generated.js'),
];

for (const file of adminTargets) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, adminBody, 'utf8');
}

console.log('OK env.generated.js ←', envPath);
console.log(
  '  client-safe:',
  Object.keys(clientEnv)
    .map((k) => `${k}=${clientEnv[k] ? 'set' : 'empty'}`)
    .join(', ')
);
console.log(
  'OK admin-env.generated.js · ADMIN_TOKEN=',
  process.env.ADMIN_TOKEN ? 'set' : 'empty'
);
