/**
 * Copia o APK debug para a Área de Trabalho como DeuNegocio.apk
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const desktop = path.join(os.homedir(), 'Desktop');
const dst = path.join(desktop, 'DeuNegocio.apk');

if (!fs.existsSync(src)) {
  console.error('APK não encontrado. Rode antes: npm run apk');
  console.error(src);
  process.exit(1);
}

fs.copyFileSync(src, dst);
const st = fs.statSync(dst);
console.log('OK →', dst);
console.log('Tamanho:', st.size, 'bytes ·', st.mtime.toLocaleString('pt-BR'));
