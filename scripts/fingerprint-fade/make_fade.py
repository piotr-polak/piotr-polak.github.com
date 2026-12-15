#!/usr/bin/env python3
"""Rewrite the halftone fade (the <defs> block) of static/images/fingerprint-quiet.svg.

The fade runs along the diagonal from the top left to the bottom right in STEPS bands of equal width.
In band k the ridges keep the share 1 - (k / STEPS) ** POWER of their ink; holes on a 45-degree grid
remove the rest. A higher POWER keeps the dots strong for longer and drops them later.

Run from the repository root: python3 scripts/fingerprint-fade/make_fade.py
"""
import math
import re
from pathlib import Path

SVG = Path("static/images/fingerprint-quiet.svg")
PITCH = 8.4853      # grid pitch in SVG units, as in the banners
START_TOP = 280     # x where the fade starts on the top edge (y = -70)
START_BOTTOM = -50  # x where it starts on the bottom edge (y = 530)
WIDTH = 300         # horizontal distance from the first band to the end of the ink
STEPS = 16
POWER = 2.0


def removed(radius):
    """Share of a grid cell that a hole of this radius removes (the circle clipped to its cell)."""
    half = PITCH / 2
    n = 400
    inside = 0
    for i in range(n):
        for j in range(n):
            x = (i + 0.5) / n * half
            y = (j + 0.5) / n * half
            inside += x * x + y * y <= radius * radius
    return inside / (n * n)


def radius_for(ink):
    low, high = 0.0, PITCH / math.sqrt(2)
    for _ in range(30):
        mid = (low + high) / 2
        if 1 - removed(mid) > ink:
            low = mid
        else:
            high = mid
    return round((low + high) / 2, 2)


step = WIDTH / STEPS
radii = [radius_for(1 - (k / STEPS) ** POWER) for k in range(1, STEPS)]
half = PITCH / 2
lines = [
    "  <defs>",
    f"    <!-- Written by scripts/fingerprint-fade/make_fade.py: {STEPS} bands of {step:g} units, ink 1 - (k/{STEPS})^{POWER:g}.",
    "         Progressively larger holes turn the solid ridges into dots. -->",
    f'    <pattern id="ridge-1" patternUnits="userSpaceOnUse" width="{PITCH}" height="{PITCH}"',
    '             patternTransform="translate(4 -2) rotate(45)">',
    f'      <circle cx="{half:g}" cy="{half:g}" r="{radii[0]}" fill="black"/>',
    "    </pattern>",
]
for k, radius in enumerate(radii[1:], start=2):
    lines += [f'    <pattern id="ridge-{k}" href="#ridge-1">',
              f'      <circle cx="{half:g}" cy="{half:g}" r="{radius}" fill="black"/>',
              "    </pattern>"]
lines += ['    <mask id="fade" maskUnits="userSpaceOnUse" x="-120" y="-70" width="560" height="600">',
          '      <rect x="-120" y="-70" width="560" height="600" fill="white"/>',
          "      <!-- Staggered dots along the diagonal, from the top left to the bottom right. -->"]
for k in range(1, STEPS + 1):
    offset = (k - 1) * step
    fill = f"url(#ridge-{k})" if k < STEPS else "black"
    lines.append(f'      <polygon points="{START_TOP + offset:g},-70 700,-70 700,530 {START_BOTTOM + offset:g},530" fill="{fill}"/>')
lines += ["    </mask>", "  </defs>"]
text = SVG.read_text()
text, count = re.subn(r"  <defs>.*?</defs>", "\n".join(lines), text, flags=re.S)
assert count == 1
SVG.write_text(text)
print("radii", radii)
print("ink %", [round(100 * (1 - (k / STEPS) ** POWER)) for k in range(1, STEPS)])
