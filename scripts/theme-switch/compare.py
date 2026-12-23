"""From the repository root: python3 scripts/theme-switch/compare.py report/theme-switch

Compares the before/after output of scripts/theme-switch/check.mjs:
 - nav bar crops before vs after: the bounding box of changed pixels (should be the switcher only)
 - nav bar at the window top vs the scroll header, per run (should be pixel-identical)
 - nav geometry before vs after: row height and link boxes (should be unchanged), switcher and button boxes
 - icon contrast on the bar, footer button sizes, console errors and layout shift
"""
import json
import sys

from PIL import Image, ImageChops

out = sys.argv[1]
views = ["1440-light", "1440-dark", "1024-light", "1024-dark", "390-light", "390-dark"]


def diff(a, b):
    A = Image.open(f"{out}/{a}.png").convert("RGB")
    B = Image.open(f"{out}/{b}.png").convert("RGB")
    if A.size != B.size:
        return f"size {A.size} vs {B.size}"
    box = ImageChops.difference(A, B).getbbox()
    return "identical" if box is None else f"differs in {box}"


print("Pixels")
for v in views:
    print(f"  {v}: before/after nav bar {diff(f'before-{v}-nav', f'after-{v}-nav')}")
    for t in ["before", "after"]:
        print(f"  {v}: {t} nav bar vs scroll header {diff(f'{t}-{v}-nav-at-top', f'{t}-{v}-scroll-header')}")

m = {t: json.load(open(f"{out}/{t}-metrics.json")) for t in ["before", "after"]}
print("Geometry")
for vb, va in zip(m["before"]["views"], m["after"]["views"]):
    tag = f"{va['w']}-{va['scheme']}"
    b, a = vb["top"]["main"], va["top"]["main"]
    fa = va["scrolled"]["floating"]
    same_links = b["links"] == a["links"] and b["row"][2:] == a["row"][2:]
    same_float = [l[0] for l in a["links"]] == [l[0] for l in fa["links"]] and a["row"][3] == fa["row"][3]
    print(f"  {tag}: row {a['row'][3]}px, links unchanged {same_links}, scroll header matches {same_float}, "
          f"overflow {va['top']['overflow']}, CLS {vb['cls']} -> {va['cls']}")
    for t, s in [("before", b["switcher"]), ("after", a["switcher"])]:
        if s:
            print(f"    {t} switcher {s['box']} bg {s['background']} radius {s['borderRadius']} "
                  f"marker {s['marker']['w']}x{s['marker']['h']} {s['marker']['bg']} shadow {s['marker']['shadow']}")
            for btn in s["buttons"]:
                print(f"      {btn['choice']:5} pressed {btn['pressed']:5} {btn['box'][2]}x{btn['box'][3]} "
                      f"{btn['color']} contrast {btn['contrast']}:1")
    if "footerScrolled" in va:
        for t, src in [("before", vb), ("after", va)]:
            for btn in src["footerScrolled"]["footer"]["buttons"]:
                print(f"    {t} footer {btn['choice']:5} pressed {btn['pressed']:5} {btn['box'][2]}x{btn['box'][3]} "
                      f"bg {btn['background']} shadow {btn['boxShadow']} contrast {btn['contrast']}:1")
for t in ["before", "after"]:
    print(f"{t}: focus {m[t]['focus']}, console errors {len(m[t]['errors'])} {m[t]['errors']}")
