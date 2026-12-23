// From stonefish: node scripts/x-follow/shoot.mjs <base-url> <out-dir>
// Headless Chromium over the CDP pipe (no extra packages). For the article, About and Contact pages, in light and
// dark, it screenshots the "Follow on X" card with some page around it at 1440 and 390 px (plus a focused state),
// and records checks at 320, 390, 768, 1440 and 1600 px: page overflow, card box, link target size, text contrast
// inside the card, layout shifts after load, and the focus ring. Results go to <out-dir>/checks.json.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const pages = { article: "/post/what_tools_do_the_ai_hackers_actually_run/", about: "/about/", contact: "/contact/" };
const profile = mkdtempSync(join(tmpdir(), "xf-chrome-"));
const chrome = spawn("chromium", ["--headless=new", "--hide-scrollbars", "--no-first-run", "--user-data-dir=" + profile,
    "--remote-debugging-pipe", "--disable-background-networking", "--disable-component-update", "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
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
const send = (method, params = {}) => new Promise((ok, fail) => {
    const id = ++seq;
    const t = setTimeout(() => fail(Error("Timeout " + method)), 20000);
    pending.set(id, msg => { clearTimeout(t); pending.delete(id); msg.error ? fail(Error(method + ": " + msg.error.message)) : ok(msg.result); });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
});
const run = async (fn, ...args) => {
    const r = await send("Runtime.evaluate", { expression: "(" + fn + ")(..." + JSON.stringify(args) + ")", returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description);
    return r.result.value;
};

function inspect() {
    const css = e => getComputedStyle(e);
    const lum = c => c.match(/[\d.]+/g).slice(0, 3).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        .reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    const ratio = (a, b) => { const [l, h] = [lum(a), lum(b)].sort((x, y) => x - y); return +((h + .05) / (l + .05)).toFixed(2); };
    const bgOf = e => { while (e && css(e).backgroundColor === "rgba(0, 0, 0, 0)") e = e.parentElement; return e ? css(e).backgroundColor : "rgb(255,255,255)"; };
    const card = document.querySelector(".follow-x"), link = card?.querySelector("a");
    if (!card) return { card: null };
    const r = card.getBoundingClientRect(), lr = link.getBoundingClientRect();
    const text = [...card.querySelectorAll("*")].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()))
        .map(e => ({ el: e.className.baseVal ?? e.className, font: css(e).fontFamily.split(",")[0] + " " + css(e).fontWeight + " " + css(e).fontSize,
            color: css(e).color, bg: bgOf(e), ratio: ratio(css(e).color, bgOf(e)), wraps: Math.round(e.getBoundingClientRect().height / parseFloat(css(e).lineHeight || 20)) }));
    const svg = card.querySelector("svg");
    return {
        innerWidth, overflow: document.documentElement.scrollWidth - innerWidth,
        card: { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height), bg: css(card.firstElementChild).backgroundColor,
            border: css(card.firstElementChild).border, right: Math.round(r.right) },
        target: { w: Math.round(lr.width), h: Math.round(lr.height), href: link.href, rel: link.rel, text: link.innerText.replace(/\s+/g, " ").trim() },
        logo: svg ? { w: Math.round(svg.getBoundingClientRect().width), h: Math.round(svg.getBoundingClientRect().height), fill: css(svg).fill,
            ratio: ratio(css(svg).fill.startsWith("rgb") ? css(svg).fill : css(svg).color, bgOf(svg)) } : null,
        text, shifts: (window.__shifts || []).filter(s => s.top > r.top + scrollY - 400),
        clipped: [...card.querySelectorAll("*")].filter(e => e.scrollWidth > e.clientWidth + 1 && css(e).overflow !== "visible").length,
    };
}

const results = [];
try {
    const { targetInfos } = await send("Target.getTargets");
    ({ sessionId } = await send("Target.attachToTarget", { targetId: targetInfos.find(t => t.type === "page").targetId, flatten: true }));
    await send("Page.enable");
    await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__shifts=[];new PerformanceObserver(l=>{for(const e of l.getEntries())for(const s of e.sources||[])window.__shifts.push({value:e.value,top:s.currentRect.y,node:s.node?.className})}).observe({type:"layout-shift",buffered:true});` });
    for (const theme of ["light", "dark"]) {
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] });
        for (const [name, path] of Object.entries(pages)) {
            for (const width of [1440, 390, 320, 768, 1600]) {
                await send("Emulation.setDeviceMetricsOverride", { width, height: width < 800 ? 844 : 960, deviceScaleFactor: width === 390 ? 2 : 1, mobile: false });
                await send("Page.navigate", { url: base + path });
                for (let i = 0; i < 200; i++) { await wait(50); if (await run(u => location.href === u && document.readyState === "complete", base + path)) break; }
                await run(async () => { await document.fonts.ready; document.querySelector(".follow-x")?.scrollIntoView({ block: "center" }); await new Promise(r => setTimeout(r, 300)); });
                const m = await run(inspect);
                results.push({ theme, name, width, ...m });
                console.log(theme, name, width, "overflow", m.overflow, "card", JSON.stringify(m.card), "target", m.target && `${m.target.w}x${m.target.h}`,
                    "minRatio", Math.min(...(m.text || []).map(t => t.ratio)), "logo", m.logo?.ratio, "shifts", m.shifts?.length);
                if (width !== 1440 && width !== 390) continue;
                const clip = await run(w => {
                    const c = document.querySelector(".follow-x").getBoundingClientRect(), m = document.querySelector("#content").getBoundingClientRect();
                    const x = w > 800 ? Math.max(0, m.x) : 0, width = w > 800 ? m.width : innerWidth;
                    return { x, y: c.top + scrollY - 140, width, height: c.height + 220, scale: 1 };
                }, width);
                const shot = async suffix => {
                    const { data } = await send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
                    writeFileSync(join(out, `${name}-${theme}-${width}${suffix}.png`), Buffer.from(data, "base64"));
                };
                await shot("");
                // Keyboard focus: one Tab press makes focus-visible apply, then focus moves to the follow link.
                await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
                await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
                const focus = await run(() => { const a = document.querySelector(".follow-x a"); a.focus(); const c = getComputedStyle(a);
                    return { visible: a.matches(":focus-visible"), outline: c.outlineColor + " " + c.outlineWidth + " " + c.outlineStyle, shadow: c.boxShadow }; });
                results.at(-1).focus = focus;
                await shot("-focus");
            }
        }
    }
} finally {
    chrome.kill();
    await wait(300);
    rmSync(profile, { recursive: true, force: true });
}
writeFileSync(join(out, "checks.json"), JSON.stringify(results, null, 1));
