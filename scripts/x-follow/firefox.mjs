// From stonefish: node scripts/x-follow/firefox.mjs <firefox-binary> <base-url> <out-dir>
// Headless Firefox over WebDriver BiDi (no extra packages), light and dark in separate profiles. For the article,
// About and Contact pages at 320, 390, 1440 and 1600 px it records page overflow, the card and link box, fonts and
// the focus style of the follow link, and saves a screenshot of the card area at 1440 and 390 px.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const [binary, base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const pages = { article: "/post/what_tools_do_the_ai_hackers_actually_run/", about: "/about/", contact: "/contact/" };
const inspect = `(() => {
    const c = document.querySelector(".follow-x"), a = c.querySelector("a"), r = c.getBoundingClientRect(), l = a.getBoundingClientRect();
    const css = s => getComputedStyle(c.querySelector(s));
    document.documentElement.scrollTop = r.top + scrollY - 200;
    return { overflow: document.documentElement.scrollWidth - innerWidth, card: [Math.round(r.x), Math.round(r.width), Math.round(r.height)],
        target: [Math.round(l.width), Math.round(l.height)], bg: getComputedStyle(a).backgroundColor,
        handle: css(".follow-x-handle").fontFamily.split(",")[0], title: css(".follow-x-title").fontFamily.split(",")[0],
        underline: css(".follow-x-title").textDecorationLine,
        fontErrors: [...document.fonts].filter(f => f.status === "error").length };
})()`;
async function run(theme) {
    const profile = mkdtempSync(join(tmpdir(), "ff-"));
    writeFileSync(join(profile, "user.js"), [`user_pref("layout.css.prefers-color-scheme.content-override", ${theme === "dark" ? 0 : 1});`,
        `user_pref("ui.prefersReducedMotion", 1);`, `user_pref("focusmanager.testmode", true);`,
        `user_pref("browser.shell.checkDefaultBrowser", false);`, `user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
        `user_pref("browser.aboutwelcome.enabled", false);`].join("\n"));
    const port = theme === "dark" ? 9472 : 9471;
    const ff = spawn(binary, ["--headless", "--no-remote", "--profile", profile, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
    let ws;
    for (let i = 0; i < 100 && !ws; i++) {
        await wait(200);
        try { const s = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((ok, fail) => { s.onopen = ok; s.onerror = fail; }); ws = s; } catch { }
    }
    let id = 0;
    const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
    const send = (method, params = {}) => new Promise((ok, fail) => { const i = ++id;
        pending.set(i, d => d.type === "error" ? fail(Error(method + ": " + d.message)) : ok(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
    const results = [];
    try {
        await send("session.new", { capabilities: {} });
        const context = (await send("browsingContext.getTree", {})).contexts[0].context;
        const evaluate = async e => (await send("script.evaluate", { expression: e, target: { context }, awaitPromise: true, resultOwnership: "none" })).result;
        const plain = v => v.type === "object" ? Object.fromEntries(v.value.map(([k, x]) => [k, plain(x)])) : v.type === "array" ? v.value.map(plain) : v.value ?? null;
        const press = key => send("input.performActions", { context, actions: [{ type: "key", id: "kb", actions: [{ type: "keyDown", value: key }, { type: "keyUp", value: key }] }] });
        for (const [name, path] of Object.entries(pages)) for (const width of [1440, 390, 320, 1600]) {
            await send("browsingContext.setViewport", { context, viewport: { width, height: width < 800 ? 844 : 960 }, devicePixelRatio: 1 });
            await send("browsingContext.navigate", { context, url: base + path, wait: "complete" });
            await evaluate("document.fonts.ready.then(() => true)");
            await wait(200);
            const m = plain(await evaluate(inspect));
            if (width === 1440 || width === 390) {
                const box = plain(await evaluate(`(() => { const r = document.querySelector(".follow-x").getBoundingClientRect(), c = document.querySelector("#content").getBoundingClientRect();
                    return [${width} > 800 ? c.x : 0, r.top + scrollY - 140, ${width} > 800 ? c.width : innerWidth, r.height + 220]; })()`));
                const clip = { type: "box", x: box[0], y: box[1], width: box[2], height: box[3] };
                writeFileSync(join(out, `${name}-${theme}-${width}.png`), Buffer.from((await send("browsingContext.captureScreenshot", { context, origin: "document", clip })).data, "base64"));
                // Real Tab presses from the link before the card, so focus-visible applies as for a keyboard user
                await send("browsingContext.activate", { context });
                await evaluate(`(() => { const l = [...document.querySelectorAll("a[href], button, summary")].filter(e => e.checkVisibility()),
                    i = l.indexOf(document.querySelector(".follow-x a")); l[i - 1].focus({ preventScroll: true }); return i; })()`);
                await press("\uE004");
                m.focus = plain(await evaluate(`(() => { const a = document.querySelector(".follow-x a"); const c = getComputedStyle(a);
                    if (document.activeElement !== a) return { visible: "not focused: " + document.activeElement.className };
                    return { visible: a.matches(":focus-visible"), outline: c.outlineColor + " " + c.outlineWidth + " " + c.outlineStyle, shadow: c.boxShadow }; })()`));
                writeFileSync(join(out, `${name}-${theme}-${width}-focus.png`), Buffer.from((await send("browsingContext.captureScreenshot", { context, origin: "document", clip })).data, "base64"));
            }
            results.push({ theme, name, width, ...m });
            console.log(theme, name, width, JSON.stringify(m));
        }
    } finally { ws.close(); ff.kill(); await wait(500); rmSync(profile, { recursive: true, force: true }); }
    return results;
}
const results = [];
for (const theme of ["light", "dark"]) results.push(...await run(theme));
writeFileSync(join(out, "firefox-checks.json"), JSON.stringify(results, null, 1));
