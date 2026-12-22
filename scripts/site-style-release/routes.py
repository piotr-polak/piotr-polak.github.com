"""From stonefish: python3 -I scripts/site-style-release/routes.py <preview-base>
Checks that every route of the pre-change build (report/site-style-release/before) and every page, feed, sitemap
and robots route of the post-topics build (report/post-topics/production) returns 200 on the preview, then crawls
every internal link, image, stylesheet, script and fragment in the release production build."""

import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen

base = sys.argv[1].rstrip("/")
assert urlsplit(base).hostname == "127.0.0.1"
release = Path("report/site-style-release/production")


def routes(build, kinds=None):
    out = set()
    for p in build.rglob("*"):
        if p.is_file() and (kinds is None or p.suffix in kinds):
            out.add("/" + p.relative_to(build).as_posix().removesuffix("index.html"))
    return out


before = routes(Path("report/site-style-release/before"))
older = routes(Path("report/post-topics/production"), {".html", ".xml", ".txt"})
fingerprinted = {r for r in before if r.startswith(("/css/", "/sass/", "/js/"))}
expected = (before - fingerprinted) | older | routes(release)
failures = []
for route in sorted(expected):
    try:
        with urlopen(base + route, timeout=10) as response:
            if response.status != 200:
                failures.append((route, response.status))
    except Exception as exc:  # noqa: BLE001 - record every failing route
        failures.append((route, str(exc)))
print(len(expected), "routes requested,", len(failures), "failures", failures[:10])


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs, self.ids = [], set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        for key in ("href", "src"):
            if attrs.get(key) and tag in ("a", "img", "link", "script", "source"):
                self.refs.append(attrs[key])


pages = {}
for path in release.rglob("*.html"):
    route = "/" + path.relative_to(release).as_posix().removesuffix("index.html")
    parser = Links()
    parser.feed(path.read_text())
    pages[route] = parser
broken, checked = [], set()
for route, parser in pages.items():
    for ref in parser.refs:
        url = urlsplit(urljoin("https://www.piotrpolak.com" + route, ref))
        if url.netloc not in ("www.piotrpolak.com", "") or url.scheme not in ("https", "http", ""):
            continue
        target = url.path or route
        checked.add(target)
        file = release / target.lstrip("/")
        if file.is_dir() or target.endswith("/"):
            file = file / "index.html"
        if not file.exists():
            broken.append((route, ref))
        elif url.fragment and target in pages and url.fragment not in pages[target].ids:
            broken.append((route, ref, "missing fragment"))
print(len(pages), "pages crawled,", len(checked), "distinct internal targets,", len(broken), "broken", broken[:10])
sys.exit(1 if failures or broken else 0)
