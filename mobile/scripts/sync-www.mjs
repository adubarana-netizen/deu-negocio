/**
 * Copia o app web (HTML/CSS/JS) do preview NW.js para mobile/www
 * (sem runtime nw.exe / dlls).
 * Antes: regenera data/env.generated.js a partir do .env da raiz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const monorepo = path.join(root, '..');
const src = path.join(monorepo, 'app', 'nw-app');
const www = path.join(root, 'www');

const gen = spawnSync(
  process.execPath,
  [path.join(monorepo, 'scripts', 'generate-runtime-config.mjs')],
  { cwd: monorepo, stdio: 'inherit' }
);
if (gen.status !== 0) {
  console.warn('Aviso: falha ao gerar env.generated.js — confira o .env e o pacote dotenv.');
}

const SKIP = new Set([
  'nw.exe',
  'nw.dll',
  'nw_elf.dll',
  'node.dll',
  'ffmpeg.dll',
  'd3dcompiler_47.dll',
  'dxcompiler.dll',
  'dxil.dll',
  'libEGL.dll',
  'libGLESv2.dll',
  'icudtl.dat',
  'resources.pak',
  'nw_100_percent.pak',
  'nw_200_percent.pak',
  'v8_context_snapshot.bin',
  'notification_helper.exe',
  'vk_swiftshader.dll',
  'vk_swiftshader_icd.json',
  'vulkan-1.dll',
  'credits.html',
  'locales',
  'swiftshader',
]);

function shouldSkip(name) {
  if (SKIP.has(name)) return true;
  if (name.endsWith('.dll')) return true;
  if (name.endsWith('.pak')) return true;
  if (name.endsWith('.bin')) return true;
  if (name.endsWith('.dat')) return true;
  if (name.endsWith('.exe')) return true;
  return false;
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (shouldSkip(entry.name)) continue;
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error('Fonte não encontrada:', src);
  process.exit(1);
}

fs.rmSync(www, { recursive: true, force: true });
copyDir(src, www);

// Ajuste leve para celular real: marca Capacitor no body
const indexPath = path.join(www, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('capacitor.js') && !html.includes('detect-native')) {
  html = html.replace(
    '<body',
    `<body data-native="pending"`
  );
  html = html.replace(
    '</body>',
    `<script>
  (function () {
    var native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    document.body.classList.toggle('is-native', native);
    document.body.classList.toggle('is-preview', !native);
    var badge = document.querySelector('.preview-badge');
    if (badge && native) badge.textContent = 'Deu Negócio';
    var bar = document.querySelector('.status-bar');
    if (bar && native) bar.style.display = 'none';
  })();
</script>
</body>`
  );
  fs.writeFileSync(indexPath, html);
}

console.log('OK www sincronizado ←', src);
