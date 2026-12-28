#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
PACKAGE_DIR="${1:-$PROJECT_ROOT/OpenUSB-IA}"

LLAMAFILE_URL="${LLAMAFILE_URL:-https://github.com/mozilla-ai/llamafile/releases/download/0.10.7/llamafile-0.10.7}"
MODEL_URL="${MODEL_URL:-https://huggingface.co/HauhauCS/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive/resolve/main/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf}"
MODEL_FILE="${MODEL_FILE:-Gemma-4-E2B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf}"
SKIP_MODEL="${SKIP_MODEL:-0}"

echo "=== OpenUSB IA — Montagem da Imagem Comercial USB (16 GB) ==="
echo "Destino: $PACKAGE_DIR"

mkdir -p "$PACKAGE_DIR"/{runtime,models,interface,config,dados,docs}

echo "[1/5] Instalando dependências e compilando interface web..."
cd "$PROJECT_ROOT"
npm install
npm run build
rm -rf "$PACKAGE_DIR/interface/dist"
cp -r "$PROJECT_ROOT/dist" "$PACKAGE_DIR/interface/dist"

echo "[2/5] Compilando OpenUSB IA.exe (Windows x64)..."
bash "$PROJECT_ROOT/windows-launcher/build.sh"
cp "$PROJECT_ROOT/dist-launcher/OpenUSB IA.exe" "$PACKAGE_DIR/OpenUSB IA.exe"

echo "[3/5] Verificando runtime llamafile 0.10.7 (Windows)..."
if [ ! -f "$PACKAGE_DIR/runtime/llamafile.exe" ]; then
  curl -fL "$LLAMAFILE_URL" -o "$PACKAGE_DIR/runtime/llamafile.exe"
fi

echo "[4/5] Verificando modelo GGUF em models/..."
if [ "$SKIP_MODEL" != "1" ] && ! ls "$PACKAGE_DIR/models/"*.gguf >/dev/null 2>&1; then
  curl -fL "$MODEL_URL" -o "$PACKAGE_DIR/models/$MODEL_FILE"
fi

echo "[5/5] Copiando configurações e documentos..."
cp "$PROJECT_ROOT/config/openusb.json" "$PACKAGE_DIR/config/openusb.json"
cp "$PROJECT_ROOT/docs/manual.html" "$PACKAGE_DIR/docs/manual.html"
cp "$PROJECT_ROOT/docs/licencas.html" "$PACKAGE_DIR/docs/licencas.html"

echo "[OK] Estrutura OpenUSB-IA gerada em: $PACKAGE_DIR"
echo "Coloque qualquer .gguf em $PACKAGE_DIR/models/ e execute OpenUSB IA.exe no Windows."
