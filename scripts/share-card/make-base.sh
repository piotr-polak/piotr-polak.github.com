#!/usr/bin/env bash
# Render scripts/share-card/card.html to assets/images/share-card-base-fingerprint.png (1200x630).
# Run from the repository root: scripts/share-card/make-base.sh
set -euo pipefail
out=assets/images/share-card-base-fingerprint.png
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
/usr/bin/chromium --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --force-device-scale-factor=1 --window-size=1200,630 --user-data-dir="$tmp/profile" \
    --screenshot="$tmp/card.png" "file://$PWD/scripts/share-card/card.html" 2>/dev/null
magick "$tmp/card.png" -strip -define png:color-type=2 "$out"
magick identify "$out"
