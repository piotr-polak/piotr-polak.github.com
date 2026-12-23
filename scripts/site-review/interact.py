"""Keyboard, scroll, table, theme and disclosure checks on the live site."""
from views import context, navigate, out, routes, root, sizes, async_playwright
import json
import asyncio
import shutil

async def run_case(browser, width, theme):
    engine=browser.browser_type.name
    ctx=await context(browser,width,theme,True)
    p=await ctx.new_page()
    p.set_default_timeout(6000)
    key=f"{engine}-{width}-{theme}"
    logs={}
    async def shot(label, always=False):
        if engine=="chromium" or always:
            await p.screenshot(path=out / f"{label}-{key}.png")
    async def go(selector,offset=90):
        el=p.locator(selector).first
        await el.evaluate("(n,top)=>scrollBy(0,n.getBoundingClientRect().top-top)", offset)
        await p.wait_for_timeout(175)
    async def click(selector):
        el=p.locator(selector).first
        if width==390: await el.tap()
        else: await el.click()
        await p.wait_for_timeout(220)
    async def spy():
        return await p.evaluate("""()=>{const q=s=>document.querySelector(s),bar=q('.floating-header'),nav=q('.site-masthead .masthead-nav'),a=q('.toc-current');
            const r=n=>n && [n.getBoundingClientRect().x,n.getBoundingClientRect().y,n.getBoundingClientRect().width,n.getBoundingClientRect().height];
            return {url:location.hash,top:r(q('[id="'+location.hash.slice(1)+'"]')),bar:r(bar),floating:r(q('.floating-header .masthead-nav')),
            nav:r(nav),copy:[...bar.querySelectorAll('a')].map(a=>a.innerText).join()==[...nav.querySelectorAll('a')].map(a=>a.innerText).join(),
            inert:bar.inert,location:[...document.querySelectorAll('#TableOfContents a[aria-current]')].map(a=>[a.hash,a.getAttribute("aria-current")]),
            parent:q('.toc-parent')?.hash,marker:a&&getComputedStyle(a,'::before').backgroundColor,open:q('.toc-panel details')?.open,scroll:scrollY}}""")
    try:
        await navigate(p,routes["article"])
        logs["before"]=await spy()
        await p.keyboard.press("Tab")
        logs["tab"]=await p.evaluate("()=>[document.activeElement.className,getComputedStyle(document.activeElement).outline]")
        await shot("skip")
        await p.keyboard.press("Enter")
        await p.wait_for_timeout(180)
        logs["skip"]=await p.evaluate("()=>[document.activeElement.id,document.activeElement.getBoundingClientRect().top]")
        await p.keyboard.press("Tab")
        await p.wait_for_timeout(120)
        logs["next"]=await p.evaluate("()=>[document.activeElement.innerText,document.activeElement.getBoundingClientRect().top]")
        await shot("focus")
        if width==390:
            await click(".toc-panel summary")
            await shot("contents-open", True)
        await click('#TableOfContents a[href="#orchestrator-platforms"]')
        logs["nested"]=await spy()
        await shot("current",True)
        await p.mouse.move(160,400)
        await p.mouse.wheel(0,1250)
        await p.wait_for_timeout(400)
        logs["scrolled"]=await spy()
        await go("article figure",150)
        await shot("chart")
        await go("article table:nth-of-type(2)")
        await shot("table")
        await go("article code",220)
        await shot("code")
        await go(".follow-x",130)
        await shot("follow")
        await go("#ref-7",220)
        if width==1024: await shot("removed")
        await navigate(p,routes["tracker"])
        if width==390: await click(".toc-panel summary")
        await click('#TableOfContents a[href="#horizontal"]')
        logs["tracker"]=await spy()
        await shot("standards",True)
        await go(".standards-table tbody tr:nth-child(3)",115)
        await shot("vote")
        if width==390: await click(".toc-panel summary")
        await click(".toc-return a")
        logs["return"]=await spy()
        await shot("return")
        if width==390:
            if await p.locator(".toc-panel details[open]").count(): await click(".toc-panel summary")
        await click("#stage-key")
        await shot("stage")
        await navigate(p, routes["home"])
        await go(".latest-head",90)
        await shot("summaries", True)
        logs["summaries"]=await p.locator(".article-entry-desc").evaluate_all("els=>els.map(e=>[e.clientHeight,e.scrollHeight,getComputedStyle(e).webkitLineClamp])")
        await p.evaluate("scrollTo(0,0)")
        await p.wait_for_timeout(180)
        state="""()=>[document.activeElement.dataset.themeChoice,...[...document.querySelectorAll('[data-theme-group]')].map(e=>[...e.querySelectorAll('[aria-pressed=true]')].map(b=>b.dataset.themeChoice).join()),getComputedStyle(document.body).backgroundColor]"""
        if await p.locator("header [data-theme-slider]:visible").count():
            # From 768px: the slider in the navigation row, driven by the keyboard
            switch=p.locator("header [data-theme-slider]:visible [aria-pressed=true]")
            await switch.focus()
            logs["motion"]=await p.locator("header [data-theme-slider]:visible").evaluate("el=>getComputedStyle(el,'::before').transitionDuration")
            for keypress in ["ArrowRight","End","ArrowLeft","Home"]:
                await p.keyboard.press(keypress)
                logs[keypress]=await p.evaluate(state)
                if keypress=="Home": await shot("slider")
            await p.keyboard.press("End")
            auto='header [data-theme-choice=auto]:visible'
        else:
            # Phones: the footer group is the only theme control
            logs["control"]="footer"
            await click("#theme-switch [data-theme-choice=dark]")
            logs["End"]=await p.evaluate(state)
            await shot("slider")
            auto="#theme-switch [data-theme-choice=auto]"
        await p.reload()
        logs["saved"]=await p.evaluate("document.documentElement.dataset.theme")
        await p.locator(auto).click()
        if engine=="chromium":
            for page,selector,label in [("overview","article figure","classes"),("profiles","article table","stack"),("about","h2:last-of-type","talk"),("guide","main h2:last-of-type","reading"),("missing","main h2:first-of-type","recovery")]:
                await navigate(p,routes[page])
                await go(selector,120)
                await shot(label)
        print(key,logs["nested"]["location"],logs["return"].get("open"),flush=True)
        return key,logs
    finally:
        await ctx.close()


async def run():
    async with async_playwright() as pw:
        results={}
        for engine in ("chromium","firefox"):
            browser=await (pw.chromium.launch(executable_path=shutil.which("chromium")) if engine=="chromium" else pw.firefox.launch())
            for width in sizes:
                checks=await asyncio.gather(*(run_case(browser,width,t) for t in ("light","dark")),return_exceptions=True)
                for c in checks:
                    if isinstance(c,Exception):print("Failure",c,flush=True)
                    else:results[c[0]]=c[1]
                (out/"interaction.json").write_text(json.dumps(results,indent=1))
            await browser.close()

if __name__=="__main__":
    asyncio.run(run())
