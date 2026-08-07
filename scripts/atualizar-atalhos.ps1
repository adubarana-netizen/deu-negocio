# Atualiza previews NW.js e recria atalhos na Area de Trabalho
# Uso: scripts\atualizar-atalhos.bat

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $Root "admin"))) {
  $Root = "F:\Meus documentos\Ade\Nova pasta\Deu Negocio"
}

$AdminSrc = Join-Path $Root "admin"
$AdminApp = Join-Path $Root "admin\nw-app"
$AppSrc = Join-Path $Root "app\src"
$AppNw = Join-Path $Root "app\nw-app"
$Desktop = [Environment]::GetFolderPath("Desktop")

function Ensure-Dir($path) {
  if (-not (Test-Path $path)) {
    New-Item -ItemType Directory -Force -Path $path | Out-Null
  }
}

function Sync-Admin {
  Ensure-Dir $AdminApp
  Ensure-Dir (Join-Path $AdminApp "css")
  Ensure-Dir (Join-Path $AdminApp "js")
  Ensure-Dir (Join-Path $AdminApp "assets")

  $index = Join-Path $AdminSrc "index.html"
  if (Test-Path $index) {
    Copy-Item $index (Join-Path $AdminApp "index.html") -Force
  }
  if (Test-Path (Join-Path $AdminSrc "css")) {
    Copy-Item (Join-Path $AdminSrc "css\*") (Join-Path $AdminApp "css") -Recurse -Force
  }
  if (Test-Path (Join-Path $AdminSrc "js")) {
    Copy-Item (Join-Path $AdminSrc "js\*") (Join-Path $AdminApp "js") -Recurse -Force
  }
  if (Test-Path (Join-Path $AdminSrc "assets")) {
    Copy-Item (Join-Path $AdminSrc "assets\*") (Join-Path $AdminApp "assets") -Recurse -Force -ErrorAction SilentlyContinue
  }

  $pkg = Join-Path $AdminApp "package.json"
  if (-not (Test-Path $pkg)) {
    Set-Content -Path $pkg -Encoding UTF8 -Value @'
{
  "name": "deu-negocio-admin",
  "version": "1.0.0",
  "main": "index.html",
  "window": {
    "title": "Deu Negocio Admin",
    "width": 1280,
    "height": 800,
    "min_width": 900,
    "min_height": 600
  }
}
'@
  }
}

function Sync-App {
  Ensure-Dir $AppNw
  Ensure-Dir (Join-Path $AppNw "data")
  Ensure-Dir $AppSrc
  Ensure-Dir (Join-Path $AppSrc "data")

  # Preview celular: app\nw-app e espelho em app\src
  if (Test-Path (Join-Path $AppNw "index.html")) {
    Copy-Item (Join-Path $AppNw "index.html") (Join-Path $AppSrc "index.html") -Force
    if (Test-Path (Join-Path $AppNw "styles.css")) {
      Copy-Item (Join-Path $AppNw "styles.css") (Join-Path $AppSrc "styles.css") -Force
    }
    if (Test-Path (Join-Path $AppNw "app.js")) {
      Copy-Item (Join-Path $AppNw "app.js") (Join-Path $AppSrc "app.js") -Force
    }
    if (Test-Path (Join-Path $AppNw "data")) {
      Ensure-Dir (Join-Path $AppSrc "data")
      Copy-Item (Join-Path $AppNw "data\*") (Join-Path $AppSrc "data") -Force
    }
  }
  elseif (Test-Path (Join-Path $AppSrc "index.html")) {
    Copy-Item (Join-Path $AppSrc "index.html") (Join-Path $AppNw "index.html") -Force
    if (Test-Path (Join-Path $AppSrc "styles.css")) {
      Copy-Item (Join-Path $AppSrc "styles.css") (Join-Path $AppNw "styles.css") -Force
    }
    if (Test-Path (Join-Path $AppSrc "app.js")) {
      Copy-Item (Join-Path $AppSrc "app.js") (Join-Path $AppNw "app.js") -Force
    }
    if (Test-Path (Join-Path $AppSrc "data\demo.js")) {
      Copy-Item (Join-Path $AppSrc "data\demo.js") (Join-Path $AppNw "data\demo.js") -Force
    }
  }

  $pkg = Join-Path $AppNw "package.json"
  if (-not (Test-Path $pkg)) {
    Set-Content -Path $pkg -Encoding UTF8 -Value @'
{
  "name": "deu-negocio-app",
  "version": "1.0.0",
  "main": "index.html",
  "window": {
    "title": "Deu Negocio - App (celular)",
    "width": 390,
    "height": 844,
    "min_width": 360,
    "min_height": 640,
    "resizable": true
  }
}
'@
  }
}

function New-AppShortcut([string]$name, [string]$target, [string]$workDir, [string]$description) {
  if (-not (Test-Path $target)) {
    Write-Warning "nw.exe nao encontrado: $target"
    return
  }
  $lnkPath = Join-Path $Desktop $name
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($lnkPath)
  $lnk.TargetPath = $target
  $lnk.Arguments = ""
  $lnk.WorkingDirectory = $workDir
  $lnk.WindowStyle = 1
  $lnk.Description = $description
  $lnk.Save()
  Write-Host "OK atalho: $lnkPath"
}

Write-Host "=== Deu Negocio - sincronizar + atalhos ==="
Write-Host "Root: $Root"

$genScript = Join-Path $Root "scripts\generate-runtime-config.mjs"
if (Test-Path $genScript) {
  Write-Host "Gerando env.generated.js a partir do .env..."
  & node $genScript
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Falha ao gerar env (instale deps: npm install na raiz)"
  }
}

Sync-Admin
Write-Host "Admin sincronizado -> admin\nw-app"

Sync-App
Write-Host "App sincronizado -> app\nw-app / app\src"

$adminExe = Join-Path $AdminApp "nw.exe"
$appExe = Join-Path $AppNw "nw.exe"

New-AppShortcut -name "Deu Negocio Admin.lnk" -target $adminExe -workDir $AdminApp -description "Painel Admin Deu Negocio"
New-AppShortcut -name "Deu Negocio App (Celular).lnk" -target $appExe -workDir $AppNw -description "Preview app celular Deu Negocio"

Write-Host ""
Write-Host "Pronto. Feche e abra os atalhos para ver as mudancas."
