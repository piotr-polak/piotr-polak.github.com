"""Extra screenshots of live cards, article details and mobile controls, plus contrast checks."""
import asyncio
import json
import shutil
import re
from collections import Counter
from views import context, navigate, out, routes, root, sizes, async_playwright

def contrast(a,b):
    def luminance(rgb):
        srgb=[int(n)/255 for n in re.findall(r"\d+",rgb)[:3]]
        return .05 + sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for w,v in zip([.2126,.7152,.0722],srgb))
    first,second=luminance(a),luminance(b)
    return round(max(first,second)/min(first,second),3)


async def main():
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=shutil.which("chromium"))
        logs={}
        for theme in ("light","dark"):
            ctx=await context(browser,390,theme)
            p=await ctx.new_page()
            p.set_default_timeout(12000)
            evidence={}
            for name,path,sel in [
                ("launch","/post/cra_standards_tracker/","article h2"),
                ("webinar","/post/cra_webinar/","figure"),("red","/post/red_da_repealed/","article"),
                ("tracker",routes["tracker"],"#recent-changes"),("article",routes["article"],"#toolkit-table"),
                ("about",routes["about"],".callout"),("home","/",None),("ai",routes["ai"],"main h2"),
                ("terms","/categories/webinar/",None),("contact","/contact/",None)]:
                await navigate(p,path)
                if sel:
                    await p.locator(sel).first.evaluate("(el,top)=>scrollBy(0,el.getBoundingClientRect().top-top)",410 if name=="launch" else 85)
                    await p.wait_for_timeout(225)
                await p.screenshot(path=out / f"detail-{name}-390-{theme}.png")
                if name=="tracker":
                    await p.evaluate("scrollTo(0,0)")
                    await p.wait_for_timeout(150)
                    pane=p.locator(".toc-panel")
                    b=await pane.bounding_box()
                    s=await p.locator(".toc-panel summary").bounding_box()
                    await p.touchscreen.tap(b["x"]+b["width"]/2,b["y"]+5)
                    miss=await pane.locator("details").evaluate("n=>n.open")
                    await p.touchscreen.tap(s["x"]+s["width"]/2,s["y"]+s["height"]/2)
                    hit=await pane.locator("details").evaluate("n=>n.open")
                    evidence["disclosure"]=[b,s,miss,hit]
                    await p.locator("#stage-key").tap()
                    await p.wait_for_timeout(120)
                    evidence["ax"]= (await p.locator("table").first.aria_snapshot())[:500]
                data=await p.evaluate("""()=>{
                    const checks={};
                    for(const n of document.querySelectorAll('body *')) {
                        if(![...n.childNodes].some(t=>t.nodeType===3 && t.textContent.trim()) || !n.checkVisibility() || n.closest('[inert],.sr-only') || !n.getClientRects().length)continue;
                        let parent=n, bg='transparent';
                        while(parent){bg=getComputedStyle(parent).backgroundColor; if(bg!='rgba(0, 0, 0, 0)')break;parent=parent.parentElement;}
                        const c=getComputedStyle(n),key=c.color+'|'+bg;
                        checks[key] ||= [n.tagName,n.className,n.innerText.slice(0,32)];
                    }
                    return {checks,figures:[...document.querySelectorAll("figure")].map(f=>[f.innerText,f.querySelector("img")?.getBoundingClientRect().toJSON(),!!f.querySelector("a")]),
                     nav:[...document.querySelectorAll('link[rel=alternate]')].map(a=>a.href),
                     stamp:document.querySelector('meta[property="article:modified_time"]')?.content,
                     slider:getComputedStyle(document.querySelector('header [data-theme-slider]'),'::before').transitionDuration};
                }""")
                data["ratios"]={k:[contrast(*k.split("|")),v] for k,v in data.pop("checks").items()}
                evidence[name]=data
            logs[theme]=evidence
            await ctx.close()
        (out/"details.json").write_text(json.dumps(logs,indent=1))
        pages=json.loads((out/"pages.json").read_text())
        ctx=await context(browser,1440,"light")
        p=await ctx.new_page()
        for name,path in [("home","/"),("long","/post/iec-62443-cra-amendments/"),("tracker",routes["tracker"]),("webinar","/post/cra_webinar/"),("ai",routes["ai"]),("terms","/categories/")]:
            await p.set_viewport_size(dict(width=800,height=800) if name=="webinar" else dict(width=1200,height=630))
            await p.goto(pages[root+path]["meta"]["og:image"])
            await p.locator("img").evaluate("n=>n.decode()")
            await p.screenshot(path=out / f"share-{name}.png")
        await p.set_viewport_size(dict(width=1024,height=768))
        for name,path in [("tracker",routes["tracker"]),("article",routes["article"]),("ai",routes["ai"]),("terms","/categories/"),("about","/about/")]:
            await navigate(p,path)
            if name=="ai":await p.evaluate("scrollTo(0,document.documentElement.scrollHeight)")
            await p.wait_for_timeout(200)
            await p.screenshot(path=out / f"detail-{name}-1024-light.png")
        await ctx.close()
        await browser.close()

if __name__=="__main__":
    asyncio.run(main())
