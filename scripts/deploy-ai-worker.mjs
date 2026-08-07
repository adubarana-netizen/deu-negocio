/**
 * Deploy do Worker AI + secret AI_WORKER_SECRET a partir do .env da raiz.
 * Uso: node scripts/deploy-ai-worker.mjs
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
dotenv.config({ path: path.join(root, '.env') });

const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
const apiToken = String(process.env.CLOUDFLARE_API_TOKEN || '').trim();
const workerSecret = String(process.env.AI_WORKER_SECRET || '').trim();

if (!accountId || !apiToken) {
  console.error(
    'Defina CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no arquivo .env da raiz antes do deploy.'
  );
  process.exit(1);
}

if (!workerSecret) {
  console.error('Defina AI_WORKER_SECRET no .env (mesmo valor usado pelo backend).');
  process.exit(1);
}

const env = {
  ...process.env,
  CLOUDFLARE_ACCOUNT_ID: accountId,
  CLOUDFLARE_API_TOKEN: apiToken,
};

const cwd = path.join(root, 'workers', 'ai-image');

console.log('Publicando Worker...');
const deploy = spawnSync('npx', ['wrangler', 'deploy'], {
  cwd,
  env,
  stdio: 'inherit',
  shell: true,
});
if (deploy.status !== 0) process.exit(deploy.status ?? 1);

console.log('Configurando secret AI_WORKER_SECRET no Worker...');
const secret = spawnSync('npx', ['wrangler', 'secret', 'put', 'AI_WORKER_SECRET'], {
  cwd,
  env,
  input: workerSecret,
  stdio: ['pipe', 'inherit', 'inherit'],
  shell: true,
});
process.exit(secret.status ?? 1);
