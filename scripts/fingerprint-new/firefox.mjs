// Headless WebDriver BiDi adapter, following scripts/site-style-release/firefox.mjs.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

export async function launchFirefox(binary, theme, url, devicePixelRatio = 1, preload) {
    const profile = mkdtempSync(join(tmpdir(), "ff-"));
    writeFileSync(join(profile, "user.js"), [
        `user_pref("layout.css.prefers-color-scheme.content-override", ${theme === "dark" ? 0 : 1});`,
        `user_pref("ui.prefersReducedMotion", 1);`,
        `user_pref("browser.shell.checkDefaultBrowser", false);`,
        `user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
        `user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);`,
    ].join("\n"));
    const port = 9475;
    const ff = spawn(binary, ["--headless", "--no-remote", "--profile", profile, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
    let ws;
    async function close() {
        ws?.close();
        ff.kill();
        await wait(350);
        rmSync(profile, { recursive: true, force: true });
    }
    for (let i = 0; i < 100 && !ws; i++) {
        await wait(200);
        try {
            const sock = new WebSocket(`ws://127.0.0.1:${port}/session`);
            await new Promise((ok, fail) => { sock.onopen = ok; sock.onerror = fail; });
            ws = sock;
        } catch { /* not ready yet */ }
    }
    if (!ws) {
        await close();
        throw Error("Firefox did not start");
    }
    let id = 0;
    const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
    const send = (method, params = {}) => new Promise((ok, fail) => {
        const i = ++id;
        pending.set(i, d => d.type === "error" ? fail(Error(method + ": " + d.message)) : ok(d.result));
        ws.send(JSON.stringify({ id: i, method, params }));
    });
    try {
        await send("session.new", { capabilities: {} });
        const { contexts } = await send("browsingContext.getTree", {});
        const context = contexts[0].context;
        async function evaluate(expression) {
            const response = await send("script.evaluate", { expression: `JSON.stringify(${expression})`,
                target: { context }, awaitPromise: true, resultOwnership: "none" });
            if (response.type === "exception") throw Error(response.exceptionDetails.text);
            return JSON.parse(response.result.value ?? "null");
        }
        const resize = width => send("browsingContext.setViewport", { context, viewport: { width, height: 900 }, devicePixelRatio });
        if (preload) await send("script.addPreloadScript", { functionDeclaration: preload.toString() });
        await resize(320);
        await send("browsingContext.navigate", { context, url, wait: "complete" });
        await send("script.evaluate", { expression: "document.fonts.ready.then(() => true)", target: { context }, awaitPromise: true });
        return { evaluate, resize, close, sleep: wait,
            shot: clip => send("browsingContext.captureScreenshot", { context, origin: "document", clip: { type: "box", ...clip } }) };
    } catch (error) {
        await close();
        throw error;
    }
}
