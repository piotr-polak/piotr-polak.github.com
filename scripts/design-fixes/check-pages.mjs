// Headless Chromium checks for the design fixes (report/design-fixes-local-preview.md).
// Run from the repository root:  node scripts/design-fixes/check-pages.mjs <base-url> <label> <out-dir>
// for example  node scripts/design-fixes/check-pages.mjs http://127.0.0.1:4422 after report/design-fixes
// Drives /usr/bin/chromium over the DevTools protocol (Node's built-in WebSocket, no dependencies).
// Writes <label>-*.png screenshots and <label>-checks.json to <out-dir>.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [base, label, outDir] = process.argv.slice(2);
if (!base || !label || !outDir) throw Error("usage: check-pages.mjs <base-url> <label> <out-dir>");
mkdirSync(outDir, { recursive: true });

const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "chk-"));
const chrome = spawn("/usr/bin/chromium", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--hide-scrollbars", "--force-device-scale-factor=1", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
    await sleep(200);
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl; } catch {}
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, (m) => (m.error ? rej(Error(`${method}: ${m.error.message}`)) : res(m.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || "eval error");
    return r.result.value;
};
await send("Page.enable");
await send("Accessibility.enable");

async function load(path, width, scheme) {
    const height = width >= 1000 ? 960 : 844;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 1000 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }, { name: "prefers-reduced-motion", value: "reduce" }] });
    await send("Page.navigate", { url: base + path });
    for (let i = 0; i < 50; i++) { await sleep(100); if ((await evaluate("document.readyState")) === "complete") break; }
    await sleep(250);
}

async function shot(name, selector, pad = 12) {
    let clip;
    if (selector) {
        clip = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
            const r = el.getBoundingClientRect(); const x = Math.max(0, r.left + scrollX - ${pad}), y = Math.max(0, r.top + scrollY - ${pad});
            return { x, y, width: Math.min(document.documentElement.clientWidth - x, r.width + ${2 * pad}), height: r.height + ${2 * pad}, scale: 1 }; })()`);
        if (!clip) return null;
    }
    const r = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip, captureBeyondViewport: true } : {}) });
    const file = join(outDir, `${label}-${name}.png`);
    writeFileSync(file, Buffer.from(r.data, "base64"));
    return file;
}

// WCAG ratio of an element's text colour against its first opaque background
const contrastOf = (selector) => evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    const parse = (c) => c.match(/[\\d.]+/g).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    let bgEl = el, bg;
    while (bgEl) { const c = parse(getComputedStyle(bgEl).backgroundColor); if (c.length < 4 || c[3] > 0) { bg = c; break; } bgEl = bgEl.parentElement; }
    bg = bg || [255, 255, 255];
    const fg = parse(getComputedStyle(el).color);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return { selector: ${JSON.stringify(selector)}, fg: getComputedStyle(el).color, bg: 'rgb(' + bg.slice(0, 3).join(', ') + ')', fontSize: getComputedStyle(el).fontSize, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100 };
})()`);

const overflow = () => evaluate(`({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth })`);

const pages = { home: "/", cra: "/cra/", tracker: "/cra/standards/", posts: "/post/", article: "/post/iec-62443-cra-amendments/", about: "/about/", contact: "/contact/" };
const results = { base, label, overflow: [], contrast: [], shots: [], focus: [], table: null, layout: {} };

for (const scheme of ["light", "dark"]) {
    for (const width of [320, 390, 1440]) {
        for (const [name, path] of Object.entries(pages)) {
            await load(path, width, scheme);
            results.overflow.push({ page: name, width, scheme, ...(await overflow()) });
            if (width !== 320 || name === "home" || name === "article") results.shots.push(await shot(`${name}-${width}-${scheme}`));
        }
    }
}

for (const scheme of ["light", "dark"]) {
    // Footer theme buttons (unselected) and inline code in article paragraphs
    await load(pages.article, 390, scheme);
    results.contrast.push({ scheme, item: "footer theme button, unselected", ...(await contrastOf('#theme-switch button[aria-pressed="false"]')) });
    results.contrast.push({ scheme, item: "inline code in article paragraph", ...(await contrastOf("article p code")) });
    results.shots.push(await shot(`footer-390-${scheme}`, "body > footer", 0));
    results.shots.push(await shot(`article-code-390-${scheme}`, "article p code", 60));
    results.shots.push(await shot(`header-390-${scheme}`, "header.site-masthead", 8));
    await load(pages.article, 1440, scheme);
    results.shots.push(await shot(`header-1440-${scheme}`, "header.site-masthead", 8));
    results.layout[`portrait-shadow-inner-${scheme}`] = await evaluate(`getComputedStyle(document.querySelector('#home-image')).boxShadow`);
    results.layout[`slider-disc-${scheme}`] = await evaluate(`getComputedStyle(document.querySelector('.masthead-theme-wide, .masthead-theme'), '::before').boxShadow`);
    results.layout[`footer-pressed-${scheme}`] = await evaluate(`getComputedStyle(document.querySelector('#theme-switch button[aria-pressed="true"]')).boxShadow`);
}

