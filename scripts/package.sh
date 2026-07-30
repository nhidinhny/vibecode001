#!/usr/bin/env bash
set -euo pipefail

# Package script for macOS distribution
# Creates a tarball with only tracked files, excludes sensitive/dev files

cd "$(dirname "$0")/.."
PROJECT="${1:-github-report-generator}"
OUT="${2:-../${PROJECT}.tgz}"
SCAN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/github-report-generator-scan.XXXXXX")"

cleanup() {
  rm -rf "$SCAN_DIR"
}
trap cleanup EXIT

echo "Packaging $PROJECT to $OUT..."

git ls-files -z \
  ':!:.vscode/*' \
  ':!:scripts/package.sh' ':!:.gitattributes' ':!:.gitignore' \
  | tar --null -T - -s "#^#${PROJECT}/#" -czf "$OUT"

echo "Wrote $OUT"

# Verify that sensitive/local files are not present.
if tar tzf "$OUT" | grep -qiE '(^|/)\.env($|\.)|config/[^/]*\.json|(^|/)data/|(^|/)\.git/|credentials\.json$'; then
  echo "ERROR: package contains sensitive/dev files — aborting" >&2
  rm "$OUT"
  exit 1
fi

# Scan packaged text content for common credential formats.
tar xzf "$OUT" -C "$SCAN_DIR"
SECRET_PATTERN='ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----'

if grep -RIEq \
  --exclude='package-lock.json' \
  --exclude='*.png' --exclude='*.jpg' --exclude='*.jpeg' \
  "$SECRET_PATTERN" "$SCAN_DIR"; then
  echo "ERROR: package content matches a common credential pattern — aborting" >&2
  rm "$OUT"
  exit 1
fi

echo "✓ Verified: no sensitive files or common credential patterns found."
echo "✓ Package ready for distribution: $OUT"
