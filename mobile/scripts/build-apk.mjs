/**
 * Monta APK debug com o JBR do Android Studio (igual Carioca).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const android = path.join(root, 'android');
const jbr = 'C:\\Program Files\\Android\\Android Studio\\jbr';
const sdk = path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');

if (!fs.existsSync(android)) {
  console.error('Pasta android/ não existe. Rode: npx cap add android');
  process.exit(1);
}
if (!fs.existsSync(jbr)) {
  console.error('Android Studio JBR não encontrado em:', jbr);
  process.exit(1);
}

const localProps = path.join(android, 'local.properties');
fs.writeFileSync(
  localProps,
  `sdk.dir=${sdk.replace(/\\/g, '/')}\n`
);

const env = {
  ...process.env,
  JAVA_HOME: jbr,
  ANDROID_HOME: sdk,
};

const ps = `
$ErrorActionPreference = 'Stop'
$env:JAVA_HOME = '${jbr.replace(/'/g, "''")}'
$env:ANDROID_HOME = '${sdk.replace(/\\/g, '/').replace(/'/g, "''")}'
$env:Path = "$env:JAVA_HOME\\bin;" + $env:Path
Set-Location -LiteralPath '${android.replace(/'/g, "''")}'
& .\\gradlew.bat assembleDebug --no-daemon
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
`;

console.log('Gerando APK (assembleDebug)...');
const r = spawnSync(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps],
  { stdio: 'inherit', env }
);

if (r.status !== 0) {
  console.error('Falha no Gradle. Código:', r.status);
  process.exit(r.status || 1);
}

const apk = path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
console.log(fs.existsSync(apk) ? `APK OK → ${apk}` : 'Gradle terminou, mas APK não encontrado.');
