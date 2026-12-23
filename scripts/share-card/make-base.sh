#!/usr/bin/env bash
# Render scripts/share-card/card.html to assets/images/share-card-base-navy.png (1200x630), the base of every
# generated share card, and make the transparent title canvases Hugo wraps the page title in.
# Run from the repository root: scripts/share-card/make-base.sh  (needs chromium and ImageMagick)
set -euo pipefail
out=assets/images/share-card-base-navy.png
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
/usr/bin/chromium --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --force-device-scale-factor=1 --window-size=1200,630 --user-data-dir="$tmp/profile" \
    --virtual-time-budget=2000 --screenshot="$tmp/card.png" "file://$PWD/scripts/share-card/card.html" 2>/dev/null
magick "$tmp/card.png" -strip -define png:color-type=2 "$out"
# Title canvases: full width, and narrow for cards with a poster on the right (share_poster in front matter)
magick -size 1040x290 xc:none PNG32:assets/images/share-card-title.png
magick -size 620x290 xc:none PNG32:assets/images/share-card-title-narrow.png
magick identify "$out" assets/images/share-card-title.png assets/images/share-card-title-narrow.png
