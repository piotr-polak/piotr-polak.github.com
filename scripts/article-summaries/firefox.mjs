// From stonefish: node scripts/article-summaries/firefox.mjs <firefox-binary> [base-url]
// Headless Firefox over WebDriver BiDi: home page and two articles at 1440, 1024 and 390 px, light and dark.
// Saves home screenshots and firefox.json (same measurements as capture.mjs) to report/article-summaries/firefox/.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { measure } from "./measure.mjs";

const [binary, baseArg] = process.argv.slice(2);
const base = (baseArg || "http://127.0.0.1:4482").replace(/\/$/, "");
const out = "report/article-summaries/firefox";
mkdirSync(out, { recursive: true });
const pages = { home: "/", "cra-overview": "/post/cra_overview/", "attacker-profiles": "/post/attacker_profiles_for_the_ai_security_series/" };
const views = [[1440, 900], [1024, 768], [390, 844]];
const results = {};
for (const theme of ["light", "dark"]) {
    const profile = mkdtempSync(join(tmpdir(), "ff-"));
    writeFileSync(join(profile, "user.js"), [`user_pref("layout.css.prefers-color-scheme.content-override", ${theme === "dark" ? 0 : 1});`,
        `user_pref("browser.shell.checkDefaultBrowser", false);`, `user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
        `user_pref("browser.aboutwelcome.enabled", false);`].join("\n"));
    const port = theme === "dark" ? 9472 : 9471;
    const ff = spawn(binary, ["--headless", "--no-remote", "--profile", profile, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
    let ws;
    for (let i = 0; i < 100 && !ws; i++) {
        await wait(200);
        try { const s = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((ok, fail) => { s.onopen = ok; s.onerror = fail; }); ws = s; } catch { /* not ready */ }
    }
    let id = 0;
    const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
    const send = (method, params = {}) => new Promise((ok, fail) => { const i = ++id; pending.set(i, d => d.type === "error" ? fail(Error(method + ": " + d.message)) : ok(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
    try {
        await send("session.new", { capabilities: {} });
        const context = (await send("browsingContext.getTree", {})).contexts[0].context;
        const plain = v => v.type === "object" ? Object.fromEntries(v.value.map(([k, x]) => [k, plain(x)])) : v.type === "array" ? v.value.map(plain) : v.value ?? null;
        const evaluate = async e => plain((await send("script.evaluate", { expression: e, target: { context }, awaitPromise: true, resultOwnership: "none", serializationOptions: { maxObjectDepth: 6 } })).result);
        for (const [name, path] of Object.entries(pages)) for (const [w, h] of views) {
            await send("browsingContext.setViewport", { context, viewport: { width: w, height: h } });
            await send("browsingContext.navigate", { context, url: base + path, wait: "complete" });
            await evaluate("document.fonts.ready.then(() => true)");
            await wait(250);
            const m = await evaluate(measure);
            const key = `${name}-${w}-${theme}`;
            results[key] = m;
            if (name === "home") {
                const shot = await send("browsingContext.captureScreenshot", { context, origin: "document", clip: { type: "box", x: 0, y: 0, width: w, height: m.height } });
                writeFileSync(join(out, key + "-full.png"), Buffer.from(shot.data, "base64"));
            }
            const list = name === "home" ? m.home : m.readNext;
            console.log(key.padEnd(30), "h", m.height, "overflow", m.overflow, name === "home" ? `third@${m.home[2].top}` : "",
                "lines", list.map(e => `${e.lines}/${e.fullLines}`).join(" "), "contrast", [...new Set(list.map(e => e.contrast))].join(","), list[0].family, list[0].size, "wide", m.wide.join(" "));
        }
    } finally { ws.close(); ff.kill(); await wait(500); rmSync(profile, { recursive: true, force: true }); }
}
writeFileSync(join(out, "firefox.json"), JSON.stringify(results, null, 1));
