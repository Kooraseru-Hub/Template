#!/usr/bin/env bash
set -euo pipefail
component="$(cd "$(dirname "$0")" && pwd)"
theme="$(mktemp)"
trap 'rm -f "$theme"' EXIT
curl --fail --silent --show-error --location --retry 3 --max-time 30 \
  'https://raw.githubusercontent.com/Kooraseru-Hub/.github/c971ee6387c451fccd3fe01f062065f249d29291/config/benchmark-theme.json' \
  -o "$theme"
npm ci --prefix "$component" --ignore-scripts --no-audit --no-fund
node "$component/render.cjs" "$1" "$theme" "${2:-full}"
