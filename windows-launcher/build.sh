#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
OUT_DIR="$ROOT_DIR/dist-launcher"
mkdir -p "$OUT_DIR"

echo "[OpenUSB IA] Compilando inicializador Windows x64 (OpenUSB IA.exe)..."

cd "$SCRIPT_DIR"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-H=windowsgui -s -w" -o "$OUT_DIR/OpenUSB IA.exe" .

echo "[OK] Executável gerado em: $OUT_DIR/OpenUSB IA.exe"
