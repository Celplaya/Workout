#!/bin/sh
# Bouwt de ingebedde apps naar web/public, zodat Vite ze meeneemt in dist en
# de service worker ze offline kan bewaren:
#   apps/journey    (React)        → web/public/journey/
#   apps/wortschatz (plain JS)     → web/public/words/
# Draait automatisch vóór `npm run build` (prebuild).
set -eu

WEB="$(cd "$(dirname "$0")/.." && pwd)"
APPS="$WEB/../apps"

if command -v pnpm >/dev/null 2>&1; then PNPM=pnpm; else PNPM="npx -y pnpm@9"; fi

echo "Gebedstijden-module voor de server bouwen…"
node "$WEB/scripts/build-prayer-lib.mjs"

echo "journey bouwen…"
(cd "$APPS/journey" && $PNPM install --frozen-lockfile && $PNPM run build)

echo "Wortschatz kopiëren…"
rm -rf "$WEB/public/words"
mkdir -p "$WEB/public/words"
cp -R "$APPS/wortschatz/." "$WEB/public/words/"
# Versie-parameter tegen een verouderde iOS-cache (de service worker negeert hem).
SHA="$(git -C "$WEB" rev-parse --short HEAD 2>/dev/null || date +%s)"
sed -E "s#(src|href)=\"(app\.js|data\.js|mascot\.js|style\.css|sync\.js|vendor/pocketbase\.umd\.js)\"#\1=\"\2?v=${SHA}\"#g" \
  "$APPS/wortschatz/wortschatz.html" > "$WEB/public/words/index.html"
rm "$WEB/public/words/wortschatz.html"
