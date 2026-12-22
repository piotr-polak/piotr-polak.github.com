// From stonefish: node scripts/scroll-header/check.mjs <before-base> <after-base> <out-dir>
// Headless Chromium checks and screenshots for the scroll header:
//  - crops of the main bar (scrolled to the top) and of the scroll header (masthead scrolled away), before and after
//  - a short scroll sequence around the hand-over point (after)
//  - width sweep 320..1600 px and 200% zoom: scroll header vs main bar height and link / switch x positions
//  - hand-over point: hidden one pixel before the row reaches the top, visible at the top
//  - masthead at scroll 0 unchanged before vs after (pixel crops, compared afterwards with magick)
//  - anchor targets and the Contents panel clear of the scroll header; keyboard focus; forced colors; print; motion
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [before, after, out] = process.argv.slice(2);
mkdirSync(out + "/crops", { recursive: true });
mkdirSync(out + "/sequence", { recursive: true });
mkdirSync(out + "/masthead", { recursive: true });
const page = await launch(9362);
const report = { sweep: [], handover: [], masthead: [], anchors: [], focus: [], forced: [], print: [], motion: [] };
const article = "/post/what_tools_do_the_ai_hackers_actually_run/";
const pages = { home: "/", articles: "/post/", article, ai: "/categories/ai-security/", guide: "/cra/",
    tracker: "/cra/standards/", about: "/about/", contact: "/contact/" };
// Clip rectangles are given in viewport coordinates; CDP takes document coordinates, so add the scroll offset.
const shot = async (path, clip) => {
    const y = clip.y + await page.evaluate(`scrollY`);
    const { data } = await page.send("Page.captureScreenshot", { format: "png", clip: { ...clip, y, scale: 1 } });
    writeFileSync(path, Buffer.from(data, "base64"));
};
const navTop = () => page.evaluate(`document.querySelector(".site-masthead .masthead-nav").getBoundingClientRect().top + scrollY`);
const scrollTo = async (y) => { await page.evaluate(`scrollTo(0, ${y})`); await page.sleep(350); };
const compare = `(() => {
    const m = document.querySelector(".site-masthead .masthead-nav"), f = document.querySelector(".floating-header");
    const vis = e => e && e.offsetParent !== null;
    const xs = root => [...root.querySelectorAll(".nav-links a, #nav-links a")].map(a => +a.getBoundingClientRect().left.toFixed(2));
    const sw = root => { const t = [...root.querySelectorAll(".masthead-theme-wide")].find(vis); if (!t) return null; const b = t.getBoundingClientRect(); return [+b.left.toFixed(2), +b.width.toFixed(2)]; };
    return {main: {h: m.getBoundingClientRect().height, links: xs(m), theme: sw(m)},
        floating: {h: f.getBoundingClientRect().height, links: xs(f), theme: sw(f), visible: f.classList.contains("is-visible")},
        overflow: document.documentElement.scrollWidth - innerWidth};
})()`;

// 1. Crops: main bar at the top of the page vs scroll header after scrolling (before and after)
for (const [tag, base] of [["before", before], ["after", after]]) {
    for (const scheme of ["light", "dark"]) {
        for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
            await page.setView(w, h, scheme);
            await page.go(base + article);
            const top = await navTop();
            const mh = await page.evaluate(`document.querySelector(".site-masthead .masthead-nav").offsetHeight`);
            // Main bar with 12px of context above and 24px below
            await shot(`${out}/crops/${tag}-${w}-${scheme}-main.png`, { x: 0, y: Math.round(top) - 12, width: w, height: mh + 36 });
            // The main bar just before the hand-over, as the reader sees it while scrolling (scroll header still hidden)
            await scrollTo(Math.floor(top) - 1);
            await shot(`${out}/crops/${tag}-${w}-${scheme}-main-scrolled.png`, { x: 0, y: 0, width: w, height: mh + 24 });
            await scrollTo(top + 700);
            const fh = await page.evaluate(`document.querySelector(".floating-header").offsetHeight`);
            await shot(`${out}/crops/${tag}-${w}-${scheme}-scroll.png`, { x: 0, y: 0, width: w, height: fh + 24 });
        }
    }
}

