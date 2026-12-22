"""Compare saved production builds and check the loopback preview from the repository root."""

import csv
import re
import sys
import tomllib
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from subprocess import check_output
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import urlopen

root = Path("report/post-topics")
before, after = root / "before", root / "production"
base = sys.argv[1].rstrip("/")
assert urlsplit(base).hostname == "127.0.0.1"
config = tomllib.loads(Path("hugo.toml").read_text())
archives = config["params"]["archiveCategories"]
assert config["taxonomies"] == {"category": "categories"}


def published(filename):
    with (root / filename).open() as source:
        return {r["path"]: r for r in csv.DictReader(source)
                if r["section"] in config["params"]["mainSections"] and r["kind"] == "page"}


def term_url(name):
    return "/categories/" + name.lower().replace(" ", "-") + "/"


posts = published("before.csv")
assert posts == published("production.csv") and len(posts) == 14
assert not (root / "drafts.csv").read_text().splitlines()[1:]
expected, members = {}, {}
for filename, row in posts.items():
    path = urlsplit(row["permalink"]).path
    old = check_output(["git", "show", "HEAD:" + filename], text=True)
    new = Path(filename).read_text()
    assert re.sub(r"(?m)^categories = .*", "", old) == re.sub(r"(?m)^categories = .*", "", new)
    original = tomllib.loads(old.split("+++")[1])
    meta = tomllib.loads(new.split("+++")[1])
    assert not meta.get("draft") and not meta.get("tags")
    assert set(original["categories"]) <= set(meta["categories"])
    expected[path] = [(term_url(c), c) for c in meta["categories"] if c not in archives]
    assert 1 <= len(expected[path]) <= 2
    for category in meta["categories"]:
        members.setdefault(term_url(category), []).append(path)
    print(row["date"][:10], filename, original["categories"], "->", [c for _, c in expected[path]])


class Page(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.topics, self.entries, self.times, self.links = [], [], [], []
        self.heading = ""
        self.tag = ""
        self.feed(content.decode())

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tag = tag
        if tag == "li" and attrs.get("class") == "article-entry":
            self.entries.append([None, []])
        if tag == "a":
            href = urlsplit(attrs["href"]).path
            self.links.append(href)
            if attrs.get("rel") == "tag":
                self.tag = "topic"
                self.href = href
            elif self.entries and self.entries[-1][0] is None:
                self.entries[-1][0] = href
        if tag == "time" and not self.entries:
            self.times.append(attrs["datetime"])

    def handle_data(self, text):
        if self.tag == "topic":
            (self.entries[-1][1] if self.entries else self.topics).append((self.href, text))
        if self.tag == "h1":
            self.heading += text

    def handle_endtag(self, tag):
        self.tag = ""


def routes(build):
    return {"/" + p.relative_to(build).as_posix().removesuffix("index.html"): p
            for p in build.rglob("*") if p.suffix in (".html", ".xml", ".txt")}


old_routes, new_routes = routes(before), routes(after)
assert old_routes.keys() <= new_routes.keys()
assert {path for path in new_routes if path.startswith("/post/") and path != "/post/" and path.endswith("/")} == set(expected)
for path, file in new_routes.items():
    local = file.read_bytes()
    with urlopen(base + path, timeout=5) as response:
        assert response.status == 200 and response.url == base + path
        preview = response.read()
    for body in [local, preview]:
        assert b"connected_product_security_ai_agents" not in body
        if file.suffix == ".html":
            page = Page(body)
            assert page.entries == Page(local).entries, path
            if path in expected:
                assert page.topics == expected[path], path
                assert page.times == Page(old_routes[path].read_bytes()).times, path
            for article, labels in page.entries:
                assert labels == expected[article], (path, article, labels)
            listed = [article for article, _ in page.entries]
            if path == "/post/":
                assert listed == list(expected) and "/categories/" in page.links
            if path in members:
                assert page.heading.strip() and listed == members[path]
                assert path + "index.xml" in page.links
            if path == "/categories/":
                assert set(members) <= set(page.links)
                counts = re.findall(r'href="?(/categories/[^/]+/)"?>[^<]+</a> \((\d+)\)', body.decode())
                assert {url: int(count) for url, count in counts} == {k: len(v) for k, v in members.items()}, counts
        elif file.name == "index.xml":
            items = [urlsplit(item.text).path for item in ET.fromstring(body).findall("./channel/item/link")]
            parent = path.removesuffix("index.xml")
            if parent == "/categories/":
                assert set(items) == set(members)
            else:
                assert items == members.get(parent, list(expected)), (path, items)
                if path in old_routes:
                    assert local == old_routes[path].read_bytes(), path

try:
    urlopen(base + "/post/connected_product_security_ai_agents/", timeout=5)
except HTTPError as exc:
    assert exc.code == 404
else:
    raise AssertionError("Unexpected unpublished post")

for name in ("before", "production"):
    warnings = [line for line in (root / (name + ".log")).read_text().splitlines() if line.startswith(("WARN", "ERROR"))]
    assert len(warnings) == 1 and warnings[0].startswith("WARN  deprecated: module.mounts.excludeFiles")
print("Category memberships", {term: len(paths) for term, paths in sorted(members.items())})
print(len(old_routes), "existing page, feed, sitemap and robots URLs preserved.")
print(len(new_routes), "production routes returned 200 on preview, no draft found.")
print("All post dates, categories, listing links, RSS memberships and warning checks passed.")
