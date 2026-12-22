// From stonefish, run node scripts/site-style-release/capture.mjs release|d1 [page ...|--verify|--technical|--fingerprint]
// Adapted from scripts/site-style-proposals/capture.mjs: the release preview is checked like D1.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const which = process.argv[2];
const base = {d1:"http://127.0.0.1:4476", release:process.env.RELEASE_BASE || "http://127.0.0.1:4478"}[which];
assert.ok(base);
const only = process.argv.slice(3);
const out = resolve("report/site-style-release/" + which);
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(out + "/.chrome-");
const chrome = spawn("chromium", ["--headless=new", "--hide-scrollbars", "--no-first-run",
    "--user-data-dir=" + profile, "--remote-debugging-pipe", "--force-device-scale-factor=1",
    "--disable-background-networking", "--disable-component-update", "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const closed = once(chrome, "exit");
let seq = 0, buf = "", sessionId;
const pending = new Map();
chrome.stdio[4].setEncoding("utf8").on("data", chunk => {
    buf += chunk;
    let end;
    while ((end = buf.indexOf("\0")) !== -1) {
        const msg = JSON.parse(buf.slice(0, end));
        buf = buf.slice(end + 1);
        pending.get(msg.id)?.(msg);
    }
});
function send(method, params = {}) {
    return new Promise((ok, fail) => {
        const id = ++seq;
        const timeout = setTimeout(() => fail(Error("Timeout " + method)), 15000);
        pending.set(id, msg => {
            clearTimeout(timeout);
            pending.delete(id);
            if (msg.error) fail(Error(method + ": " + msg.error.message));
            else ok(msg.result);
        });
        chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });
}
async function run(fn, ...args) {
    const expression = "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")";
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || "Evaluation failed");
    return result.result.value;
}
async function loaded(path) {
    for (let i = 0; i < 300; i++) {
        await wait(50);
        if (await run(url => location.href === url && document.readyState === "complete", base + path)) {
            await run(async () => { await document.fonts.ready; await Promise.all([...document.images].map(img => {img.loading="eager"; return img.decode()})); });
            return;
        }
    }
    throw Error("Load failed " + path);
}
async function key(key, windowsVirtualKeyCode) {
    for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode, text:type==="keyDown" && key==="Enter"?"\r":undefined });
    }
}
async function shot(name, full = false) {
    const clip = full ? await run(() => ({ x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight, scale: 1 })) : undefined;
    const { data } = await send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: full });
    writeFileSync(out + "/" + name + ".png", Buffer.from(data, "base64"));
}
const pages = {home:"/", articles:"/post/", article:"/post/what_tools_do_the_ai_hackers_actually_run/",
    ai:"/categories/ai-security/", about:"/about/", guide:"/cra/", tracker:"/cra/standards/", contact:"/contact/",
    profiles:"/post/attacker_profiles_for_the_ai_security_series/"};