// 2. Scroll sequence around the hand-over point (after); viewport tops
for (const [w, h, scheme] of [[1440, 900, "light"], [390, 844, "dark"]]) {
    await page.setView(w, h, scheme);
    await page.go(after + article);
    const top = await navTop();
    const steps = [0, top - 40, top - 1, top, top + 40, top + 400];
    for (const [i, y] of steps.entries()) {
        await scrollTo(y);
        await shot(`${out}/sequence/${w}-${scheme}-${i}.png`, { x: 0, y: 0, width: w, height: 260 });
    }
}

// 3. Width sweep and hand-over point (after), plus 200% zoom (720 CSS px at device pixel ratio 2)
for (const scheme of ["light", "dark"]) {
    for (let w = 320; w <= 1600; w += (w < 1000 ? 16 : 40)) {
        await page.setView(w, 900, scheme);
        await page.go(after + article);
        const top = await navTop();
        await scrollTo(top + 500);
        const c = await page.evaluate(compare);
        await scrollTo(0);
        const m0 = await page.evaluate(compare);
        const ok = c.floating.h === m0.main.h && JSON.stringify(c.floating.links) === JSON.stringify(m0.main.links)
            && JSON.stringify(c.floating.theme) === JSON.stringify(m0.main.theme) && c.floating.visible && c.overflow <= 0;
        report.sweep.push({ w, scheme, ok, main: m0.main, floating: c.floating });
    }
}
for (const w of [1440, 1024, 390]) {
    await page.setView(w, 900, "light");
    await page.go(after + article);
    const top = await navTop();
    const vis = async (y) => { await scrollTo(y); return page.evaluate(`[scrollY, document.querySelector(".floating-header").classList.contains("is-visible")]`); };
    report.handover.push({ w, navTop: top, at0: await vis(0), beforeTop: await vis(Math.floor(top) - 1), atTop: await vis(Math.ceil(top)) });
}
{
    await page.send("Emulation.setDeviceMetricsOverride", { width: 720, height: 450, deviceScaleFactor: 2, mobile: false });
    await page.go(after + article);
    const top = await navTop();
    await scrollTo(top + 500);
    const c = await page.evaluate(compare);
    await shot(`${out}/sequence/zoom200-scroll.png`, { x: 0, y: 0, width: 720, height: 200 });
    await scrollTo(0);
    const m0 = await page.evaluate(compare);
    report.zoom200 = { main: m0.main, floating: c.floating, overflow: c.overflow };
    await shot(`${out}/sequence/zoom200-top.png`, { x: 0, y: 0, width: 720, height: 300 });
}

// 4. Masthead at scroll 0, before vs after, every review page (pixel comparison afterwards)
for (const scheme of ["light", "dark"]) {
    for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
        for (const [name, path] of Object.entries(pages)) {
            for (const [tag, base] of [["before", before], ["after", after]]) {
                await page.setView(w, h, scheme);
                await page.go(base + path);
                const hh = await page.evaluate(`Math.ceil(document.querySelector(".site-masthead").getBoundingClientRect().bottom) + 40`);
                await shot(`${out}/masthead/${name}-${w}-${scheme}-${tag}.png`, { x: 0, y: 0, width: w, height: hh });
            }
        }
    }
}

// 5. Anchor targets and the Contents panel (after)
for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    await page.setView(w, h, "light");
    await page.go(after + article);
    const ids = await page.evaluate(`[...document.querySelectorAll("main h2[id], main h3[id]")].map(e => e.id)`);
    for (const id of [ids[1], ids[Math.floor(ids.length / 2)], ids.at(-1)]) {
        await page.evaluate(`location.hash = ${JSON.stringify("#" + id)}`);
        await page.sleep(400);
        const r = await page.evaluate(`(() => {
            const f = document.querySelector(".floating-header").getBoundingClientRect(), e = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();
            const toc = document.querySelector(".toc-panel"), t = toc && getComputedStyle(toc).position === "sticky" ? toc.getBoundingClientRect() : null;
            return {id: ${JSON.stringify(id)}, barBottom: f.bottom, headingTop: +e.top.toFixed(2), gap: +(e.top - f.bottom).toFixed(2),
                tocTop: t && +t.top.toFixed(2), tocGap: t && +(t.top - f.bottom).toFixed(2), scrollPadding: getComputedStyle(document.documentElement).scrollPaddingTop};
        })()`);
        report.anchors.push({ w, ...r });
    }
    if (w === 1440) await shot(`${out}/sequence/anchor-1440.png`, { x: 0, y: 0, width: w, height: 420 });
}

