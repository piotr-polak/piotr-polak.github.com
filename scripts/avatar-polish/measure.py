"""Byte size, colour and sharpness figures for the avatar candidates.

Run from the repository root:  python3 scripts/avatar-polish/measure.py
Sharpness is the variance of a 4-neighbour Laplacian on the luminance after a Lanczos downscale to
the physical display sizes (160 = 80px at 2x, 128 = 64px at 2x, 80 = 80px at 1x); higher is crisper.
Patches: cheek/nose skin (rows 95-115, cols 95-115), left background (rows 55-130, cols 0-12),
jacket (rows 160-195, cols 5-60), in 200x200 source pixels.
"""
from pathlib import Path

import numpy as np
from PIL import Image

D = Path("report/avatar")
FILES = ["original.png", "a0-original-reencoded-pq.png", "a-unsharp-pq.png", "b-balance-unsharp-pq.png",
         "c-background-neutral-unsharp-pq.png", "d-unsharp-q90.webp"]
print("| file | bytes | skin RGB | background RGB | jacket RGB | sharpness 160 / 128 / 80 |")
print("|---|---:|---|---|---|---|")
for f in FILES:
    im = Image.open(D / f).convert("RGB")
    a = np.asarray(im).astype(float)
    patch = lambda r0, r1, c0, c1: " ".join(str(int(round(v))) for v in a[r0:r1, c0:c1].reshape(-1, 3).mean(0))
    sharp = []
    for s in (160, 128, 80):
        g = np.asarray(im.resize((s, s), Image.Resampling.LANCZOS).convert("L")).astype(float)
        lap = g[1:-1, 1:-1] * 4 - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]
        sharp.append(f"{lap.var():.0f}")
    print(f"| {f} | {(D / f).stat().st_size} | {patch(95, 115, 95, 115)} | {patch(55, 130, 0, 12)} | "
          f"{patch(160, 195, 5, 60)} | {' / '.join(sharp)} |")
