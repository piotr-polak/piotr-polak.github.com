"""Crawl a local preview and report the HTTP status of every internal link and asset.
Run from the repository root:  python3 scripts/design-fixes/check-links.py http://127.0.0.1:4422/
Fragment targets (#id) are checked against the ids on the target page."""
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

base = sys.argv[1]
host = urllib.parse.urlparse(base).netloc
seen, status, ids, fragments = set(), {}, {}, []
queue = [base]


def fetch(url):
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            return r.status, r.headers.get("Content-Type", ""), r.read()
    except urllib.error.HTTPError as e:
        return e.code, "", b""


while queue:
    url = queue.pop()
    if url in seen:
        continue
    seen.add(url)
    code, ctype, body = fetch(url)
    status[url] = code
    if code != 200 or "text/html" not in ctype:
        continue
    html = body.decode("utf-8", "replace")
    ids[url] = set(re.findall(r'\sid="([^"]+)"', html))
    for ref in re.findall(r'(?:href|src)="([^"]+)"', html):
        full = urllib.parse.urljoin(url, ref.replace("&amp;", "&"))
        parts = urllib.parse.urlparse(full)
        if parts.netloc != host or parts.scheme not in ("http", "https"):
            continue
        page = full.split("#")[0]
        if parts.fragment:
            fragments.append((url, page, parts.fragment))
        if page not in seen:
            queue.append(page)

bad = {u: c for u, c in status.items() if c != 200}
missing = [(src, page, frag) for src, page, frag in fragments if page in ids and urllib.parse.unquote(frag) not in ids[page]]
print(f"{len(status)} internal URLs checked, {len(status) - len(bad)} returned 200")
for u, c in sorted(bad.items()):
    print(f"  {c} {u}")
print(f"{len(fragments)} fragment links checked, {len(missing)} without a matching id")
for src, page, frag in missing:
    print(f"  {src} -> {page}#{frag}")
sys.exit(1 if bad or missing else 0)
