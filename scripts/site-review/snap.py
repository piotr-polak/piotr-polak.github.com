"""Quick screenshots of the local preview. Run from the Hugo root:
uv run --no-project --with playwright python scripts/site-review/snap.py <name> <path> <width> <theme> [scrollY|#selector] [...more name path width theme scroll groups]
Writes report/site-review-2026-12-23/after-<name>-<width>-<theme>.png. Analytics and third-party requests are blocked."""
import asyncio
import shutil
import sys
from pathlib import Path
from playwright.async_api import async_playwright

root = "http://127.0.0.1:4575"
out = Path("report/site-review-2026-12-23")
heights = {1440: 960, 1024: 768, 390: 844, 360: 740, 320: 740}


async def main(args):
    jobs = []
    while args:
        name, path, width, theme, *rest = args
        scroll = rest[0] if rest and not rest[0].isidentifier() and rest[0] not in ("light", "dark") and (rest[0].lstrip("-").isdigit() or rest[0].startswith(("#", "."))) else None
        args = rest[1:] if scroll is not None else rest
        jobs.append((name, path, int(width), theme, scroll))
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=shutil.which("chromium"))
        for name, path, width, theme, scroll in jobs:
            ctx = await browser.new_context(viewport={"width": width, "height": heights.get(width, 800)}, color_scheme=theme,
                                            has_touch=width < 500, is_mobile=width < 500)
            await ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(root) else r.abort())
            page = await ctx.new_page()
            await page.goto(root + path, wait_until="load")
            await page.evaluate("document.fonts.ready")
            if scroll and scroll.startswith(("#", ".")):
                await page.locator(scroll).first.evaluate("n=>scrollBy(0,n.getBoundingClientRect().top-80)")
            elif scroll:
                await page.evaluate(f"scrollTo(0,{scroll})")
            await page.wait_for_timeout(350)
            file = out / f"after-{name}-{width}-{theme}.png"
            await page.screenshot(path=file)
            print(file)
            await ctx.close()
        await browser.close()

asyncio.run(main(sys.argv[1:]))
