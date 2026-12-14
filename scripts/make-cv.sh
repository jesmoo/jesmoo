#!/usr/bin/env bash
# Renders /cv/print/ and /es/cv/print/ from a fresh build into public/cv/*.pdf (committed).
# Needs Google Chrome and a free local port; run outside the sandbox.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PORT="${PORT:-4499}"
npx astro build >/dev/null
mkdir -p public/cv
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory dist >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER' EXIT
sleep 1
for lang in en es; do
  path="/cv/print/"; [ "$lang" = es ] && path="/es/cv/print/"
  "$CHROME" --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=4000 \
    --user-data-dir="$(mktemp -d)" --print-to-pdf="public/cv/jesus-moo-cv-$lang.pdf" "http://127.0.0.1:$PORT$path" 2>/dev/null
done
ls -la public/cv