function inspect() {
    const $ = sel => document.querySelector(sel);
    const all = sel => [...document.querySelectorAll(sel)];
    const css = el => getComputedStyle(el);
    const metric = el => {
        if (!el) return;
        const {fontFamily,fontSize,lineHeight,fontWeight,fontVariantNumeric,color,backgroundColor,marginTop,marginBottom} = css(el);
        const {width,height,x,y} = el.getBoundingClientRect();
        return {fontFamily,fontSize,lineHeight,fontWeight,fontVariantNumeric,color,backgroundColor,marginTop,marginBottom,width,height,x,y};
    };
    const lum = rgb => rgb.match(/\d+/g).slice(0,3).map(v => v/255)
        .map(v => v <= 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4)
        .reduce((a,v,i) => a+v*[.2126,.7152,.0722][i],0);
    const contrast = (fg,bg) => {
        const [l,h]=[lum(fg),lum(bg)].sort((a,b)=>a-b);
        return (h+.05)/(l+.05);
    };
    let pairs = {};
    for(const el of all("body *")){
        if(![...el.childNodes].some(n=>n.nodeType===3 && n.nodeValue.trim()) || !el.checkVisibility() ||
            el.closest("svg,.floating-header,.sr-only")) continue;
        let parent=el;
        while (parent && css(parent).backgroundColor==="rgba(0, 0, 0, 0)") parent=parent.parentElement;
        if(!parent) continue;
        const fg=css(el).color, bg=css(parent).backgroundColor;
        const key=fg+" on "+bg;
        if(!pairs[key])pairs[key]={example:el.localName+"."+el.className,ratio:contrast(fg,bg)};
    }
    const p = all("article>p").find(el => el.innerText.length>250 && el.childElementCount===0);
    const counts = {};
    if(p)for(let i=0;i<p.firstChild.length;i++){
        const range = new Range(); range.setStart(p.firstChild,i);range.setEnd(p.firstChild,i+1);
        const line=range.getBoundingClientRect().top;counts[line]=(counts[line]||0)+1;
    }
    const nodes={"name":".masthead-name",tagline:".masthead-tagline",nav:"#nav-links a",header:"header",board:"img.board",fingerprint:".masthead-fingerprint",
        h1:"main h1",h2:"article h2,main>.pl-sm-2>h2,.page-lead h2",h3:"article h3",lead:".page-lead>p,.home-intro>p,.home-message>p",
        text:"article>p:nth-of-type(2),.page-lead>p:nth-of-type(2)",item:".article-entry-title",topic:".article-topics a",
        time:"main time",meta:".post-meta",tab:"table",th:"table th",td:"table td",code:"main code",note:".callout",
        desc:".article-entry-desc",resource:".start-here",follow:".follow-x",chart:"figure",toc:".toc-panel",stage:".stage",
        standard:".article-entry-title .standard-id",firstRow:".standards-table tbody tr",ref:".standards-table tbody th > a",noteDate:".standards-table .data-date",toolRow2:"#toolkit-table + table tbody tr:nth-child(2)",
        tool:".tool-name",entry2:".article-list li.article-entry:nth-child(2)",label:".latest-head h2",tocLabel:".toc-panel .toc-title",target:".standards-table .small",switch:".masthead-theme:not([hidden])",rss:"main a[href$='index.xml']"};
    return {innerWidth,scale:visualViewport.scale,path:location.pathname, title:$("h1").innerText,theme:css(document.body).backgroundColor,overflow:document.documentElement.scrollWidth-innerWidth,
        height:document.documentElement.scrollHeight,pairs,counts:Object.values(counts),
        metrics:Object.fromEntries(Object.entries(nodes).map(([id,sel])=>[id,metric($(sel))])),
        tables:all("table").map(t=>[t.offsetWidth,...[...t.rows[1].cells].map(c=>c.offsetWidth)]),
        fonts:[...document.fonts].filter(f=>f.status!=="unloaded").map(f=>[f.family,f.status]),
        resources:performance.getEntriesByType("resource").map(r=>new URL(r.name)).filter(u=>u.protocol.startsWith("http")&&u.origin!==location.origin).map(u=>u.hostname),
        links:all("main a[href]").map(a=>a.pathname+a.hash), topics:all(".article-topics a").length,
        mainnav:all("#nav-links a").map(a=>[a.innerText,a.getAttribute("aria-current"),a.offsetTop]),
        cut:all(".article-entry-desc").filter(d=>d.scrollHeight>d.clientHeight+1).length,
        rows:all(".standards-table tbody tr").length};
}
async function checkFingerprint() {
    assert.ok(["d1","release"].includes(which));
    const result=[];
    await send("Emulation.setDeviceMetricsOverride",{width:1440,height:960,mobile:false,deviceScaleFactor:1});
    for(const name of ["home","article","about"]){
        await send("Page.navigate",{url:base+pages[name]});
        await loaded(pages[name]);
        const assets=await run(()=>performance.getEntriesByType("resource").map(e=>new URL(e.name).pathname));
        assert.ok(assets.includes("/images/fingerprint-quiet.svg") && !assets.includes("/images/blue-chip.webp"));
        assert.ok(await run(()=>{
            const mark=document.querySelector(".masthead-fingerprint");
            const css=getComputedStyle(mark);
            return mark.getAttribute("aria-hidden")==="true" && mark.closest(".masthead-top") &&
                !document.querySelector(".floating-header .masthead-fingerprint,img.board") &&
                css.pointerEvents==="none" && css.animationName==="none" && css.transitionDuration==="0s" &&
                css.maskImage.includes("fingerprint-quiet.svg") && css.backgroundColor==="rgb(107, 135, 167)";
        }));
        // Resize a real nested viewport, including both sides of each media query.
        // Keep only the original header in that viewport to avoid reflowing a whole article.
        for(const theme of ["light","dark"]){
            await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:theme}]});
            const data=await run(async ()=>{
                const f=document.createElement("iframe");
                f.style.cssText="position:fixed;left:0;top:0;border:0;height:720px;visibility:hidden";
                const ready=new Promise(resolve=>f.onload=resolve);
                f.src=location.href;
                document.body.append(f);
                await ready;
                const d=f.contentDocument;
                const $=s=>d.querySelector(s);
                d.querySelector("main").replaceChildren();
                await d.fonts.ready;
                const mark=$(".masthead-fingerprint"), nav=$(".masthead-nav");
                const items=[...d.querySelectorAll(".masthead-text,.masthead-utility,.masthead-nav button,#home-image")];
                const ranges=items.map(e=>{ const r=d.createRange(); r.selectNodeContents(e);return r; });
                const samples={};
                let minimum=Infinity, minWidth=0;
                for(let w=320;w<=1600;w++){
                    f.style.width=w+"px";
                    const box=mark.getBoundingClientRect();
                    if(f.contentWindow.innerWidth!==w || box.width<65 || box.height<45 || box.right>w || box.bottom>nav.getBoundingClientRect().top+.1)throw Error("Mask bounds at "+w);
                    let gap=Infinity;
                    for(const r of [...items,...ranges]){
                        for(const rect of r.getClientRects()){
                            if(!rect.width || !rect.height)continue;
                            const dist=Math.max(box.left-rect.right,rect.left-box.right,box.top-rect.bottom,rect.top-box.bottom);
                            if(dist<=0)throw Error("Mask touches text or controls at "+w);
                            gap=Math.min(gap,dist);
                        }
                    }
                    if(gap<minimum){minimum=gap;minWidth=w;}
                    if([320,374,375,390,575,576,699,700,767,768,899,900,1440,1600].includes(w)){
                        samples[w]={x:box.x,top:Math.max(0,box.y),width:box.width,bottom:box.bottom,
                            gap,identityGap:box.left-$(".masthead-text").getBoundingClientRect().right,
                            utilityTop:$(".masthead-utility").getBoundingClientRect().top};
                    }
                }
                f.remove();
                return {minimum,minWidth,samples};
            });
            console.log(name, theme, "minimum gap",data.minimum,"at width",data.minWidth);
            result.push({name,theme,...data});
        }
        for(const media of [{media:"print"},{media:"screen",features:[{name:"forced-colors",value:"active"}]}]){
            await send("Emulation.setEmulatedMedia",media);
            assert.ok(await run(()=>getComputedStyle(document.querySelector(".masthead-fingerprint")).display==="none"));
        }
        await send("Emulation.setEmulatedMedia",{media:"screen",features:[]});
    }
    writeFileSync(out+"/fingerprint-checks.json",JSON.stringify({result,printHidden:true,forcedColorsHidden:true},null,2));
    console.log("Fingerprint checks passed for 320 through 1600 px, 3 pages x 2 themes, plus print and forced colors");
}
async function checkType() {
    assert.ok(["d1","release"].includes(which));
    const checks=[];
    const width=async w=>send("Emulation.setDeviceMetricsOverride",{width:w,height:844,mobile:w<576,deviceScaleFactor:1});
    await width(390);
    await send("Page.navigate",{url:base+pages.articles});await loaded(pages.articles);
    const posts=await run(()=>[...document.querySelectorAll(".article-entry-title a")].map(e=>e.pathname));
    const display="IBM Plex Sans";
    for(const path of [...posts,pages.home,pages.articles,pages.about,pages.tracker]){
        await send("Page.navigate",{url:base+path});await loaded(path);
        for(const w of [320,390,768,1440]){
            await width(w);
            const c=await run(async(display)=>{
                await document.fonts.ready;
                const all=s=>[...document.querySelectorAll(s)];
                const first=s=>document.querySelector(s);
                const css=e=>getComputedStyle(e);
                const count=e=>Math.round(e.getBoundingClientRect().height/parseFloat(css(e).lineHeight));
                const problems=[];
                const check=(s,font)=>{
                    for(const e of all(s))if(!css(e).fontFamily.includes(font))problems.push(s+" "+css(e).fontFamily);
                };
                check(".masthead-name, main h1, .article-entry-title, article h2:not(.toc-title)",display);
                check(".masthead-tagline, #nav-links a, main article p, article h3:not(.article-entry-title), article table","IBM Plex Sans");
                check(".article-topics a, main time, .latest-head h2, .toc-title, main code, .standard-id, .tool-name, .data-date, .standards-table tbody th > a, #toolkit-table + table td:first-child","IBM Plex Mono");
                if(first(".latest-head h2,.toc-title") && css(first(".latest-head h2,.toc-title")).textTransform!=="uppercase")problems.push("labels");
                if(document.documentElement.scrollWidth>innerWidth)problems.push("overflow");
                if(all(".article-entry-desc").some(el=>el.clientHeight<el.scrollHeight-1))problems.push("summary");
                if(all(".standards-table .small").some(e=>parseFloat(css(e).fontSize)<14))problems.push("notes");
                if(all("#toolkit-table + table td:last-child").some(e=>css(e).textAlign!=="right"))problems.push("counts");
                if(count(first(".masthead-name"))>1)problems.push("name wrap");
                if(first(".home-intro em"))problems.push("italic");
                const ids=all(".standard-id, .standards-table tbody th > a").map(e=>e.textContent);
                return {problems,path:location.pathname,width:innerWidth,title:first("h1").textContent.trim(),lines:count(first("h1")),
                    longestEntry:Math.max(0,...all(".article-entry-title").map(count)),ids,tools:all(".tool-name").length,
                    slashBreaks:all(".tool-name wbr").length};
            },display);
            if(c.problems.length)console.log(c.path,c.width,c.problems.slice(0,3));
            checks.push(c);
        }
    }
    writeFileSync(out+"/type-checks.json",JSON.stringify(checks,null,2));
    assert.ok(checks.every(c=>!c.problems.length));
    assert.ok(checks.some(c=>c.path===pages.articles && c.ids.includes("EN 40000-1-3") && c.ids.includes("IEC 62443-4-1")));
    assert.ok(checks.some(c=>c.path.includes("iec-62443-cra-amendments") && c.ids.includes("IEC 62443-4-2:2019/AMD1")));
    assert.ok(checks.some(c=>c.path===pages.article && c.tools>6 && c.slashBreaks>=3));
    console.log(which,posts.length,"posts plus Home, Articles, About and Tracker passed",checks.length,"type and overflow checks");
}
async function verify() {
    const results=[];
    const viewport = async (width,theme) => {
        await send("Emulation.setDeviceMetricsOverride",{width,height:width>=900?960:844,mobile:width<576,deviceScaleFactor:1});
        await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:theme},{name:"prefers-reduced-motion",value:"reduce"}]});
        await run(async()=>{window.scrollTo(0,0);await document.fonts.ready});
        await wait(55);
    };
    for(const [name,path] of Object.entries(pages)){
        await send("Page.navigate",{url:base+path});await loaded(path);
        for(const width of [320,360,375,390,576,700,768,900,1440]){
            await viewport(width, "light");
            const m=await run((name)=>{
                const $=sel=>document.querySelector(sel);
                const all=sel=>[...document.querySelectorAll(sel)];
                const css=el=>getComputedStyle(el);
                const r=el=>el.getBoundingClientRect();
                const digits=sel=>{
                    const e=$(sel);if(!e)return;
                    const el=document.createElement("span");
                    el.style.cssText="display:inline-block;position:absolute;visibility:hidden;white-space:nowrap";
                    e.append(el);
                    const widths=Array.from("0123456789",c=>{el.textContent=c.repeat(10);return r(el).width});
                    el.remove();
                    return new Set(widths).size===1;
                };
                const issues=[];
                const board=$("img.board");
                if(board){
                    if(!board.complete || board.naturalWidth!==1500 || board.getAttribute("aria-hidden")!=="true" || board.alt!=="")issues.push("image");
                    const chip=r(board);
                    if(chip.bottom>r($(".masthead-nav")).top+.1 || chip.right>innerWidth+.1 || chip.width<65)issues.push("chip bounds");
                    for(const e of all(".masthead-text,.masthead-utility")){
                        const range=document.createRange();
                        range.selectNodeContents(e);
                        for(const rect of range.getClientRects()){
                            if(rect.width>0 && rect.height>0 && rect.right>chip.left+.1 && rect.top<chip.bottom-.1 && rect.bottom>chip.top+.1)issues.push("chip collision "+e.className);
                        }
                    }
                    if(name==="article" && !all("#toolkit-table + table tr > td:last-child").every(e=>css(e).textAlign==="right"))issues.push("count alignment");
                    if(name==="tracker" && !all(".standards-table .small").every(e=>parseFloat(css(e).fontSize)>=14))issues.push("notes");
                    if($("#nav-links a.active") && !css($("#nav-links a.active")).boxShadow.includes("rgb(248, 239, 223)"))issues.push("active marker");
                }
                if(document.documentElement.scrollWidth!==document.documentElement.clientWidth || innerWidth!==document.documentElement.clientWidth || visualViewport.scale!==1)issues.push("width");
                if(!all(".masthead-theme").some(el=>r(el).height>0))issues.push("switch");
                if(all(".article-topics a").some(el=>r(el).height<24 || !css(el).textDecorationLine.includes("underline")))issues.push("topic");
                if(all("main time,main table").some(e=>!css(e).fontVariantNumeric.includes("tabular-nums")))issues.push("numerals");
                if(digits("main time")===false || digits("article td:last-child")===false)issues.push("digit-width");
                if(all(".article-entry-desc").some(el=>el.scrollHeight>el.clientHeight+1))issues.push("truncated");
                if(all(".masthead-theme,.floating-header,.start-arrow,.theme-slider").some(el=>parseFloat(css(el).transitionDuration)>0))issues.push("motion");
                if(all(".masthead-theme button").some(el=>r(el).width&&r(el).width<24))issues.push("slider");
                if(name==="article" && (all("table").length!==2 || r($("#tools-per-framework ~ table th")).width<115))issues.push("tables: "+all("table").length+" first col "+r($("#tools-per-framework ~ table th")).width);
                if(name==="tracker" && all(".standards-table tbody tr").length!==38)issues.push("tracker");
                if(["about","article","contact"].includes(name) && !$(".follow-x a[href='https://x.com/piotrpolak']"))issues.push("follow");
                if(name==="ai"&&!$("main a[href='/categories/ai-security/index.xml']"))issues.push("rss");
                if(document.fonts.status!=="loaded"||[...document.fonts].some(f=>f.status==="error"))issues.push("fonts");
                if(performance.getEntriesByType("resource").some(r=>r.name.startsWith("http")&&!r.name.startsWith(location.origin+"/")))issues.push("offsite");
                return {issues,inner:innerWidth,scale:visualViewport.scale,menuRows:new Set(all("#nav-links a").map(e=>r(e).top)).size,
                    headline:r($("h1")).height,body:$("article>p")?.offsetWidth};
            },name);
            m.name=name;m.width=width;
            if(m.issues.length || m.menuRows>1) console.log(m.name,m.width,m.issues,m.menuRows);
            results.push(m);
        }
    }
    const focus=[];
    for(const width of [390,1440])for(const theme of ["light","dark"]){
        await viewport(width,theme);
        await send("Page.navigate",{url:base+pages.article});await loaded(pages.article);
        await key("Tab",9);
        assert.ok(await run(()=>document.activeElement.matches(".skip-link:focus-visible")));
        await key("Enter",13);
        await wait(60);
        for(let i=0;i<2;i++){
            await key("Tab",9);await wait(60);
            const state=await run(()=>{
                const el=document.activeElement;
                const r=el.getBoundingClientRect(), style=getComputedStyle(el);
                const top=document.querySelector(".floating-header.is-visible")?.getBoundingClientRect().bottom??0;
                return {text:el.textContent,topic:el.matches(".article-topics a:focus-visible"),outline:style.outline,edge:style.boxShadow,
                    visible:r.top>=top+2 && r.bottom<innerHeight-2 && r.left>=2 && r.right<=innerWidth-2};
            });
            if(/^(d1|release)/.test(which))assert.ok(state.outline.includes("rgb(248, 239, 223)") && state.edge.includes("rgb(28, 37, 52)"),JSON.stringify(state));
            focus.push({width,theme,...state});
            assert.ok(state.topic && state.visible && state.outline.includes("2px solid"), JSON.stringify(state));
        }
        if(/^(d1|release)/.test(which))await shot("focus-"+theme+"-"+width);
        await key("Tab",9);
        if(width===390) {
            assert.ok(await run(()=>document.activeElement.matches(".toc-panel summary:focus-visible")));
            await key("Enter",13); await wait(40);
            assert.ok(await run(()=>document.querySelector(".toc-panel details").open));
            await key("Tab",9);
        }
        assert.ok(await run(()=>document.activeElement.matches("#TableOfContents a:focus-visible")));
        await key("Enter",13);await wait(120);
        const landed=await run(()=>[location.hash,document.querySelector("#common-toolkit").getBoundingClientRect().top,document.querySelector(".floating-header").getBoundingClientRect().bottom]);
        assert.ok(landed[0]==="#common-toolkit" && landed[1]>=landed[2],JSON.stringify(landed));
        await send("Page.navigate",{url:base+pages.tracker});await loaded(pages.tracker);
        await run(()=>document.querySelector(".toc-return a").click());await wait(100);
        assert.ok(await run(()=>location.hash==="#toc-title" && document.querySelector("#TableOfContents").offsetHeight>0));
        await send("Page.navigate",{url:base+pages.home});await loaded(pages.home);
        await run(()=>[...document.querySelectorAll(".masthead-theme button[aria-pressed=true]")].find(el=>el.offsetWidth).focus());
        for(const next of ["light","dark","auto"]){
            await key("ArrowRight",39);
            const status=await run(()=>[document.activeElement.dataset.themeChoice,document.documentElement.dataset.theme||"auto",localStorage.getItem("theme")||"auto"]);
            assert.deepEqual(status,[next,next,next]);
        }
    }
    writeFileSync(out+"/checks.json",JSON.stringify({results,focus},null,2));
    console.log(which,results.length,"viewport checks,",focus.length,"topic focus checks, TOC keyboard jumps, tracker returns and slider keys passed");
    assert.equal(results.filter(r=>r.issues.length).length,0);
}
try {
    const {targetId} = await send("Target.createTarget",{url:"about:blank"});
    ({sessionId} = await send("Target.attachToTarget",{targetId,flatten:true}));
    await send("Page.enable");
    await send("Network.enable");
    await send("Network.setBlockedURLs",{urls:["*umami.is/*","*clicky.com/*","*google-analytics.com/*"]});
    if(only[0]==="--verify")await verify();
    if(only[0]==="--technical")await checkType();
    if(only[0]==="--fingerprint")await checkFingerprint();
    for(const [name,path] of Object.entries(pages)){
        if(only.length && !only.includes(name))continue;
        await send("Page.navigate",{url:base+path});
        await loaded(path);
        for(const [width,height] of [[1440,960],[390,844]]){
            await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<576});
            for(const theme of ["light","dark"]){
                await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:theme},{name:"prefers-reduced-motion",value:"reduce"}]});
                await run(async()=>{window.scrollTo(0,0);await document.fonts.ready});
                await wait(140);
                const label = [name,theme,width].join("-");
                const m = await run(inspect);
                await shot(label);
                await shot(label+"-full",true);
                const fragment = {article:"#toolkit-table",tracker:".standards-table",about:".callout",guide:"#reading-guide"}[name];
                if(fragment){
                    await run(s=>document.querySelector(s)?.scrollIntoView(),fragment);
                    await wait(125);
                    await shot(label+"-detail");
                    await run(()=>window.scrollTo(0,0));
                }
                if(name==="article"){
                    for(const [suffix,selector] of [["body","article code"],["second","#tools-per-framework"]]){
                        await run(s=>document.querySelector(s).scrollIntoView({block:s.includes("code")?"center":"start"}),selector);
                        await wait(125);
                        await shot(label+"-"+suffix);
                    }
                    await run(()=>window.scrollTo(0,0));
                }
                writeFileSync(out+"/"+label+".json",JSON.stringify(m,null,2));
                console.log(label,m.overflow,m.theme,m.metrics.text?.width,m.height,m.cut,Math.min(...Object.values(m.pairs).map(p=>p.ratio)).toFixed(2));
            }
        }
        if(which!=="live"){
            const check=await run(async()=>{
                const result=[];
                for(const choice of ["light","dark","auto"]){
                    document.querySelector('[data-theme-choice="'+choice+'"]').click();
                    result.push([document.documentElement.dataset.theme,getComputedStyle(document.body).backgroundColor,
                    [...document.querySelectorAll("[data-theme-group]")].every(g=>g.querySelector('[aria-pressed=true]').dataset.themeChoice===choice)]);
                }
                return result;
            });
            assert.ok(check.every(c=>c[2]) && check[0][1]!==check[1][1] && check[1][1]===check[2][1]);
        }
    }
} finally {
    sessionId=undefined;
    await send("Browser.close").catch(()=>chrome.kill());
    await closed;
    await wait(300);
    rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
