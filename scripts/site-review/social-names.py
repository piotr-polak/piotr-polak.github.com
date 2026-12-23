"""Accessible names of the header social links at 320 px (icon-only layout). Run from the Hugo root with uv as in views.py."""
import asyncio, shutil, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from views import context, navigate, sizes, async_playwright

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=shutil.which("chromium"))
        for w in (320, 390):
            sizes.setdefault(w, 740)
            ctx = await context(b, w, "light")
            p = await ctx.new_page()
            await navigate(p, "/")
            print(w, await p.locator("#nav-social").aria_snapshot())
            print(w, await p.evaluate("[...document.querySelectorAll('#nav-social span')].map(s=>[getComputedStyle(s).display,getComputedStyle(s).clip,s.getBoundingClientRect().width])"))
            await ctx.close()
        await b.close()
asyncio.run(main())
