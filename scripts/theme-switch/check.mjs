// From the repository root: node scripts/theme-switch/check.mjs <base-url> <tag> <out-dir>
// Headless Chromium screenshots and measurements of the theme switcher, for a before/after comparison:
//  - crops of the navigation bar at the top of the page, of the same bar scrolled to the window top, and of the
//    scroll header, at 1440 / 1024 / 390 in light and dark; the phone footer group at 390
//  - the switcher with Dark selected and with keyboard focus (1440)
//  - geometry: nav row height, link x positions, switcher box and button boxes, main bar vs scroll header
//  - icon colours against the bar, console errors and cumulative layout shift
// Writes <out-dir>/<tag>-*.png and <out-dir>/<tag>-metrics.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [base, tag, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const page = await launch(9371);
const article = "/post/what_tools_do_the_ai_hackers_actually_run/";
const metrics = { views: [], errors: [] };

// Clip rectangles in viewport coordinates; CDP takes document coordinates, so add the scroll offset.
const shot = async (name, clip) => {
    const y = clip.y + await page.evaluate(`scrollY`);
    const { data } = await page.send("Page.captureScreenshot", { format: "png", clip: { ...clip, y, scale: 1 } });
    writeFileSync(`${out}/${tag}-${name}.png`, Buffer.from(data, "base64"));
};
const scrollTo = async (y) => { await page.evaluate(`scrollTo(0, ${y})`); await page.sleep(400); };
const navTop = () => page.evaluate(`document.querySelector(".site-masthead .masthead-nav").getBoundingClientRect().top + scrollY`);
const geometry = `(() => {
    const vis = (e) => e && e.offsetParent !== null;
    const r = (e) => { const b = e.getBoundingClientRect(); return [+b.left.toFixed(2), +b.top.toFixed(2), +b.width.toFixed(2), +b.height.toFixed(2)]; };
    const rgb = (c) => c.match(/\\d+(\\.\\d+)?/g).slice(0, 3).map(Number);
    const lum = (c) => { const v = rgb(c).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
    const bar = (root) => {
        const nav = root.querySelector(".masthead-nav");
        const sw = [...root.querySelectorAll(".masthead-theme-wide")].find(vis);
        const bg = getComputedStyle(nav).backgroundColor;
        const navBg = bg === "rgba(0, 0, 0, 0)" ? getComputedStyle(root).backgroundColor : bg;
        const res = { row: r(nav), links: [...nav.querySelectorAll(".nav-links a")].map(r), switcher: null };
        if (sw) {
            const cs = getComputedStyle(sw), before = getComputedStyle(sw, "::before");
            res.switcher = { box: r(sw), background: cs.backgroundColor, border: cs.borderTopWidth + " " + cs.borderTopStyle,
                boxShadow: cs.boxShadow, borderRadius: cs.borderRadius,
                marker: { w: before.width, h: before.height, top: before.top, bg: before.backgroundColor, shadow: before.boxShadow, transform: before.transform },
                buttons: [...sw.querySelectorAll("button")].map((b) => ({ choice: b.dataset.themeChoice, pressed: b.getAttribute("aria-pressed"),
                    box: r(b), color: getComputedStyle(b).color, contrast: ratio(getComputedStyle(b).color, navBg) })) };
        }
        return res;
    };
    const f = document.querySelector(".floating-header");
    const foot = document.querySelector("#theme-switch");
    return { main: bar(document.querySelector(".site-masthead")), floating: bar(f), floatingVisible: f.classList.contains("is-visible"),
        footer: vis(foot) ? { box: r(foot), buttons: [...foot.querySelectorAll("button")].map((b) => ({ choice: b.dataset.themeChoice,
            pressed: b.getAttribute("aria-pressed"), box: r(b), background: getComputedStyle(b).backgroundColor, boxShadow: getComputedStyle(b).boxShadow,
            color: getComputedStyle(b).color, contrast: ratio(getComputedStyle(b).color, getComputedStyle(document.body).backgroundColor) })) } : null,
        overflow: document.documentElement.scrollWidth - innerWidth };
})()`;
const clsInit = `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
    .observe({ type: "layout-shift", buffered: true });`;

