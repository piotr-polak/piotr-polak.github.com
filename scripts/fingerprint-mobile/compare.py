"""Compare before/after header screenshots and header heights.

Run from the worktree root: python3 scripts/fingerprint-mobile/compare.py report/fingerprint-mobile
"""
import csv
import sys
from pathlib import Path

from PIL import Image, ImageChops

root = Path(sys.argv[1])
ok = True
for before in sorted((root / "before").glob("*.png"), key=lambda p: (p.stem.rsplit("-", 1)[0], int(p.stem.rsplit("-", 1)[1]))):
    after = root / "after" / before.name
    width = int(before.stem.rsplit("-", 1)[1])
    a, b = Image.open(before).convert("RGB"), Image.open(after).convert("RGB")
    if a.size != b.size:
        print(f"{before.name}: size {a.size} -> {b.size}")
        ok = False
        continue
    box = ImageChops.difference(a, b).getbbox()
    changed = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v else 0).histogram()[255]
    status = "identical" if box is None else f"{changed} px differ in {box}"
    if width >= 768 and box is not None:
        ok = False
    print(f"{before.name}: {status}")
for name in sorted(p.name for p in (root / "before").glob("*.csv")):
    rows = {r["width"]: r for r in csv.DictReader(open(root / "before" / name))}
    after = {r["width"]: r for r in csv.DictReader(open(root / "after" / name))}
    for w, r in rows.items():
        for key in ("band_height", "header_bottom"):
            if r[key] != after[w][key]:
                print(f"{name} {w}: {key} {r[key]} -> {after[w][key]}")
                ok = False
print("OK" if ok else "DIFFERENCES")
