"""Standalone 1200x627 version of the site's toolkit bar chart (data/charts/ai_toolkit_common_tools.yaml), in the site
palette with IBM Plex embedded, for sharing outside the site. Writes light and dark SVG and PNG files.
Run from the Hugo root: uv run --no-project --with pyyaml python scripts/figures/toolkit-chart-svg.py <output-dir>
Never overwrites: it stops if an output file already exists. Needs chromium for the PNG files."""
import base64
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from xml.sax.saxutils import escape

import yaml

out = Path(sys.argv[1])
chart = yaml.safe_load(Path("data/charts/ai_toolkit_common_tools.yaml").read_text())
fonts = {name: base64.b64encode(Path(f"static/fonts/{name}.woff2").read_bytes()).decode()
         for name in ("ibm-plex-sans-latin-wght-normal", "ibm-plex-mono-latin-400-normal", "ibm-plex-mono-latin-600-normal")}
palettes = {
    "light": dict(bg="#f6f8fb", fg="#1c2534", muted="#445369", bar="#5d7592", top="#365b84", rule="#d6dfe9"),
    "dark": dict(bg="#1c2534", fg="#e7ecf4", muted="#b6c5d8", bar="#7f95b2", top="#f8efdf", rule="#374559"),
}
W, H, left, right, top = 1200, 627, 200, 1100, 150
rows = chart["rows"]
peak = max(v for _, v in rows)
step = 37


def svg(p):
    css = f"""@font-face{{font-family:"IBM Plex Sans";src:url(data:font/woff2;base64,{fonts['ibm-plex-sans-latin-wght-normal']}) format("woff2");font-weight:100 700}}
@font-face{{font-family:"IBM Plex Mono";src:url(data:font/woff2;base64,{fonts['ibm-plex-mono-latin-400-normal']}) format("woff2");font-weight:400}}
@font-face{{font-family:"IBM Plex Mono";src:url(data:font/woff2;base64,{fonts['ibm-plex-mono-latin-600-normal']}) format("woff2");font-weight:600}}
text{{font-family:"IBM Plex Sans",sans-serif;fill:{p['fg']}}}.m{{font-family:"IBM Plex Mono",monospace}}"""
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img">',
             f"<title>{escape(chart['title'])}</title><style>{css}</style>",
             f'<rect width="{W}" height="{H}" fill="{p["bg"]}"/>',
             f'<text x="60" y="78" font-size="34" font-weight="610">{escape(chart["title"])}</text>',
             f'<text x="60" y="116" font-size="20" style="fill:{p["muted"]}">{escape(chart["subtitle"])}</text>']
    for i, (name, value) in enumerate(rows):
        y = top + i * step
        bold = ' font-weight="600"' if value == peak else ""
        width = (right - left - 50) * value / peak
        parts.append(f'<text class="m" x="{left - 16}" y="{y + 19}" font-size="20" text-anchor="end"{bold}>{escape(name)}</text>')
        parts.append(f'<rect x="{left}" y="{y + 3}" width="{width:.1f}" height="22" fill="{p["top"] if value == peak else p["bar"]}"/>')
        parts.append(f'<text x="{left + width + 12:.1f}" y="{y + 20}" font-size="19"{bold}>{value}</text>')
    parts.append(f'<line x1="60" x2="{W - 60}" y1="{H - 62}" y2="{H - 62}" stroke="{p["rule"]}" stroke-width="2"/>')
    parts.append(f'<text x="60" y="{H - 28}" font-size="17" style="fill:{p["muted"]}">{escape(chart["source"])}</text>')
    parts.append(f'<text class="m" x="{W - 60}" y="{H - 28}" font-size="17" font-weight="600" text-anchor="end" style="fill:{p["muted"]}">piotrpolak.com</text>')
    return "\n".join(parts + ["</svg>"])


for theme, p in palettes.items():
    stem = out / f"ai-toolkit-common-tools-site-palette-{theme}"
    for ext in (".svg", ".png"):
        if stem.with_suffix(ext).exists():
            sys.exit(f"{stem.with_suffix(ext)} exists; not overwriting")
    stem.with_suffix(".svg").write_text(svg(p))
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([shutil.which("chromium"), "--headless=new", "--disable-gpu", "--hide-scrollbars",
                        f"--window-size={W},{H}", "--force-device-scale-factor=1", f"--user-data-dir={tmp}/p",
                        "--virtual-time-budget=2000", f"--screenshot={stem.with_suffix('.png')}",
                        stem.with_suffix(".svg").resolve().as_uri()], check=True, capture_output=True)
    print(stem.with_suffix(".svg"), stem.with_suffix(".png"))
