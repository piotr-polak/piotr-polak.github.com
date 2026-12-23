#!/usr/bin/env bash
# Make assets/fonts/IBMPlexSans-SemiBold-latin.ttf, the face Hugo draws share card titles with (images.Text needs
# a static TrueType font). It is the site's own variable Plex Sans WOFF2 fixed at weight 600, Latin subset.
# Run from the repository root: scripts/share-card/make-title-font.sh  (fontTools runs through uv, nothing is installed)
set -euo pipefail
uv run --no-project --with 'fonttools[woff]' python - <<'PY'
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
font = instancer.instantiateVariableFont(TTFont("static/fonts/ibm-plex-sans-latin-wght-normal.woff2"), {"wght": 600})
font.flavor = None
font.save("assets/fonts/IBMPlexSans-SemiBold-latin.ttf")
PY
ls -l assets/fonts/IBMPlexSans-SemiBold-latin.ttf
