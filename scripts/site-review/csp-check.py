"""Content Security Policy check: load every sitemap page (plus the 404 draft URL) with the policy enforced, in
Chromium and Firefox at 1440 and 390 px, scroll to the end and use the theme control, and report console errors,
page errors and securitypolicyviolation events. Third-party requests (analytics) are blocked.
Run from the Hugo root: SITE_ROOT=http://127.0.0.1:4575 uv run --no-project --with playwright python scripts/site-review/csp-check.py"""
import asyncio
import json
import os
import shutil
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from playwright.async_api import async_playwright

root = os.environ.get("SITE_ROOT", "https://www.piotrpolak.com").rstrip("/")
out = Path(os.environ.get("SITE_REVIEW_OUT", "report/site-review-2026-12-23"))
sitemap = ET.fromstring(urllib.request.urlopen(root + "/sitemap.xml").read())
paths = [loc.text.removeprefix(root) for loc in sitemap.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
paths += ["/post/what_drives_an_ai_agent_framework/", "/categories/webinar/"]
LISTEN = "window.__csp=[];document.addEventListener('securitypolicyviolation',e=>__csp.push([e.violatedDirective,e.blockedURI]))"


async def main():
    results = {}
    async with async_playwright() as pw:
        for engine in ("chromium", "firefox"):
            browser = await (pw.chromium.launch(executable_path=shutil.which("chromium")) if engine == "chromium" else pw.firefox.launch())
            for width in (1440, 390):
                ctx = await browser.new_context(viewport={"width": width, "height": 900}, has_touch=width < 500,
                                                is_mobile=width < 500 and engine == "chromium")
                await ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(root) else r.abort())
                await ctx.add_init_script(LISTEN)
                page = await ctx.new_page()
                for path in paths:
                    messages = []
                    page.on("console", lambda m, box=messages: box.append([m.type, m.text[:200]]) if m.type == "error" else None)
                    page.on("pageerror", lambda e, box=messages: box.append(["pageerror", str(e)[:200]]))
                    response = await page.goto(root + path, wait_until="load")
                    await page.evaluate("scrollTo(0, document.documentElement.scrollHeight)")
                    await page.wait_for_timeout(250)
                    control = page.locator("[data-theme-group]:visible [data-theme-choice=dark]").first
                    await control.click()
                    await control.page.locator("[data-theme-group]:visible [data-theme-choice=auto]").first.click()
                    violations = await page.evaluate("window.__csp")
                    errors = [m for m in messages if "404" not in m[1] or "what_drives" not in path]
                    results[f"{engine}-{width}-{path}"] = {"status": response.status, "violations": violations, "errors": errors}
                await ctx.close()
            await browser.close()
    (out / "csp-check.json").write_text(json.dumps(results, indent=1))
    bad = {k: v for k, v in results.items() if v["violations"] or v["errors"]}
    print(len(results), "page loads;", len(bad), "with violations or errors")
    for k, v in bad.items():
        print(k, v)

asyncio.run(main())
