// From stonefish: node scripts/scroll-header/firefox.mjs <firefox-binary> <base-url> <out-dir>
// Headless Firefox over WebDriver BiDi (driver adapted from scripts/site-style-release/firefox.mjs). Light and dark
// run in separate profiles. At 1440, 1024, 390 px and 200% zoom (720 CSS px at DPR 2) it compares the scroll header
// with the main bar (height, link and switch x positions, style), checks the hand-over point, Tab focus inside the
// scroll header, and saves a main-bar / scroll-header screenshot pair.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const [binary, base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const path = "/post/what_tools_do_the_ai_hackers_actually_run/";
const views = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["390", 390, 844, 1], ["zoom200", 720, 450, 2]];
const probe = `(() => {
    const m = document.querySelector(".site-masthead .masthead-nav"), f = document.querySelector(".floating-header");
    const vis = e => e && e.offsetParent !== null;
    const r = (e, top) => { const b = e.getBoundingClientRect(); return [+b.left.toFixed(1), +(b.top - top).toFixed(1), +b.width.toFixed(1)]; };
    const side = (root, box) => {
        const top = box.getBoundingClientRect().top, a = root.querySelector("a"), c = getComputedStyle(a), act = root.querySelector("a.active");
        const t = [...root.querySelectorAll(".masthead-theme-wide")].find(vis);
        return {h: box.getBoundingClientRect().height, bg: getComputedStyle(box).backgroundColor,
            font: [c.fontFamily.split(",")[0], c.fontWeight, c.fontSize, c.color].join(" "), marker: act && getComputedStyle(act).boxShadow,
            links: [...root.querySelectorAll("nav a")].map(x => r(x, top)), theme: t ? r(t, top) : null};
    };
    return {navTop: m.getBoundingClientRect().top + scrollY, main: side(m, m), floating: side(f, f), visible: f.classList.contains("is-visible"), overflow: document.documentElement.scrollWidth - innerWidth};
})()`;

async function run(theme) {
    const profile = mkdtempSync(join(tmpdir(), "ff-"));
    writeFileSync(join(profile, "user.js"), [
        `user_pref("layout.css.prefers-color-scheme.content-override", ${theme === "dark" ? 0 : 1});`,
        `user_pref("focusmanager.testmode", true);`,
        `user_pref("browser.shell.checkDefaultBrowser", false);`,
        `user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
        `user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);`,
        `user_pref("browser.aboutwelcome.enabled", false);`,
        `user_pref("network.dns.disablePrefetch", true);`,
    ].join("\n"));
    const port = theme === "dark" ? 9472 : 9471;
    const ff = spawn(binary, ["--headless", "--no-remote", "--profile", profile, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
    let ws;
    for (let i = 0; i < 100 && !ws; i++) {
        await wait(200);
        try {
            const sock = new WebSocket(`ws://127.0.0.1:${port}/session`);
            await new Promise((ok, fail) => { sock.onopen = ok; sock.onerror = fail; });
            ws = sock;
        } catch { /* not ready yet */ }
    }
    let id = 0;
    const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
    const send = (method, params = {}) => new Promise((ok, fail) => {
        const i = ++id;
        pending.set(i, d => d.type === "error" ? fail(Error(method + ": " + d.message)) : ok(d.result));
        ws.send(JSON.stringify({ id: i, method, params }));
    });
    const results = [];
    try {
        await send("session.new", { capabilities: {} });
        const { contexts } = await send("browsingContext.getTree", {});
        const context = contexts[0].context;
        const evaluate = async expression => (await send("script.evaluate", { expression, target: { context }, awaitPromise: true, resultOwnership: "none", serializationOptions: { maxObjectDepth: 6 } })).result;
        const plain = v => v.type === "object" ? Object.fromEntries(v.value.map(([k, x]) => [k, plain(x)])) : v.type === "array" ? v.value.map(plain) : v.value ?? null;
        const viewShot = async file => { const s = await send("browsingContext.captureScreenshot", { context }); writeFileSync(join(out, file), Buffer.from(s.data, "base64")); };
        const press = async key => send("input.performActions", { context, actions: [{ type: "key", id: "kb",
            actions: [{ type: "keyDown", value: key }, { type: "keyUp", value: key }] }] });
        for (const [label, width, height, dpr] of views) {
            await send("browsingContext.setViewport", { context, viewport: { width, height }, devicePixelRatio: dpr });
            await send("browsingContext.navigate", { context, url: base + path, wait: "complete" });
            await evaluate("document.fonts.ready.then(() => true)");
            await wait(300);
            const top = plain(await evaluate(probe)).navTop;
            const main = plain(await evaluate(probe)).main;
            await evaluate(`scrollTo(0, ${Math.floor(top) - 1})`); await wait(300);
            const hiddenBefore = !plain(await evaluate(probe)).visible;
            await viewShot(`${label}-${theme}-main.png`);
            await evaluate(`scrollTo(0, ${Math.ceil(top)})`); await wait(300);
            const shownAt = plain(await evaluate(probe)).visible;
            await evaluate(`scrollTo(0, ${Math.ceil(top) + 900})`); await wait(300);
            const s = plain(await evaluate(probe));
            await viewShot(`${label}-${theme}-scroll.png`);
            // Keyboard: focus the first scroll-header link without scrolling, then Tab to the next one
            await send("browsingContext.activate", { context });
            await evaluate(`document.querySelector(".floating-header .nav-links a").focus({preventScroll: true})`);
            await press("\uE004");
            await wait(200);
            const focus = plain(await evaluate(`(() => { const e = document.activeElement, c = getComputedStyle(e), f = document.querySelector(".floating-header");
                return {text: e.textContent.trim(), inHeader: f.contains(e), visible: f.classList.contains("is-visible"), outline: c.outlineColor + " " + c.outlineStyle + " " + c.outlineWidth + " " + c.outlineOffset, focusVisible: e.matches(":focus-visible")}; })()`));
            await viewShot(`${label}-${theme}-focus.png`);
            const same = ["h", "bg", "font", "marker", "links", "theme"].filter(k => JSON.stringify(main[k]) !== JSON.stringify(s.floating[k]));
            const row = { view: label, theme, ok: same.length === 0 && hiddenBefore && shownAt && s.overflow <= 0, differences: same, hiddenBefore, shownAt, main, floating: s.floating, focus };
            results.push(row);
            console.log(label, theme, row.ok ? "match" : "DIFF " + same.join(","), "h", main.h, s.floating.h, "handover", hiddenBefore, shownAt, "focus", focus.text, focus.inHeader, focus.outline);
        }
    } finally {
        ws.close();
        ff.kill();
        await wait(500);
        rmSync(profile, { recursive: true, force: true });
    }
    return results;
}
const results = [];
for (const theme of ["light", "dark"]) results.push(...await run(theme));
writeFileSync(join(out, "firefox-checks.json"), JSON.stringify(results, null, 1));
