"""Short before/after page for the site review fixes: report/site-review-2026-12-23/fixes.html.
Run from the Hugo root: python3 scripts/site-review/fixes-html.py  (details are in fixes.md next to it)"""
from html import escape
from pathlib import Path

out = Path("report/site-review-2026-12-23")
# (finding, status, before, after)
rows = [
    ("M1 Consulting-style copy", "Reverted at the owner's request: home intro, About lead and description read as live.",
     "chromium-home-1440-light.png", "after/chromium-home-1440-light.png"),
    ("M2 Long share-card titles", "Title size steps down with length; every card checked.",
     "share-long.png", "after-share-long.jpg"),
    ("S1 Share cards in the site style", "Navy band, current avatar, Plex, no fingerprint or gold; webinar poster on a 1200x630 card.",
     "share-cards-sheet.png", "share-cards-sheet-after.png"),
    ("S1 Webinar card", "Poster beside the title instead of a square image.", "share-webinar.png", "after-share-webinar.jpg"),
    ("S2 Dark-mode band", "Darker identity band (#121a26) above the unchanged nav bar.",
     "chromium-home-1440-dark.png", "after-home-1440-dark.png"),
    ("S3 One article-list layout", "Home and 404 use the shared entries and index rows; no clamped summaries.",
     "chromium-missing-1440-light.png", "after-missing-1440-light.png"),
    ("S4 Plain ASCII punctuation", "Typographer off; 8 em dashes replaced.", "talk-chromium-1440-light.png", "after/talk-chromium-1440-light.png"),
    ("S5 Toolkit chart", "HTML chart in Plex and the site palette, with a source caption.",
     "chart-chromium-1440-light.png", "after-chart-1440-dark.png"),
    ("S5 CRA classes diagram", "HTML tree in the site palette, both themes, stacks on phones.",
     "classes-chromium-1024-dark.png", "after-classes-1024-dark.png"),
    ("S9 One theme control", "Nav-row slider from 768px; footer group on phones; phone masthead keeps only contact links.",
     "chromium-home-390-light.png", "after-home-390-light.png"),
    ("S10 Topics page", "Titled Topics; legacy archives hidden (noindex, no sitemap) but still served.",
     "chromium-topics-1440-light.png", "after/chromium-topics-1440-light.png"),
    ("N1 Sans in headings", "Standard numbers and dates in headings and sentences use Plex Sans.",
     "chromium-articles-1440-light.png", "after-articles-1440-light.png"),
    ("N1 Tracker notes", "Dates in notes and 'Checked on' headings in Plex Sans.", "detail-tracker-390-light.png", "after-tracker-390-light.png"),
    ("N2, N11 Tracker", "Counts in their own column; no targets on published standards.",
     "chromium-tracker-1440-light.png", "after-tracker-1440-light.png"),
    ("N3 Narrow phones", "11px nav gaps at 320px; contact links keep labels.", "narrow-home-320-light.png", "after-home-320-light.png"),
    ("N12 Topic tags", "A topic page does not repeat its own tag.", "chromium-ai-1440-light.png", "after/chromium-ai-1440-light.png"),
    ("N13 Past talks", "Data-driven list on About and Contact (one documented webinar; nothing invented).",
     "chromium-contact-1440-dark.png", "after-contact-1440-dark.png"),
]
for _, _, a, b in rows:
    assert (out / a).exists() and (out / b).exists(), (a, b)
fig = lambda src, label: f'<figure><a href="{src}"><img src="{src}" alt="{label}: {escape(src)}" loading="lazy"></a><figcaption>{label} - <code>{escape(src)}</code></figcaption></figure>'
items = "\n".join(f"<section><h2>{escape(t)}</h2><p>{escape(s)}</p><div class=pair>{fig(a, 'Before')}{fig(b, 'After')}</div></section>"
                  for t, s, a, b in rows)
html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Site review fixes - before and after</title><style>
:root{{color-scheme:light dark;--bg:#f6f8fb;--fg:#1c2534;--muted:#445369;--link:#365b84;--rule:#d6dfe9;--band:#1d2635}}
@media (prefers-color-scheme:dark){{:root{{--bg:#1c2534;--fg:#e7ecf4;--muted:#b6c5d8;--link:#b2cdeb;--rule:#374559;--band:#121a26}}}}
body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 "IBM Plex Sans",system-ui,sans-serif}}
header{{background:var(--band);color:#f6f8fb;padding:24px 0}} header p{{margin:.3em 0 0;color:#cfdae9}}
.wrap{{max-width:1100px;margin:0 auto;padding:0 20px}} h1{{margin:0;font-size:28px}} a{{color:var(--link)}}
header a{{color:#d3e2f5}} section{{padding:18px 0;border-bottom:1px solid var(--rule)}} h2{{margin:0;font-size:19px}}
section>p{{margin:.2em 0 .7em;color:var(--muted)}} .pair{{display:grid;grid-template-columns:1fr 1fr;gap:16px}}
figure{{margin:0}} img{{width:100%;max-height:420px;object-fit:cover;object-position:top;border:1px solid var(--rule);border-radius:4px}}
figcaption{{font-size:13px;color:var(--muted)}} code{{font:12px "IBM Plex Mono",ui-monospace,monospace}}
@media (max-width:700px){{.pair{{grid-template-columns:1fr}}}}
</style></head><body><header><div class="wrap"><h1>Site review fixes - before and after</h1>
<p>Branch site-review-fixes, preview <a href="http://127.0.0.1:4575/">http://127.0.0.1:4575/</a>. Not published. Details per finding: <a href="fixes.md">fixes.md</a>.</p></div></header>
<main class="wrap">{items}</main></body></html>"""
(out / "fixes.html").write_text(html)
print("wrote", out / "fixes.html", len(rows), "pairs")
