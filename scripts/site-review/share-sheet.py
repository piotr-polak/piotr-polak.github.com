"""Contact sheet of every page's og:image, to spot title overflow.
Run from the Hugo root: python3 scripts/site-review/share-sheet.py [site-root] [output-name]
Default site root is the live site; for the local preview pass http://127.0.0.1:4575 and a new output name."""
import sys
import xml.etree.ElementTree as ET
from io import BytesIO
from pathlib import Path

import requests
from bs4 import BeautifulSoup
from PIL import Image, ImageDraw

out = Path("report/site-review-2026-12-23")
site = (sys.argv[1] if len(sys.argv) > 1 else "https://www.piotrpolak.com").rstrip("/")
name = sys.argv[2] if len(sys.argv) > 2 else "share-cards-sheet.png"
session = requests.Session()
session.trust_env = False
sitemap = ET.fromstring(session.get(site + "/sitemap.xml", timeout=20).content)
pages = [loc.text for loc in sitemap.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
cards = []
for page in sorted(pages):
    soup = BeautifulSoup(session.get(page, timeout=20).content, "html.parser")
    meta = soup.select_one('meta[property="og:image"]')
    if meta:
        cards.append((page, meta["content"]))
w, h, cols = 400, 210, 3
sheet = Image.new("RGB", (w * cols, (h + 18) * ((len(cards) + cols - 1) // cols)), "white")
draw = ImageDraw.Draw(sheet)
for i, (page, img) in enumerate(cards):
    im = Image.open(BytesIO(session.get(img, timeout=20).content)).convert("RGB")
    assert im.size == (1200, 630), (page, im.size)
    im.thumbnail((w, h))
    x, y = (i % cols) * w, (i // cols) * (h + 18)
    sheet.paste(im, (x, y + 18))
    draw.text((x + 4, y + 3), page.replace(site, "")[:60], fill="black")
sheet.save(out / name)
print(len(cards), "cards, all 1200x630 ->", out / name)
