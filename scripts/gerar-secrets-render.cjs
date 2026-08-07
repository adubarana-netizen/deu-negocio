/**
 * Gera valores seguros para colar no Render (Environment).
 * Não imprime o .env local. Rode: node scripts/gerar-secrets-render.cjs
 */
const crypto = require('crypto');

function secret(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

const lines = [
  '# Cole no Render → Environment (um por linha Key / Value)',
  `ADMIN_TOKEN=${secret(24)}`,
  `JWT_SECRET=${secret(32)}`,
  `DATA_ENCRYPTION_KEY=${secret(32)}`,
  `AI_WORKER_SECRET=${secret(24)}`,
  'NODE_ENV=production',
  'PORT=3333',
  'SQLITE_PATH=/opt/render/project/src/data/deu-negocio.sqlite',
  'CORS_ORIGINS=*',
  'ALLOW_PREVIEW_SIMULATE=false',
  'ALLOW_UNVERIFIED_IAP=true',
  'EMAIL_DEV_CODE=true',
  'PRIVACY_POLICY_URL=https://detudoumpoucomais.com.br/privacidade',
  'SUPPORT_EMAIL=suporte@deunegocio.app',
];

console.log(lines.join('\n'));
console.log('\n# Guarde o ADMIN_TOKEN: o painel Admin do PC vai usar esse valor.');