// 6. Keyboard: Shift+Tab from the content back into the scroll header keeps it visible with the cream focus stroke
for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setView(w, h, "dark");
    await page.go(after + article);
    const top = await navTop();
    await scrollTo(top + 1200);
    // Focus the last control of the scroll header programmatically as a keyboard user would reach it (Tab order
    // follows the DOM: skip link, masthead, scroll header, main), then Tab within it.
    await page.evaluate(`document.querySelector(".floating-header .nav-links a").focus({preventScroll: true})`);
    await page.key("Tab", "Tab", 9);
    await page.sleep(300);
    const r = await page.evaluate(`(() => {
        const a = document.activeElement, cs = getComputedStyle(a), f = document.querySelector(".floating-header");
        return {focused: a.textContent.trim() || a.getAttribute("aria-label"), inHeader: f.contains(a), visible: f.classList.contains("is-visible"),
            inert: f.inert, outline: cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor, offset: cs.outlineOffset, focusVisible: a.matches(":focus-visible"), scrollY};
    })()`);
    report.focus.push({ w, ...r });
    await shot(`${out}/sequence/focus-${w}-dark.png`, { x: 0, y: 0, width: w, height: 120 });
    // Main bar focus for comparison
    await scrollTo(0);
    await page.evaluate(`document.querySelector("#nav-links a").focus()`);
    await page.key("Tab", "Tab", 9);
    await page.sleep(200);
    report.focus.push({ w, main: await page.evaluate(`(() => { const a = document.activeElement, cs = getComputedStyle(a); return {focused: a.textContent.trim(), outline: cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor, offset: cs.outlineOffset}; })()`) });
}

// 7. Forced colors, print and reduced motion
for (const [tag, base] of [["before", before], ["after", after]]) {
    await page.setView(1440, 900, "light");
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
    await page.go(base + article);
    const top = await navTop();
    const main = await page.evaluate(`(() => { const a = document.querySelector("#nav-links a.active"); return a && getComputedStyle(a).textDecorationLine; })()`);
    await scrollTo(top + 600);
    const fl = await page.evaluate(`(() => { const f = document.querySelector(".floating-header"), a = f.querySelector("a.active"); return {active: a && getComputedStyle(a).textDecorationLine, border: getComputedStyle(f).borderBottom, h: f.offsetHeight, offset: getComputedStyle(document.documentElement).scrollPaddingTop}; })()`);
    report.forced.push({ tag, mainActive: main, floating: fl });
    await shot(`${out}/sequence/forced-${tag}.png`, { x: 0, y: 0, width: 1440, height: 120 });
    await page.send("Emulation.setEmulatedMedia", { media: "print", features: [] });
    report.print.push({ tag, display: await page.evaluate(`getComputedStyle(document.querySelector(".floating-header")).display`) });
    await page.send("Emulation.setEmulatedMedia", { media: "", features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    report.motion.push({ tag, transition: await page.evaluate(`getComputedStyle(document.querySelector(".floating-header")).transition`) });
    await page.send("Emulation.setEmulatedMedia", { media: "", features: [] });
}

writeFileSync(out + "/checks.json", JSON.stringify(report, null, 1));
console.log("sweep failures:", report.sweep.filter(s => !s.ok).map(s => s.w + "-" + s.scheme));
console.log("handover:", JSON.stringify(report.handover));
console.log("zoom200:", JSON.stringify(report.zoom200));
console.log("anchors:", JSON.stringify(report.anchors.map(a => [a.w, a.gap, a.tocGap])));
console.log("focus:", JSON.stringify(report.focus));
console.log("forced:", JSON.stringify(report.forced));
console.log("print:", JSON.stringify(report.print), "motion:", JSON.stringify(report.motion));
await page.close();
