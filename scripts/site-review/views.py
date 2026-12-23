"""Live viewport checks. Run with uv run --no-project --with playwright --with axe-playwright-python python scripts/site-review/views.py"""
import asyncio
import json
import os
from pathlib import Path
import shutil
import sys
import axe_playwright_python
from playwright.async_api import async_playwright

# SITE_ROOT and SITE_REVIEW_OUT select another site (for example the local preview) and output folder
out = Path(os.environ.get("SITE_REVIEW_OUT", "report/site-review-2026-12-23"))
root = os.environ.get("SITE_ROOT", "https://www.piotrpolak.com").rstrip("/")
axe = Path(axe_playwright_python.__file__).parent / "axe.min.js"
inspect = Path(__file__).with_name("inspect.js").read_text()
sizes = {1440: 960, 1024: 768, 390: 844}
routes = dict(home="/", articles="/post/", article="/post/what_tools_do_the_ai_hackers_actually_run/",
              profiles="/post/attacker_profiles_for_the_ai_security_series/", overview="/post/cra_overview/",
              short="/post/en-40000-1-3-approved/", guide="/cra/", tracker="/cra/standards/",
              ai="/categories/ai-security/", about="/about/", contact="/contact/", topics="/categories/",
              category="/categories/cra/", missing="/post/what_drives_an_ai_agent_framework/")
labels = {route: key for key, route in routes.items()}


async def context(browser, width, theme, reduce=False):
    ctx = await browser.new_context(viewport={"width": width, "height": sizes[width]},
        device_scale_factor=1, has_touch=width == 390, is_mobile=width == 390 and browser.browser_type.name == "chromium",
        color_scheme=theme, reduced_motion="reduce" if reduce else "no-preference",
        extra_http_headers={"DNT":"1"}, service_workers="block",
        # The site's CSP forbids inline scripts, which also blocks injecting axe; csp-check.py checks the policy itself
        bypass_csp=True)
    async def block(route):
        if route.request.url.startswith(root + "/") and route.request.method == "GET" and "umami" not in route.request.url:
            await route.continue_()
        else:
            await route.abort()
    await ctx.route("**/*", block)
    await ctx.add_init_script("""window.shifts=[];
        if(PerformanceObserver.supportedEntryTypes.includes('layout-shift'))
        new PerformanceObserver(ls=>{for(const r of ls.getEntries()) if(!r.hadRecentInput)
          shifts.push({time:r.startTime,value:r.value,nodes:r.sources.map(s=>s.node?.tagName+'.'+s.node?.className)})})
          .observe({type:'layout-shift',buffered:true})""")
    return ctx


async def navigate(page, path):
    response = await page.goto(root + path, wait_until="load", timeout=25000)
    await page.evaluate("document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))))")
    await page.wait_for_timeout(225)
    return response.status


async def matrix(browser, limit, path, width, theme):
    async with limit:
        engine = browser.browser_type.name
        name = labels.get(path, path.strip("/").split("/")[-1])
        key = f"{engine}-{name}-{width}-{theme}"
        ctx = await context(browser,width,theme)
        page = await ctx.new_page()
        messages = []
        blocked = []
        page.on("pageerror", lambda e:messages.append(str(e)))
        page.on("console",lambda e:messages.append([e.type,e.text[:200],e.location.get("url","")]) if e.type in ("error","warning") else None)
        page.on("requestfailed",lambda req:blocked.append(req.url))
        try:
            status = await navigate(page,path)
            values = await page.evaluate(inspect)
            values.update(engine=engine,version=browser.version,path=path,status=status,width=width,
                          theme=theme,console=messages[:],failed=blocked[:])
            if path in labels:
                await page.screenshot(path=out/(key+".png"))
            if engine == "chromium" and width in [390,1440] and path in labels:
                await page.add_script_tag(path=str(axe))
                values["axe"] = await page.evaluate("""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
                    return {version:r.testEngine.version,issues:r.violations.map(v=>[v.id,v.nodes.length,v.nodes.slice(0,4).map(n=>[n.target,n.failureSummary])]),
                    incomplete:r.incomplete.map(v=>v.id)}}""")
            print(key,status,"overflow",values['overflow'],"issues",[a[0] for a in values.get('axe',{}).get('issues',[])],flush=True)
            return key,values
        finally:
            await ctx.close()


async def run():
    async with async_playwright() as pw:
        for engine in sys.argv[1:] or ["chromium","firefox"]:
            if engine == "chromium":
                browser = await pw.chromium.launch(executable_path=shutil.which("chromium"))
                pages = [u.removeprefix(root) for u in json.loads((out/"pages.json").read_text())]
            else:
                browser = await pw.firefox.launch()
                pages = [routes[k] for k in ("home","article","tracker","contact")]
            results = {}
            sem = asyncio.Semaphore(3)
            checks = [matrix(browser,sem,path,width,theme) for width in sizes for theme in ("light","dark") for path in pages]
            for task in asyncio.as_completed(checks):
                try:
                    k,v=await task
                    results[k]=v
                except Exception as exc:
                    print("Error",exc,flush=True)
            (out / f"{engine}.json").write_text(json.dumps(results,sort_keys=True,indent=1))
            print(engine,len(results),"of",len(checks))
            await browser.close()


if __name__ == "__main__":
    asyncio.run(run())
