/**
 * Criptografia AES-256-GCM para CPF/CNPJ (servidor apenas).
 */
const crypto = require('crypto');
const config = require('../config');

function keyBuf() {
  return crypto.createHash('sha256').update(String(config.dataEncryptionKey)).digest();
}

function encryptSensitive(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decryptSensitive(payload) {
  const buf = Buffer.from(String(payload), 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/** Hash irreversível para unicidade antifraude (sem expor o documento). */
function hashDoc(digits) {
  return crypto
    .createHash('sha256')
    .update(`${config.dataEncryptionKey}|doc|${String(digits).replace(/\D/g, '')}`)
    .digest('hex');
}

module.exports = {
  encryptSensitive,
  decryptSensitive,
  hashDoc,
};
