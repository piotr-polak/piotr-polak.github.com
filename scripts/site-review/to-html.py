"""Render a report in report/site-review-2026-12-23/ as a standalone HTML page with screenshot thumbnails.
Run from the Hugo root: uv run --no-project --with markdown python scripts/site-review/to-html.py [name] ["title"]
name defaults to site-review (site-review.md -> site-review.html); fixes renders fixes.md -> fixes.html."""
import re
from pathlib import Path
import sys

import markdown

out = Path("report/site-review-2026-12-23")
name = sys.argv[1] if len(sys.argv) > 1 else "site-review"
md = (out / f"{name}.md").read_text()
body = markdown.markdown(md, extensions=["extra", "sane_lists", "toc"])
def thumb(m):
    name = m.group(1)
    if not (out / name).exists():
        return m.group(0)
    return f'<a class="shot" href="{name}"><img src="{name}" alt="Screenshot {name}" loading="lazy"><span>{name}</span></a>'


body = re.sub(r"<code>([\w./-]+\.(?:png|jpg))</code>", thumb, body)
css = """
:root{color-scheme:light dark;--bg:#f6f8fb;--fg:#1c2534;--muted:#445369;--link:#365b84;--rule:#d6dfe9;--panel:#e8eef5;--band:#1d2635}
@media (prefers-color-scheme:dark){:root{--bg:#1c2534;--fg:#eef2f7;--muted:#b6c5d8;--link:#a9c3e3;--rule:#374559;--panel:#293547;--band:#121a26}}
body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.6 "IBM Plex Sans",system-ui,sans-serif}
header{background:var(--band);color:#f6f8fb;padding:28px 0}
.wrap{max-width:900px;margin:0 auto;padding:0 20px}
h1{margin:0;font-size:30px;line-height:1.2}
main h2{margin-top:2.2em;padding-bottom:.25em;border-bottom:1px solid var(--rule)}
main h3{margin-top:1.8em;font-size:19px}
a{color:var(--link)} code{font:15px "IBM Plex Mono",ui-monospace,monospace;background:var(--panel);padding:0 .25em;border-radius:3px}
li{margin:.25em 0}
.shot{display:inline-flex;flex-direction:column;gap:4px;margin:6px 10px 6px 0;vertical-align:top;text-decoration:none;font:13px "IBM Plex Mono",monospace}
.shot img{max-width:260px;max-height:170px;object-fit:cover;object-position:top;border:1px solid var(--rule);border-radius:4px}
"""
title = sys.argv[2] if len(sys.argv) > 2 else "Site review - www.piotrpolak.com (2026-12-23)"
body = re.sub(r"^<h1[^>]*>.*?</h1>", "", body, count=1, flags=re.S)
html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><style>{css}</style></head><body><header><div class="wrap"><h1>{title}</h1></div></header>
<main class="wrap">{body}</main></body></html>"""
(out / f"{name}.html").write_text(html)
print("wrote", out / f"{name}.html", len(html))
