#!/usr/bin/env bash
set -euo pipefail

# Builds the Electron app via electron-builder.
# Credentials live at ~/.github-report-generator/credentials.json, outside the
# project directory, so they are never picked up by the packager. This script
# also verifies the built output contains no credentials/config/env files.

cd "$(dirname "$0")/.."

echo "Building Electron app..."
npx electron-builder "$@"

OUT_DIR="dist"

echo "Verifying build output contains no credentials or env files..."
if find "$OUT_DIR" -type f \( -iname 'credentials.json' -o -iname '.env' -o -iname '.env.*' \) | grep -q .; then
  echo "ERROR: build output contains credentials/env files — aborting" >&2
  exit 1
fi

echo "✓ Verified: no credentials or env files in the build."
echo "✓ Build complete: $OUT_DIR"
