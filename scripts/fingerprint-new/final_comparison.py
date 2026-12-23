"""Check the rendered headers against the medium reference and lay out the 1x captures."""
import json
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageChops

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("report/fingerprint-new")
BEFORE = ROOT / "watermark/medium"
AFTER = ROOT / "final"


def verify():
    for browser in ("chromium", "firefox"):
        for theme in ("light", "dark"):
            key = f"{browser}-{theme}"
            data = json.loads((AFTER / f"{key}.json").read_text())
            reference = json.loads((BEFORE / f"{key}.json").read_text())
            assert not data["failures"]
            print(key, "minimum right gap", data["minimumRightGap"]["rightGap"])
            for view in data["views"]:
                width = view["width"]
                filename = f"{key}-{width}.png"
                image = Image.open(AFTER / filename).convert("RGB")
                x, end, h = int(view["left"]), int(view["right"]), int(view["patternHeight"])
                navy = image.getpixel((0, 0))
                assert navy == (29, 38, 53)
                assert (66, 85, 108) in {rgb for _, rgb in image.crop((x, 0, end, h)).getcolors(100000)}
                # Check all painted pixels, including antialiasing, at the edge.
                gap = end - 1 - max(i for i in range(end-50, end)
                                    if any(image.getpixel((i, y)) != navy for y in range(h)))
                assert gap >= 2, (filename, gap)
                if width not in (390, 1024, 1440):
                    continue
                old = next(r for r in reference["views"] if r["width"] == width)
                for prop in ("height", "patternHeight", "left", "right", "contrast", "bottom"):
                    assert old[prop] == view[prop], (filename, prop)
                before = Image.open(BEFORE / filename).convert("RGB")
                a, b, c, d = ImageChops.difference(before, image).getbbox()
                assert a >= x and c <= end and d <= h + 1
                # Count the solid ridge crossings in a horizontal scan through the whorl.
                # Follow the same point on the drawing as it moves right.
                span = view["right"] - view["left"]
                start = view["left"] + .54 * span
                shift = span * 1.07 * 35 / 221 - (3 if width < 768 else 5)

                def crossings(im, left):
                    pixels = im.load()
                    return sum(pixels[i-1, 40][1] < 62 <= pixels[i, 40][1]
                               for i in range(int(left), end))

                count = crossings(before, start), crossings(image, start + shift)
                assert count[0] - count[1] == 3, (filename, count)
                print(filename, "crossings", count, "shift", round(shift, 2), "blank pixels", gap)


def sheet():
    args = ["magick", "-size", "1920x584", "xc:#101722", "-gravity", "NorthWest"]

    def label(x, y, text, size=19, color="#AABFD6"):
        args.extend(["-font", "Liberation-Sans-Bold", "-pointsize", str(size),
                     "-fill", color, "-annotate", f"+{x}+{y}", text])

    label(32, 18, "Medium watermark", 31, "#F6F8FB")
    label(375, 29, "#42556C on #1D2635    /    1.99:1    /    Chromium, 1x")
    label(1352, 29, "1440 px")
    label(1498, 29, "390 px")
    for folder, y, title, port in [(BEFORE, 73, "Before", 4497), (AFTER, 324, "After", 4499)]:
        label(32, y, title, 22, "#F6F8FB")
        label(145, y + 3, f"127.0.0.1:{port}")
        for width, height, x in [(1440, 187, 32), (390, 176, 1498)]:
            args.extend(["(", folder / f"chromium-light-{width}.png", "-crop",
                         f"{width}x{height}+0+0", "+repage", ")", "-geometry",
                         f"+{x}+{y+37}", "-composite"])
    subprocess.run([*args, AFTER / "comparison.png"], check=True)


if __name__ == "__main__":
    verify()
    sheet()
