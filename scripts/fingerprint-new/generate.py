#!/usr/bin/env python3
"""Draw the header fingerprint and export both versions at 1024 px."""

import argparse
from pathlib import Path
from subprocess import run

INK = "#6B87A7"
HEADER_INK = "#42556C"
# Move the header drawing 35 units right within the same 221-unit canvas.
HEADER_BOX = "-137 -116 221 258"
STROKE = 5.6
BOX = "-102 -116 221 258"


def ridges(header=False):
    # Interrupted double spiral. Opposite half-turns have their centres
    # five units either side of the axis, giving the ridges a pitch of ten.
    for arm in (1, -1):
        core = "M2 9C2 3 -2 -3 -2 -9" if arm == 1 else "M2 9"
        for i in range(5):
            r = 5 + 10 * i
            sign = arm * (-1)**i
            x = sign * (r + 5)
            bend = (2, 2, 1, 0, 0)[i]
            start = x - sign * bend
            end = x + sign * bend
            arc = f"A{r} {r} 0 0 1 "
            if (arm, i) == (-1, 3):
                core += arc + "-1 -43.5M11 -43.5"
            if (arm, i) == (1, 1):
                core += arc + "2 23.1M-10 22.3"
            core += arc + f"{start} {-sign * 9}"
            if i < 4:
                core += f"C{start} {-sign} {end} {sign} {end} {sign * 9}"
        yield core

    # For the band, bridge the breaks in the right flank with tangent
    # curves. The narrower layouts expose more of the heel and crown.
    if header:
        yield "M52 41C49.8 45.1 48.2 49.3 45 53"
        yield "M62 77C60.6 81 57.8 84 54 87"

    # Crown and flanks, curving away from the core around the two deltas.
    yield "M50 -9V8C50 46 21 65 -9 64C-24 64 -36 56 -45 43"
    yield "M-50 9V-9C-50 -40 -27 -65 5 -65C36 -65 60 -40 60 -9C60 16 59 28 52 41"
    yield "M-60 2C-60 -42 -36 -76 5 -76C43 -76 70 -45 70 -7C70 24 62 34 62 51C62 63 66 66 62 77"
    yield "M-60 15C-59 32 -54 33 -54 48C-54 57 -58 66 -54 77"
    left = "M-65 70C-66 62 -64 59 -64 46C-64 34 -70 27 -70 3"
    middle = "M-72 89C-79 72 -75 61 -75 47C-75 32 -80 27 -80 3"
    outside = "M-79 100C-90 80 -85 62 -86 48C-87 32 -90 27 -90 3"
    if header:
        # Keep the dotted halves of the three outside ridges. Lead their
        # crowns out through the top even at the tallest phone crop.
        yield left + "C-70 -47 -43 -87 5 -87Q30 -87 44 -96"
        yield middle + "C-80 -54 -48 -98 5 -98Q21 -98 32 -105"
        yield outside + "C-90 -59 -55 -109 5 -109"
    else:
        yield left + "C-70 -47 -43 -87 5 -87C39 -87 63 -66 74 -40"
        yield "M78 -27C85 7 74 24 73 48C72 60 78 74 65 90"
        yield middle + "C-80 -54 -48 -98 5 -98C59 -98 91 -51 91 0C91 18 84 32 84 47C84 67 86 83 73 97"

    # Delta shoulders and the transverse ridges at the heel.
    yield "M-43 59C-13 85 25 73 " + ("45 53" if header else "47 53")
    shoulder = "C54 59 56 72 40 82" if header else "Q53 59 52 77"
    yield "M-44 78C-41 71 -36 79 -23 82C2 88 27 81 43 68" + shoulder
    yield "M-63 82C-58 100 -50 83 -29 90C3 101 32 88 40 82"
    yield "M-61 100C-54 105 -50 94 -30 100C-6 110 31 104 49 91L54 87"
    if header:
        return
    yield "M-44 108C-32 107 0 126 55 98"
    yield "M-57 111C-28 128 32 131 64 105"
    yield outside + "C-90 -59 -55 -109 5 -109C65 -109 101 -57 101 0C101 19 96 33 95 48C94 70 95 93 70 114C39 140 -55 145 -79 100Z"


def halftone(header):
    # Match the 45-degree screen in fingerprint-quiet.svg. On a wide header
    # the 530-unit live print is 308 px wide. Our 221-unit print is 526 px.
    scale = (308 / 530) / (526 / 221)
    pitch = 8.4853 * scale
    radii = [0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.09, 2.39, 2.69,
             2.99, 3.29, 3.59, 3.89, 4.19, 4.62]
    patterns = []
    strips = []
    for i, radius in enumerate(radii):
        tile = (f'patternUnits="userSpaceOnUse" width="{pitch:.4f}" height="{pitch:.4f}" '
                'patternTransform="rotate(45)"' if i == 0 else 'href="#dot0"')
        patterns.append(f'    <pattern id="dot{i}" {tile}>'
                        f'<circle cx="{pitch/2:.4f}" cy="{pitch/2:.4f}" r="{radius*scale:.4f}"/>'
                        '</pattern>')
        # Overlap the masks at the band boundaries so antialiasing cannot
        # leave a white seam. The final row dissolves towards the name.
        x = -12 - i * (18.75 * scale)
        strips.append(f'      <path d="M-160 -120H{x-66:.3f}l154 280H-160Z" fill="url(#dot{i})"/>')
    # The header now uses the original viewBox width. Keep the same
    # breakpoint relative to the print as in the double-width artwork.
    breakpoint = 350 if header else 700
    return "\n".join([
        "  <defs>",
        *patterns,
        f'    <style>@media (max-width: {breakpoint}px) '
        '{pattern {transform: rotate(45deg) scale(1.7)}}</style>',
        '    <mask id="fade" maskUnits="userSpaceOnUse" x="-120" y="-120" width="260" height="280">',
        '      <rect x="-120" y="-120" width="260" height="280" fill="white"/>',
        *strips,
        '    </mask>',
        '  </defs>',
    ])


def svg(dots, header=False):
    paths = "\n".join(f'      <path d="{d}"/>' for d in ridges(header))
    mask = ' mask="url(#fade)"' if dots else ""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="{HEADER_BOX if header else BOX}">
  <title>Fingerprint</title>
{halftone(header) if dots else ""}
  <g{mask}>
    <g transform="rotate(-17 0 10)" fill="none" stroke="{HEADER_INK if header else INK}" stroke-width="{STROKE}" stroke-linecap="round" stroke-linejoin="round">
{paths}
    </g>
  </g>
</svg>
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path, help="directory for standalone exports")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for dots in (True, False):
        name = "fingerprint-dots" if dots else "fingerprint-solid"
        source = args.out / (name + ".svg")
        art = svg(dots)
        source.write_text(art)
        if dots:
            Path("static/images/fingerprint-new.svg").write_text(svg(True, header=True))
        run(["rsvg-convert", "-h", "1024", "-o", source.with_suffix(".png"), source], check=True)
