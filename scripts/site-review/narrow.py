"""Narrow-phone and header checks on the live site (Chromium, analytics blocked).
Run from the Hugo root:
uv run --no-project --with playwright --with axe-playwright-python python scripts/site-review/narrow.py
"""
import asyncio
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from views import context, navigate, out, routes, sizes, async_playwright  # noqa: E402

PROBE = """() => {
  const q = s => document.querySelector(s), r = n => n && n.getBoundingClientRect().toJSON();
  const bg = s => q(s) && getComputedStyle(q(s)).backgroundColor;
  const links = [...document.querySelectorAll('.site-masthead .masthead-nav a')];
  return {
    overflow: document.documentElement.scrollWidth - innerWidth,
    nav: r(q('.site-masthead .masthead-nav')),
    navScroll: q('.site-masthead .masthead-nav ul') && [q('.site-masthead .masthead-nav ul').scrollWidth, q('.site-masthead .masthead-nav ul').clientWidth],
    links: links.map(a => [a.innerText, Math.round(a.getBoundingClientRect().right), Math.round(a.getBoundingClientRect().height)]),
    utility: r(q('.masthead-utility')), theme: r(q('.masthead-theme')),
    band: bg('.masthead-top') || bg('.site-masthead'), navBg: bg('.masthead-nav'), body: getComputedStyle(document.body).backgroundColor,
    summary: q('.toc-panel summary') && [q('.toc-panel summary').getAttribute('aria-expanded'), q('.toc-panel summary').innerText],
  };
}"""


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=shutil.which("chromium"))
        result = {}
        for width in (320, 360, 390):
            sizes.setdefault(width, 740)
            for theme in ("light", "dark"):
                ctx = await context(browser, width, theme)
                page = await ctx.new_page()
                for name in ("home", "article", "tracker"):
                    await navigate(page, routes[name])
                    key = f"{name}-{width}-{theme}"
                    result[key] = await page.evaluate(PROBE)
                    if name == "home" and width != 390:
                        await page.screenshot(path=out / f"narrow-{key}.png")
                    if name == "article" and width == 390 and theme == "light":
                        await page.evaluate("scrollTo(0, 2400)")
                        await page.wait_for_timeout(400)
                        await page.screenshot(path=out / f"scrolled-{key}.png")
                await ctx.close()
        (out / "narrow.json").write_text(json.dumps(result, indent=1))
        for k, v in result.items():
            print(k, "overflow", v["overflow"], "navScroll", v["navScroll"], "last", v["links"][-1:], "band", v["band"], "body", v["body"])
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
