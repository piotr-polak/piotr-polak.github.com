"""Run from the Hugo root. Read only public HTTP resources, never run page scripts."""
import concurrent.futures as cf
from collections import defaultdict, Counter
import json
import os
from pathlib import Path
import re
from io import BytesIO
import threading
import time
from urllib.parse import urljoin, urlsplit, urldefrag, unquote
import xml.etree.ElementTree as ET

import requests
from bs4 import BeautifulSoup
from PIL import Image

# SITE_ROOT and SITE_REVIEW_OUT select another site (for example the local preview) and output folder;
# SKIP_EXTERNAL=1 skips the external link checks.
out = Path(os.environ.get("SITE_REVIEW_OUT", "report/site-review-2026-12-23"))
out.mkdir(parents=True, exist_ok=True)
site = os.environ.get("SITE_ROOT", "https://www.piotrpolak.com").rstrip("/")
draft = "/post/what_drives_an_ai_agent_framework/"
ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36"
local = threading.local()


def get(url, stream=False):
    if not hasattr(local, "client"):
        local.client = requests.Session()
        local.client.trust_env = False
        local.client.headers.update({"User-Agent": ua, "DNT": "1"})
    local.client.cookies.clear()
    for _ in range(7):
        parts = urlsplit(url)
        assert parts.scheme in ("http", "https") and not parts.username and "umami" not in parts.netloc
        res = local.client.get(url, allow_redirects=False, timeout=(6, 12), stream=stream)
        if not res.is_redirect:
            return res
        url = urljoin(url, res.headers["location"])
        res.close()
    raise ValueError("redirect loop")


def save(name, value):
    (out / (name + ".json")).write_text(json.dumps(value, indent=1, sort_keys=True))


def scan(url):
    r = get(url)
    s = BeautifulSoup(r.content, "html.parser", from_encoding="utf-8")
    main = s.find("main") or s
    meta = {e.get("property", e.get("name")): e.get("content") for e in s.select("meta[property],meta[name]")}
    refs = {urljoin(url, a["href"]) for a in s.select("a[href]") if not a["href"].startswith("mailto:")}
    assets = {urljoin(url, a["src"]) for a in s.select("img[src],script[src]") if "umami" not in a["src"]}
    assets.update(urljoin(url, a["href"]) for a in s.select("link[href]") if "canonical" not in a["rel"])
    assets.update(meta[n] for n in ("og:image", "twitter:image") if meta.get(n))
    txt = lambda el: " ".join(el.stripped_strings)
    return dict(status=r.status_code, title=txt(s.title), meta=meta,
                canonical=[a["href"] for a in s.select("link[rel=canonical]")],
                anchors=sorted(a["id"] for a in s.select("[id]")), links=sorted(refs), assets=sorted(assets),
                images=[(im.get("src"), im.get("alt"), im.get("width"), im.get("height")) for im in main.select("img")],
                tables=[e.get("class", []) for e in main.select("table")],
                codes=len(main.select("pre,code")), headings=[(e.name, txt(e)) for e in s.select("h1,h2,h3,h4,h5,h6")],
                dates=[t.get("datetime") for t in s.select("time")][:3],
                smart=[str(t).strip()[:230] for t in s.body.find_all(string=re.compile("[\u2014\u2018\u2019\u201c\u201d]"))],
                offers=[txt(p)[:300] for p in main.select("p,li") if re.search(r"\b(I help|contact me|contact us|reach out|work with me|advice|advisory services|consultancy|consulting|consultant|email me|invite me|your team|get in touch)\b", txt(p), re.I)])


def asset(url):
    r = get(url)
    result = dict(status=r.status_code, type=r.headers.get("content-type"), bytes=len(r.content))
    if url.endswith(".xml") and r.ok:
        root = ET.fromstring(r.content)
        items = root.findall("channel/item")
        result.update(title=root.findtext("channel/title"), date=root.findtext("channel/lastBuildDate"),
                      selfLink=[e.attrib["href"] for e in root.findall("channel/{*}link") if e.get("rel") == "self"],
                      items=[i.findtext("link") for i in items], draft=draft in r.text,
                      relative=sorted(set(x for i in items for x in re.findall(r'(?:src|href)="(/[^"]*)"', i.findtext("description", "")))))
    if url.endswith((".png", ".jpg", ".ico")) and r.ok:
        with Image.open(BytesIO(r.content)) as im:
            result["pixels"] = im.size
            im.load()
    return url, result


def external(group):
    results = {}
    for url in group:
        time.sleep(0.35)
        try:
            with get(url, True) as r:
                body = next(r.iter_content(20000), b"")
                t = re.search(rb"<title[^>]*>(.*?)</title>", body, flags=re.I | re.S)
                results[url] = {"status": r.status_code, "title": " ".join(t[1].decode(errors="replace").split())[:110] if t else ""}
        except Exception as e:
            results[url] = {"status": type(e).__name__}
    return results


if __name__ == "__main__":
    sm = get(site + "/sitemap.xml")
    sitemap = {x.findtext("{*}loc"): x.findtext("{*}lastmod") for x in ET.fromstring(sm.content)}
    print("Sitemap", sm.status_code, len(sitemap), "draft", draft in sm.text, flush=True)
    save("sitemap", sitemap)
    paths = [*sitemap, site + draft]
    with cf.ThreadPoolExecutor(5) as pool:
        pages = dict(zip(paths, pool.map(scan, paths)))
        save("pages", pages)
        targets = defaultdict(set)
        external_hosts = defaultdict(list)
        broken = []
        resources = {site + p for p in ("/robots.txt", "/favicon.ico", "/site.webmanifest", "/index.xml", "/post/index.xml")}
        manifest = get(site + "/site.webmanifest").json()
        resources.update(urljoin(site, i["src"]) for i in manifest["icons"])
        for src, page in pages.items():
            resources.update(page["assets"])
            for href in page["links"]:
                url, frag = urldefrag(href)
                targets[url].add(src)
                if url in pages:
                    if frag and unquote(frag) not in pages[url]["anchors"]:
                        broken.append((src, href))
                elif url.startswith(site + "/"):
                    resources.add(url)
        for url in targets:
            if not url.startswith(site + "/"):
                external_hosts[urlsplit(url).netloc].append(url)
        print("Targets", len(targets), "resources", len(resources), "missing IDs", broken, flush=True)
        save("links", {u: sorted(v) for u, v in targets.items()})
        save("missing-anchors", broken)
        assets = dict(pool.map(asset, sorted(resources)))
        save("assets", assets)
        print("assets", Counter(a["status"] for a in assets.values()), flush=True)
    external_results = {}
    if os.environ.get("SKIP_EXTERNAL"):
        external_hosts = {}
    with cf.ThreadPoolExecutor(7) as pool:
        tasks = [pool.submit(external, group) for group in sorted(external_hosts.values(), key=len, reverse=True)]
        for fut in cf.as_completed(tasks):
            external_results.update(fut.result())
            save("external", external_results)
    print("External checks", Counter(v["status"] for v in external_results.values()))