for (const scheme of ["light", "dark"]) {
    for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
        await page.setView(w, h, scheme);
        await page.go(base + article);
        await page.evaluate(clsInit);
        const top = await navTop();
        const mh = await page.evaluate(`document.querySelector(".site-masthead .masthead-nav").offsetHeight`);
        const view = { scheme, w, top: await page.evaluate(geometry) };
        // Main bar at the top of the page, with 12px of context above and 24px below
        await shot(`${w}-${scheme}-nav`, { x: 0, y: Math.round(top) - 12, width: w, height: mh + 36 });
        // The same bar one pixel before it reaches the window top (the scroll header is still hidden there), cropped
        // from y = 1 so it lines up with the scroll header crop below; the two should be pixel-identical
        await scrollTo(Math.ceil(top) - 1);
        await shot(`${w}-${scheme}-nav-at-top`, { x: 0, y: 1, width: w, height: mh });
        await scrollTo(top + 700);
        view.scrolled = await page.evaluate(geometry);
        await shot(`${w}-${scheme}-scroll-header`, { x: 0, y: 0, width: w, height: mh });
        await shot(`${w}-${scheme}-scroll-header-context`, { x: 0, y: 0, width: w, height: mh + 24 });
        if (w === 390) {
            await scrollTo(1e6);
            const fb = await page.evaluate(`(() => { const b = document.querySelector("footer").getBoundingClientRect(); return [b.top, b.height]; })()`);
            await shot(`${w}-${scheme}-footer`, { x: 0, y: Math.max(0, Math.round(fb[0]) - 16), width: w, height: Math.round(fb[1]) + 32 });
            view.footerScrolled = await page.evaluate(geometry);
        }
        view.cls = await page.evaluate(`window.__cls`);
        metrics.views.push(view);
    }
}

// Dark selected (the marker on the third icon), then keyboard focus on the switcher, at 1440 light
await page.setView(1440, 900, "light");
await page.go(base + article);
const top = Math.round(await navTop());
const mh = await page.evaluate(`document.querySelector(".site-masthead .masthead-nav").offsetHeight`);
await page.evaluate(`document.querySelector(".site-masthead [data-theme-choice=dark]").click()`);
await page.sleep(400);
await shot(`1440-dark-selected-nav`, { x: 0, y: top - 12, width: 1440, height: mh + 36 });
metrics.darkSelected = await page.evaluate(geometry);
await page.evaluate(`document.querySelector(".site-masthead [data-theme-choice=dark]").focus({ focusVisible: true })`);
// Focus by keyboard: Shift+Tab then Tab lands on the pressed button and shows :focus-visible
await page.key("Tab", "Tab", 9, 8); await page.key("Tab", "Tab", 9);
await page.sleep(300);
metrics.focus = await page.evaluate(`(() => { const a = document.activeElement; const cs = getComputedStyle(a);
    return { choice: a.dataset.themeChoice, focusVisible: a.matches(":focus-visible"), outline: cs.outline, outlineOffset: cs.outlineOffset }; })()`);
await shot(`1440-dark-selected-focus`, { x: 1440 - 360, y: top - 12, width: 360, height: mh + 36 });
await page.evaluate(`localStorage.removeItem("theme")`);

// Console errors on a few pages, both schemes
for (const scheme of ["light", "dark"]) {
    for (const p of ["/", "/post/", article, "/about/", "/contact/", "/cra/"]) {
        await page.setView(1440, 900, scheme);
        await page.go(base + p);
    }
}
metrics.errors = page.errors;
writeFileSync(`${out}/${tag}-metrics.json`, JSON.stringify(metrics, null, 1));
console.log(`${tag}: ${metrics.views.length} views, ${metrics.errors.length} console errors, max CLS ${Math.max(...metrics.views.map((v) => v.cls))}`);
await page.close();