// Article table at 320 and 390
for (const width of [320, 390]) {
    await load(pages.article, width, "light");
    results.shots.push(await shot(`article-table-${width}-light`, "article table", 10));
    results.layout[`article-table-${width}`] = await evaluate(`(() => { const t = document.querySelector('article table'); const r = t.getBoundingClientRect();
        const col = t.parentElement.getBoundingClientRect(); return { table: [r.left, r.width], column: [col.left, col.width],
        refLines: [...t.querySelectorAll('td:first-child a')].map((a) => Math.round(a.getBoundingClientRect().height / parseFloat(getComputedStyle(a).lineHeight || 26))) }; })()`);
}
{
    const { nodes } = await send("Accessibility.getFullAXTree");
    const roles = {};
    for (const n of nodes) { const r = n.role?.value; if (["table", "columnheader", "cell", "row"].includes(r) && !n.ignored) roles[r] = (roles[r] || 0) + 1; }
    const hiddenLabels = await evaluate(`[...document.querySelectorAll('article .cell-label')].every((s) => s.getAttribute('aria-hidden') === 'true')`);
    results.table = { width: 320, axRoles: roles, cellLabelsAriaHidden: hiddenLabels };
}

// Home on phones: positions of the Start here cards and header controls
for (const width of [320, 390]) {
    await load(pages.home, width, "light");
    results.layout[`home-${width}`] = await evaluate(`(() => { const y = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; };
        const rows = [...document.querySelectorAll('.start-row')].map((e) => Math.round(e.getBoundingClientRect().top + scrollY));
        const vis = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).display !== 'none' : null; };
        return { guideCardY: rows[0], trackerCardY: rows[1], themeCompactVisible: vis('.masthead-theme-compact'), themeWideVisible: vis('.masthead-theme-wide'),
            socialY: y('#nav-social'), themeY: y('.masthead-theme-compact'), navY: y('#nav-links'),
            sepVisible: [...document.querySelectorAll('.start-sep')].some((e) => getComputedStyle(e).display !== 'none') }; })()`);
}

// Tracker: back-to-contents links and 14px notes on phones
await load(pages.tracker, 390, "light");
results.layout["tracker-390"] = await evaluate(`({ backLinks: [...document.querySelectorAll('.toc-return a')].map((a) => a.getAttribute('href')),
    groups: document.querySelectorAll('.standards-table').length, noteFont: getComputedStyle(document.querySelector('.standards-table .small')).fontSize,
    ojFont: document.querySelector('.oj-tag') ? getComputedStyle(document.querySelector('.oj-tag')).fontSize : null,
    pageHeight: document.documentElement.scrollHeight })`);
results.shots.push(await shot("tracker-group-end-390-light", ".toc-return", 140));
await load(pages.cra, 390, "light");
results.shots.push(await (async () => {
    const clip = await evaluate(`(() => { const h = document.querySelector('#standards'); const r = h.getBoundingClientRect(); let e = h, b = r.bottom;
        for (let i = 0; i < 3 && e.nextElementSibling; i++) { e = e.nextElementSibling; b = e.getBoundingClientRect().bottom; }
        return { x: 0, y: r.top + scrollY - 8, width: document.documentElement.clientWidth, height: b - r.top + 16, scale: 1 }; })()`);
    const r = await send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
    const file = join(outDir, `${label}-cra-standards-390-light.png`);
    writeFileSync(file, Buffer.from(r.data, "base64"));
    return file;
})());
await load(pages.article, 390, "light");
results.shots.push(await shot("article-title-390-light", ".page-head h1", 10));
results.layout["article-title-390"] = await evaluate(`getComputedStyle(document.querySelector('.page-head h1')).textWrap`);

// Keyboard: first Tab stop on each page, then Enter on it
for (const [name, path] of Object.entries(pages)) {
    await load(path, 1440, "light");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await sleep(100);
    const first = await evaluate(`({ text: document.activeElement.textContent.trim(), href: document.activeElement.getAttribute('href'),
        visible: (() => { const r = document.activeElement.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; })() })`);
    if (name === "tracker") results.shots.push(await shot("skip-link-focus-1440-light"));
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await sleep(150);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await sleep(100);
    const next = await evaluate(`({ text: document.activeElement.textContent.trim().slice(0, 60), inMain: !!document.activeElement.closest('main') })`);
    results.focus.push({ page: name, first, afterEnterTab: next });
}
// Phone header reading order: Tab sequence through the masthead at 390
await load(pages.home, 390, "light");
const order = [];
for (let i = 0; i < 12; i++) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await sleep(40);
    order.push(await evaluate(`(() => { const a = document.activeElement; const r = a.getBoundingClientRect();
        return (a.getAttribute('aria-label') || a.textContent.trim()).slice(0, 30) + ' @y=' + Math.round(r.top + scrollY); })()`));
}
results.layout["phone-tab-order-390"] = order;

// Articles page: which two-line summaries are clamped (scroll height above client height)
for (const width of [390, 1440]) {
    await load(pages.posts, width, "light");
    results.layout[`clamped-summaries-${width}`] = await evaluate(`[...document.querySelectorAll('.article-entry')].filter((e) => {
        const d = e.querySelector('.article-entry-desc'); return d && d.scrollHeight > d.clientHeight + 1; })
        .map((e) => e.querySelector('.article-entry-title').textContent.trim())`);
}

writeFileSync(join(outDir, `${label}-checks.json`), JSON.stringify(results, null, 2));
const bad = results.overflow.filter((o) => o.overflow);
console.log(JSON.stringify({ overflowing: bad.map((o) => `${o.page}@${o.width}/${o.scheme}:${o.scrollWidth}`), contrast: results.contrast.map((c) => `${c.scheme} ${c.item}: ${c.ratio}`),
    focus: results.focus.map((f) => `${f.page}: ${f.first.text} -> ${f.afterEnterTab.text}`), table: results.table, layout: results.layout }, null, 1));
ws.close();
chrome.kill();
