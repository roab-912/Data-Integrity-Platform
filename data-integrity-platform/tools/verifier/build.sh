#!/bin/sh
# Cross-compiles the verifier for Windows, Linux and macOS.
# Output goes to the web service's public download directory.
set -e

OUT="${OUT:-../../services/web/public/download}"
mkdir -p "$OUT"

go mod tidy

build() {
  GOOS=$1 GOARCH=$2 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o "$OUT/$3" .
  echo "built $3"
}

build windows amd64 verifier-windows-amd64.exe
build linux   amd64 verifier-linux-amd64
build darwin  amd64 verifier-darwin-amd64
build darwin  arm64 verifier-darwin-arm64

echo "Done. Binaries in $OUT"
