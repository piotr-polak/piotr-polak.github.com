#!/usr/bin/env bash
# Side-by-side comparison boards for the avatar candidates at the real header sizes.
# Run from the repository root:  bash scripts/avatar-polish/make-boards.sh
# Writes report/avatar/board.html and screenshots board-1x.png / board-2x.png (headless Chromium),
# mirroring the header styles in assets/sass/custom.scss: 2px ring in --avatar-ring, 15% radius,
# 1px --accent outline, on the light (#f7f5f0) and dark (#17191c) page backgrounds.
set -euo pipefail
dir=report/avatar
rows=(
  "original.png|original (committed, 62 KB)"
  "a0-original-reencoded-pq.png|a0: original pixels, pngquant"
  "a-unsharp-pq.png|a: mild unsharp, pngquant"
  "b-balance-unsharp-pq.png|b: half white balance + unsharp, pngquant"
  "c-background-neutral-unsharp-pq.png|c: background-only neutral + unsharp, pngquant"
  "d-unsharp-q90.webp|d: unsharp, WebP q90"
)
{
cat <<'EOF'
<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{margin:0;font:13px/1.3 system-ui,sans-serif;background:#888}
table{border-collapse:collapse}
td{padding:14px 18px;vertical-align:middle}
td.l{background:#f7f5f0;color:#212529} td.d{background:#17191c;color:#e4e6e9}
td.name{background:#fff;color:#000;width:260px;font-weight:600}
th{background:#fff;padding:6px 10px;font-size:12px}
img{display:block;object-fit:cover;border:2px solid;border-radius:15%}
td.l img{border-color:#ffffff;box-shadow:0 0 0 1px #1d3557}
td.d img{border-color:#2a2e33;box-shadow:0 0 0 1px #8ab4f8}
.s80{width:80px;height:80px}.s64{width:64px;height:64px}
</style></head><body><table>
<tr><th>candidate</th><th>light 80px</th><th>light 64px</th><th>dark 80px</th><th>dark 64px</th></tr>
EOF
for r in "${rows[@]}"; do
  f=${r%%|*}; label=${r#*|}
  printf '<tr><td class="name">%s</td>' "$label"
  for t in l d; do for s in 80 64; do printf '<td class="%s"><img class="s%s" src="%s"></td>' $t $s "$f"; done; done
  printf '</tr>\n'
done
echo '</table></body></html>'
} > "$dir/board.html"

profile=$(mktemp -d)
for dsf in 1 2; do
  chromium --headless=new --no-first-run --hide-scrollbars --user-data-dir="$profile" \
    --force-device-scale-factor=$dsf --window-size=760,700 \
    --screenshot="$PWD/$dir/board-${dsf}x.png" "file://$PWD/$dir/board.html" 2>/dev/null
  magick "$dir/board-${dsf}x.png" -trim +repage "$dir/board-${dsf}x.png"
done
rm -rf "$profile"
ls -l "$dir"/board-*x.png
