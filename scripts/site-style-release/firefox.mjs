// From stonefish: node scripts/site-style-release/firefox.mjs <firefox-binary> <base-url> <out-dir>
// Drives a headless Firefox over WebDriver BiDi (no extra packages). Light and dark run in separate profiles that
// override prefers-color-scheme. For each review page at 1440 and 390 px, and at 200% zoom of a 1440 px window
// (720 CSS px at device pixel ratio 2), it saves a viewport and a full-page screenshot and records layout checks.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const [binary, base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const pages = {home: "/", articles: "/post/", article: "/post/what_tools_do_the_ai_hackers_actually_run/",
    profiles: "/post/attacker_profiles_for_the_ai_security_series/", ai: "/categories/ai-security/", guide: "/cra/",
    tracker: "/cra/standards/", about: "/about/", contact: "/contact/"};
const views = [["1440", 1440, 960, 1], ["390", 390, 844, 1], ["zoom200", 720, 480, 2]];
const inspect = `(() => {
    const all = s => [...document.querySelectorAll(s)];
    const css = e => getComputedStyle(e);
    const family = s => { const e = document.querySelector(s); return e ? css(e).fontFamily : null; };
    const fp = document.querySelector(".masthead-fingerprint");
    const box = fp?.getBoundingClientRect();
    const collisions = [];
    if (box && box.width) for (const e of all(".masthead-text, .masthead-utility, #home-image")) {
        const r = e.getBoundingClientRect();
        if (r.width && r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom) collisions.push(e.className || e.id);
    }
    return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        height: document.documentElement.scrollHeight,
        innerWidth, dpr: devicePixelRatio,
        fonts: [...document.fonts].filter(f => f.status === "loaded").map(f => f.family + " " + f.weight + " " + f.style),
        fontErrors: [...document.fonts].filter(f => f.status === "error").length,
        body: family("main p"), h1: family("main h1"), time: family("main time"), topic: family(".article-topics a"),
        standard: family(".standard-id"), tool: family(".tool-name"),
        fingerprint: fp ? {display: css(fp).display, mask: css(fp).maskImage, width: Math.round(box.width), height: Math.round(box.height), collisions} : null,
        tocDisclosure: !!document.querySelector(".toc-panel details"),
        menuRows: new Set(all("#nav-links a").map(a => Math.round(a.getBoundingClientRect().top))).size,
        clipped: all("main p, main li, main td, main th, main h1, main h2").filter(e => e.scrollWidth > e.clientWidth + 1 && css(e).overflowX !== "visible").length,
        wideElements: all("main *").filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.localName + "." + e.className).slice(0, 5),
        articleWidth: document.querySelector("article > p")?.getBoundingClientRect().width ?? null,
        bg: css(document.body).backgroundColor,
    };
})()`;

async function run(theme) {
    const profile = mkdtempSync(join(tmpdir(), "ff-"));
    writeFileSync(join(profile, "user.js"), [
        `user_pref("layout.css.prefers-color-scheme.content-override", ${theme === "dark" ? 0 : 1});`,
        `user_pref("ui.prefersReducedMotion", 1);`,
        // Headless windows never hold system focus; test mode lets :focus-visible match as in a focused window.
        `user_pref("focusmanager.testmode", true);`,
        `user_pref("browser.shell.checkDefaultBrowser", false);`,
        `user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
        `user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);`,
        `user_pref("browser.aboutwelcome.enabled", false);`,
        `user_pref("network.dns.disablePrefetch", true);`,
    ].join("\n"));
    const port = theme === "dark" ? 9462 : 9461;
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
        for (const [name, path] of Object.entries(pages).filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))) {
            for (const [label, width, height, dpr] of views) {
                await send("browsingContext.setViewport", { context, viewport: { width, height }, devicePixelRatio: dpr });
                await send("browsingContext.navigate", { context, url: base + path, wait: "complete" });
                await evaluate("document.fonts.ready.then(() => true)");
                await wait(250);
                const m = plain(await evaluate(inspect));
                const file = `${name}-${theme}-${label}`;
                const shot = await send("browsingContext.captureScreenshot", { context });
                writeFileSync(join(out, file + ".png"), Buffer.from(shot.data, "base64"));
                if (label !== "zoom200") {
                    const full = await send("browsingContext.captureScreenshot", { context, origin: "document",
                        clip: { type: "box", x: 0, y: 0, width, height: m.height } });
                    writeFileSync(join(out, file + "-full.png"), Buffer.from(full.data, "base64"));
                }
                results.push({ name, theme, view: label, ...m });
                console.log(file, "overflow", m.overflow, "fonts", m.fonts.length, "errors", m.fontErrors, "menuRows", m.menuRows,
                    "fingerprint", m.fingerprint && `${m.fingerprint.width}x${m.fingerprint.height} ${m.fingerprint.collisions.join(",")}`,
                    "wide", m.wideElements.join(" "));
            }
        }
        // Keyboard: the skip link is the first stop, focus shows the cream stroke with the navy edge, and the arrow keys
        // move the header theme slider. Runs once per theme.
        const press = async key => send("input.performActions", { context, actions: [{ type: "key", id: "kb",
            actions: [{ type: "keyDown", value: key }, { type: "keyUp", value: key }] }] });
        await send("browsingContext.setViewport", { context, viewport: { width: 1440, height: 960 }, devicePixelRatio: 1 });
        await send("browsingContext.navigate", { context, url: base + pages.article, wait: "complete" });
        await send("browsingContext.activate", { context });
        await press("\uE004");
        const focus = [];
        for (let i = 0; i < 14; i++) {
            focus.push(plain(await evaluate(`(() => { const e = document.activeElement, c = getComputedStyle(e);
                return {el: e.localName + "." + e.className, text: e.textContent.trim().slice(0, 24), outline: c.outlineColor + " " + c.outlineStyle + " " + c.outlineWidth, shadow: c.boxShadow, visible: e.matches(":focus-visible"), hasFocus: document.hasFocus()}; })()`)));
            if (focus.at(-1).el.includes("masthead-theme") || focus.at(-1).el.startsWith("button")) break;
            await press("\uE004");
        }
        const keys = [];
        for (let i = 0; i < 3; i++) {
            await press("\uE014");
            keys.push(plain(await evaluate(`[document.activeElement.dataset.themeChoice, document.documentElement.dataset.theme || "auto"].join(" ")`)));
        }
        results.push({ name: "keyboard", theme, focus, keys });
        console.log("keyboard", theme, JSON.stringify(focus.slice(0, 2)), "...", focus.length, "stops to the slider; arrows", keys.join(", "));
    } finally {
        ws.close();
        ff.kill();
        await wait(500);
        rmSync(profile, { recursive: true, force: true });
    }
    return results;
}
const themes = (process.env.THEMES ?? "light,dark").split(",");
const results = [];
for (const theme of themes) results.push(...await run(theme));
writeFileSync(join(out, "firefox-checks.json"), JSON.stringify(results, null, 1));
