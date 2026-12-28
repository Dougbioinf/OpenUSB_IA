$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$OutDir = Join-Path $RootDir "dist-launcher"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    throw "Go nao encontrado no PATH. Instale Go 1.22+ (https://go.dev/dl/) para compilar OpenUSB IA.exe."
}

Write-Host "[OpenUSB IA] Compilando inicializador Windows x64 (OpenUSB IA.exe)..." -ForegroundColor Cyan

# Opcional: gera openusb.ico a partir da identidade visual sem fundo usando Python + Pillow
$PngLogo = Join-Path $RootDir "public\assets\openusb_logo.png"
$IcoPath = Join-Path $ScriptDir "openusb.ico"
if ((Test-Path $PngLogo) -and (Get-Command python -ErrorAction SilentlyContinue)) {
    try {
        python -c "from PIL import Image; img = Image.open(r'$PngLogo'); img.save(r'$IcoPath', format='ICO', sizes=[(256,256),(128,128),(64,64),(48,48),(32,32),(16,16)])" 2>$null
    } catch {
        # Continua sem icone caso Pillow nao esteja instalado
    }
}

# Se rsrc estiver instalado, embute o manifesto e o icone no recurso .syso
$SysoPath = Join-Path $ScriptDir "rsrc_windows_amd64.syso"
if (Get-Command rsrc -ErrorAction SilentlyContinue) {
    if (Test-Path $IcoPath) {
        rsrc -arch amd64 -manifest (Join-Path $ScriptDir "app.manifest") -ico $IcoPath -o $SysoPath
    } else {
        rsrc -arch amd64 -manifest (Join-Path $ScriptDir "app.manifest") -o $SysoPath
    }
}

Push-Location $ScriptDir
try {
    $env:GOOS = "windows"
    $env:GOARCH = "amd64"
    $env:CGO_ENABLED = "0"
    go build -trimpath -ldflags="-H=windowsgui -s -w" -o (Join-Path $OutDir "OpenUSB IA.exe") .
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao compilar OpenUSB IA.exe."
    }
    Write-Host "[OK] Gerado: $OutDir\OpenUSB IA.exe" -ForegroundColor Green
} finally {
    Pop-Location
}
