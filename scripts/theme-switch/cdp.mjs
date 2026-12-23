// Minimal headless Chromium driver over CDP (WebSocket), copied from scripts/scroll-header/cdp.mjs;
// adds page.errors: console errors, uncaught exceptions and failed requests seen since launch.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function launch(port = 9345) {
    const prof = mkdtempSync(join(tmpdir(), "cdp-"));
    const chrome = spawn("chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
        "--force-device-scale-factor=1", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "about:blank"], { stdio: "ignore" });
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let ver;
    for (let i = 0; i < 50 && !ver; i++) { await sleep(200); ver = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null); }
    const ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0; const pend = new Map();
    const errors = [];
    ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); return; }
        if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push("console: " + d.params.args.map((a) => a.value ?? a.description).join(" "));
        if (d.method === "Runtime.exceptionThrown") errors.push("exception: " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
        if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push("log: " + d.params.entry.text + " " + (d.params.entry.url || ""));
    };
    const raw = (method, params = {}, sessionId) => new Promise((r, j) => { const i = ++id; pend.set(i, (d) => d.error ? j(new Error(method + ": " + d.error.message)) : r(d.result)); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const { targetId } = await raw("Target.createTarget", { url: "about:blank" });
    const { sessionId: S } = await raw("Target.attachToTarget", { targetId, flatten: true });
    const send = (m, p) => raw(m, p, S);
    await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
    const evaluate = async (expression) => {
        const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval failed");
        return r.result.value;
    };
    const page = {
        send, evaluate, sleep, errors,
        async setView(width, height, scheme) {
            await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
            await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
        },
        async go(url) {
            await send("Page.navigate", { url });
            for (let i = 0; i < 150; i++) {
                await sleep(100);
                if (await evaluate(`document.readyState === "complete" && location.href !== "about:blank"`)) break;
            }
            await evaluate(`document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))))`);
            await sleep(300);
        },
        // Full-page screenshot: grow the viewport to the document height, then restore it
        async fullShot(width, height, scheme, path) {
            const h = await evaluate(`Math.ceil(document.documentElement.scrollHeight)`);
            await page.setView(width, Math.max(h, height), scheme);
            await sleep(250);
            const h2 = await evaluate(`Math.ceil(document.documentElement.scrollHeight)`);
            const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width, height: h2, scale: 1 }, captureBeyondViewport: true });
            (await import("node:fs")).writeFileSync(path, Buffer.from(data, "base64"));
            await page.setView(width, height, scheme);
            return h2;
        },
        async key(key, code, keyCode, modifiers = 0) {
            await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode, modifiers });
            await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode, modifiers });
        },
        async close() { ws.close(); chrome.kill(); await sleep(300); rmSync(prof, { recursive: true, force: true }); },
    };
    return page;
}
