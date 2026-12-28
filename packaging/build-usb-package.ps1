param(
    [string]$OutputDrive = "",
    [string]$LlamafileUrl = "https://github.com/mozilla-ai/llamafile/releases/download/0.10.7/llamafile-0.10.7",
    [string]$ModelUrl = "https://huggingface.co/HauhauCS/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive/resolve/main/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf",
    [string]$ModelFileName = "Gemma-4-E2B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf",
    [switch]$SkipModelDownload
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir

if ([string]::IsNullOrWhiteSpace($OutputDrive)) {
    $PackageDir = Join-Path $ProjectRoot "OpenUSB-IA"
} else {
    $PackageDir = Join-Path $OutputDrive "OpenUSB-IA"
}

Write-Host "=== OpenUSB IA - Empacotador Comercial de Pendrive (16 GB) ===" -ForegroundColor Cyan
Write-Host "Destino: $PackageDir"

$Dirs = @(
    $PackageDir,
    (Join-Path $PackageDir "runtime"),
    (Join-Path $PackageDir "models"),
    (Join-Path $PackageDir "interface"),
    (Join-Path $PackageDir "config"),
    (Join-Path $PackageDir "dados"),
    (Join-Path $PackageDir "docs")
)
foreach ($d in $Dirs) {
    New-Item -ItemType Directory -Force -Path $d | Out-Null
}

Write-Host "[1/5] Instalando dependencias e compilando interface OpenUSB IA..." -ForegroundColor Yellow
Push-Location $ProjectRoot
try {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "Node.js/npm nao encontrado no PATH. Instale Node.js 20+ (https://nodejs.org/)."
    }
    npm install
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao instalar dependencias npm."
    }
    npm run build
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao compilar a interface com Vite."
    }
    $TargetDist = Join-Path $PackageDir "interface\dist"
    if (Test-Path $TargetDist) {
        Remove-Item -Recurse -Force $TargetDist
    }
    Copy-Item -Recurse -Force (Join-Path $ProjectRoot "dist") $TargetDist
} finally {
    Pop-Location
}

Write-Host "[2/5] Compilando inicializador nativo OpenUSB IA.exe..." -ForegroundColor Yellow
& (Join-Path $ProjectRoot "windows-launcher\build.ps1")
Copy-Item -Force (Join-Path $ProjectRoot "dist-launcher\OpenUSB IA.exe") (Join-Path $PackageDir "OpenUSB IA.exe")

$LlamaExe = Join-Path $PackageDir "runtime\llamafile.exe"
if (-not (Test-Path $LlamaExe)) {
    Write-Host "[3/5] Baixando motor llamafile 0.10.7 para Windows..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $LlamafileUrl -OutFile $LlamaExe -UseBasicParsing
} else {
    Write-Host "[3/5] Motor llamafile.exe ja presente em runtime/." -ForegroundColor Green
}

$ModelPath = Join-Path $PackageDir (Join-Path "models" $ModelFileName)
$ExistingModels = Get-ChildItem -Path (Join-Path $PackageDir "models") -Filter "*.gguf" -ErrorAction SilentlyContinue
if (-not $SkipModelDownload -and -not $ExistingModels) {
    Write-Host "[4/5] Baixando $ModelFileName..." -ForegroundColor Yellow
    if (Get-Command Start-BitsTransfer -ErrorAction SilentlyContinue) {
        Start-BitsTransfer -Source $ModelUrl -Destination $ModelPath -Description "Baixando modelo GGUF local"
    } else {
        Invoke-WebRequest -Uri $ModelUrl -OutFile $ModelPath -UseBasicParsing
    }
} else {
    Write-Host "[4/5] Etapa de modelo ignorada/pronta. Voce pode colocar qualquer arquivo .gguf dentro de OpenUSB-IA\models\." -ForegroundColor Green
}

Write-Host "[5/5] Copiando configuracoes, manual e licencas..." -ForegroundColor Yellow
Copy-Item -Force (Join-Path $ProjectRoot "config\openusb.json") (Join-Path $PackageDir "config\openusb.json")
Copy-Item -Force (Join-Path $ProjectRoot "docs\manual.html") (Join-Path $PackageDir "docs\manual.html")
Copy-Item -Force (Join-Path $ProjectRoot "docs\licencas.html") (Join-Path $PackageDir "docs\licencas.html")

$HiddenDirs = @("runtime", "models", "interface", "config", "dados", "docs")
foreach ($hd in $HiddenDirs) {
    attrib +h (Join-Path $PackageDir $hd)
}

Write-Host ""
Write-Host "[CONCLUIDO] Pacote pronto em: $PackageDir" -ForegroundColor Green
Write-Host "Dica: basta colocar qualquer arquivo .gguf na pasta OpenUSB-IA\models\ e executar OpenUSB IA.exe."
