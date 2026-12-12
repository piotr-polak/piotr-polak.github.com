"""Deterministic polish candidates for the header portrait (static/avatar.png).

Run from the repository root:  python3 scripts/avatar-polish/make-variants.py
Reads report/avatar/original.png (a copy of the committed static/avatar.png) and writes the
candidates to report/avatar/. Only global, pixel-preserving operations are used: no crop, no
resize, no generative or face-specific processing. The same input always gives the same output.
"""
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path("report/avatar")
src = Image.open(OUT / "original.png").convert("RGB")
a = np.asarray(src).astype(np.float64)


def save_png(img: Image.Image, name: str) -> None:
    # Lossless, maximum zlib effort; no metadata chunks are copied over.
    img.save(OUT / name, format="PNG", optimize=True, compress_level=9)


def to_img(arr: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(np.rint(arr), 0, 255).astype(np.uint8), "RGB")


# Background reference: the flat grey patches at the left and right edges, well clear of hair and face.
patches = [a[55:130, 0:12], a[0:90, 186:200]]
bg = np.concatenate([p.reshape(-1, 3) for p in patches]).mean(axis=0)

# (o) Original pixels, re-encoded losslessly: shows what compression alone saves.
save_png(src, "a0-original-reencoded.png")

# (a) Mild unsharp mask on luminance-like detail (radius 1 px, 40 %, threshold 3 levels), lossless PNG.
sharp = src.filter(ImageFilter.UnsharpMask(radius=1.0, percent=40, threshold=3))
save_png(sharp, "a-unsharp.png")

# (b) Gentle global white balance: per-channel gains that make the background grey neutral
#     (it carries a slight green cast), applied at half strength so skin moves only a little,
#     plus the same mild unsharp mask as (a).
gains = bg.mean() / bg
gains = 1 + 0.5 * (gains - 1)
balanced = to_img(a * gains)
balanced = balanced.filter(ImageFilter.UnsharpMask(radius=1.0, percent=40, threshold=3))
save_png(balanced, "b-balance-unsharp.png")

# (c) Background-only neutralising: the full green-cast correction, weighted by a soft mask of
#     pixels close in colour to the background grey and low in saturation. Face, hair edge,
#     glasses and jacket keep their original values (mask ~0 there).
dist = np.linalg.norm(a - a.mean(axis=2, keepdims=True), axis=2)  # chroma magnitude
lum = a.mean(axis=2)
near_grey = np.clip(1 - (dist - 8) / 6, 0, 1)            # 1 below 8 levels of chroma, 0 above 14
bright = np.clip((lum - 140) / 15, 0, 1)                  # background is 155-195; jacket/shadows excluded
mask = near_grey * bright
mask_img = Image.fromarray((mask * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(3))
mask = np.asarray(mask_img).astype(np.float64)[..., None] / 255
neutral = a * (bg.mean() / bg)
bgclean = to_img(a * (1 - mask) + neutral * mask)
bgclean = bgclean.filter(ImageFilter.UnsharpMask(radius=1.0, percent=40, threshold=3))
save_png(bgclean, "c-background-neutral-unsharp.png")
mask_img.resize((400, 400), Image.Resampling.NEAREST).save(OUT / "c-mask-preview.png")

# (d) WebP of (a) for size comparison: lossless, and lossy at quality 90.
sharp.save(OUT / "d-unsharp-lossless.webp", format="WEBP", lossless=True, method=6)
sharp.save(OUT / "d-unsharp-q90.webp", format="WEBP", quality=90, method=6)

# Quantised PNG (pngquant 256-colour palette with dithering): same format and filename, far fewer bytes.
# pngquant is deterministic for a given input and version; --strip drops metadata.
for name in ["a0-original-reencoded", "a-unsharp", "b-balance-unsharp", "c-background-neutral-unsharp"]:
    subprocess.run(["pngquant", "--quality=85-98", "--speed", "1", "--strip", "--force",
                    "--output", str(OUT / f"{name}-pq.png"), str(OUT / f"{name}.png")], check=True)

print("background mean RGB", np.round(bg, 1), "half-strength gains", np.round(gains, 4))
for f in sorted(OUT.glob("*")):
    if f.suffix in (".png", ".webp") and "board" not in f.name and "3x" not in f.name and "mask" not in f.name and not f.name.startswith(("cmp", "pq-", "m.")):
        print(f"{f.stat().st_size:>7}  {f.name}")
