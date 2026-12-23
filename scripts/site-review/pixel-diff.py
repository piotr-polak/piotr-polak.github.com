"""Full-page screenshots of the local preview for a CSS refactor check, and a pixel comparison of two runs.
Run from the Hugo root:
  uv run --no-project --with playwright --with pillow python scripts/site-review/pixel-diff.py capture <tag>
  uv run --no-project --with playwright --with pillow python scripts/site-review/pixel-diff.py compare <tag-a> <tag-b>
Images go to /tmp/site-review-pixels/<tag>/ (not kept)."""
import asyncio
import shutil
import sys
from pathlib import Path
from PIL import Image, ImageChops
from playwright.async_api import async_playwright

root = "http://127.0.0.1:4575"
paths = ["/", "/post/", "/post/what_tools_do_the_ai_hackers_actually_run/", "/post/cra_overview/", "/cra/", "/cra/standards/",
         "/categories/ai-security/", "/categories/", "/about/", "/contact/", "/post/cra_webinar/", "/post/what_drives_an_ai_agent_framework/"]
base = Path("/tmp/site-review-pixels")


def name(path, width, theme):
    return f"{path.strip('/').replace('/', '_') or 'home'}-{width}-{theme}.png"


async def capture(tag):
    out = base / tag
    out.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (1440, 390):
            for theme in ("light", "dark"):
                ctx = await browser.new_context(viewport={"width": width, "height": 900}, color_scheme=theme,
                                                is_mobile=width < 500, has_touch=width < 500, reduced_motion="reduce")
                await ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(root) else r.abort())
                page = await ctx.new_page()
                for path in paths:
                    await page.goto(root + path, wait_until="load")
                    await page.evaluate("document.fonts.ready")
                    await page.wait_for_timeout(150)
                    await page.screenshot(path=out / name(path, width, theme), full_page=True)
                await ctx.close()
        await browser.close()


def compare(a, b):
    changed = 0
    for file in sorted((base / a).glob("*.png")):
        x, y = Image.open(file).convert("RGB"), Image.open(base / b / file.name).convert("RGB")
        if x.size != y.size:
            print("SIZE", file.name, x.size, y.size)
            changed += 1
            continue
        box = ImageChops.difference(x, y).getbbox()
        if box:
            print("DIFF", file.name, box)
            changed += 1
    print(changed, "pages differ")


if sys.argv[1] == "capture":
    asyncio.run(capture(sys.argv[2]))
else:
    compare(sys.argv[2], sys.argv[3])
