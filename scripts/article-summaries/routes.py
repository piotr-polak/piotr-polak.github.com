"""From stonefish: python3 -I scripts/article-summaries/routes.py <preview-base> <build-dir> [<before-build-dir>]
Requests every file route of the production build (and of the before build, minus fingerprinted assets) on the
preview, and checks every internal href/src in the build's HTML resolves to a file in the build."""

import re
import sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from urllib.request import urlopen

base = sys.argv[1].rstrip("/")
assert urlsplit(base).hostname == "127.0.0.1"
build = Path(sys.argv[2])


def routes(root):
    return {"/" + p.relative_to(root).as_posix().removesuffix("index.html") for p in root.rglob("*") if p.is_file()}


expected = routes(build)
if len(sys.argv) > 3:
    expected |= {r for r in routes(Path(sys.argv[3])) if not re.search(r"\.[0-9a-f]{64}\.", r)}
fail = []
for r in sorted(expected):
    try:
        with urlopen(base + r, timeout=10) as resp:
            if resp.status != 200:
                fail.append((r, resp.status))
    except Exception as exc:  # noqa: BLE001
        fail.append((r, str(exc)))
print(len(expected), "routes requested,", len(fail), "failures", fail[:10])
broken = set()
for page in build.rglob("*.html"):
    for ref in re.findall(r'(?:href|src)=["\']?([^"\'\s>]+)', page.read_text()):
        u = urlsplit(ref)
        if u.scheme in ("mailto", "data", "tel") or (u.netloc and u.netloc not in ("www.piotrpolak.com",)) or not u.path:
            continue
        path = unquote(u.path)
        target = build / path.lstrip("/") if path.startswith("/") else page.parent / path
        if not (target.is_file() or (target / "index.html").is_file()):
            broken.add(path)
print(len(list(build.rglob("*.html"))), "pages crawled,", len(broken), "broken internal targets", sorted(broken)[:10])
