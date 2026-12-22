// From the repository root, run node scripts/post-topics/preview.mjs http://127.0.0.1:4427
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const base = new URL(process.argv[2]).origin;
assert.equal(new URL(base).hostname, "127.0.0.1");
const out = resolve("report/post-topics");
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(out + "/.chrome-");
const chrome = spawn("chromium", ["--headless=new", "--hide-scrollbars", "--no-first-run",
    "--user-data-dir=" + profile, "--remote-debugging-pipe", "--force-device-scale-factor=1",
    "--disable-background-networking", "--disable-component-update", "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const closed = once(chrome, "exit");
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
function send(method, params = {}) {
    return new Promise((ok, fail) => {
        const id = ++seq;
        const timeout = setTimeout(() => fail(Error("Timeout " + method)), 15000);
        pending.set(id, msg => {
            clearTimeout(timeout);
            pending.delete(id);
            if (msg.error) fail(Error(method + ": " + msg.error.message));
            else ok(msg.result);
        });
        chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });
}
async function run(fn, ...args) {
    const expression = "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")";
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || "Evaluation failed");
    return result.result.value;
}
async function loaded(path) {
    for (let i = 0; i < 100; i++) {
        await wait(50);
        if (await run(url => location.href === url && document.readyState === "complete", base + path)) {
            await run(async () => { await document.fonts.ready; await document.querySelector("#home-image").decode(); });
            return;
        }
    }
    throw Error("Load failed " + path);
}
async function key(key, windowsVirtualKeyCode) {
    for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode });
    }
}
async function shot(name, full = false) {
    const clip = full ? await run(() => ({ x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight, scale: 1 })) : undefined;
    const { data } = await send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: full });
    writeFileSync(out + "/" + name + ".png", Buffer.from(data, "base64"));
}
function inspect(focused) {
    const links = [...document.querySelectorAll(".article-topics a")];
    const element = focused ? document.activeElement : links[0];
    const style = getComputedStyle(element);
    const bg = getComputedStyle(document.body).backgroundColor;
    const rect = element.getBoundingClientRect();
    const top = document.querySelector(".floating-header.is-visible")?.getBoundingClientRect().bottom || 0;
    const lum = rgb => rgb.match(/\d+/g).map(v => v / 255)
        .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = color => {
        const [lighter, darker] = [lum(color), lum(bg)].sort((a, b) => b - a);
        return (lighter + 0.05) / (darker + 0.05);
    };
    const issues = links.filter(a => {
        const r = a.getBoundingClientRect();
        return r.left < 4 || r.right > innerWidth - 4 || r.width < 24 || r.height < 24 ||
            r.height > 25 || !getComputedStyle(a).textDecorationLine.includes("underline") ||
            contrast(getComputedStyle(a).color) < 4.5;
    }).map(a => a.textContent);
    return { width: innerWidth, overflow: document.documentElement.scrollWidth - innerWidth, links: links.length,
        issues, color: style.color, bg, ratio: contrast(style.color), size: style.fontSize,
        index: links.indexOf(element), path: element.pathname, outline: style.outline,
        focus: element.matches(":focus-visible") && rect.top >= top + 4 && rect.bottom <= innerHeight - 4,
        outlineRatio: contrast(style.outlineColor) };
}
const pages = { post: "/post/en_40000_1_2_approved/", articles: "/post/", standards: "/categories/standards/",
    ai: "/categories/ai-security/", home: "/" };
const results = [];
try {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
    await send("Page.enable");
    for (const [width, height] of [[1440, 960], [390, 844]]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 576 });
        for (const theme of ["light", "dark"]) {
            await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme },
                { name: "prefers-reduced-motion", value: "reduce" }] });
            await send("Page.navigate", { url: base + "/categories/" });
            await loaded("/categories/");
            assert.equal(await run(() => document.documentElement.scrollWidth), width);
            assert.equal(await run(() => document.querySelectorAll("main li a").length), 8);
            await shot(["topics", theme, width].join("-"), true);
            for (const [name, path] of Object.entries(pages)) {
                const label = [name, theme, width].join("-");
                await send("Page.navigate", { url: base + path });
                await loaded(path);
                const normal = await run(inspect, false);
                assert.equal(normal.bg, theme === "light" ? "rgb(247, 245, 240)" : "rgb(23, 25, 28)");
                assert.equal(normal.width, width);
                assert.equal(normal.overflow, 0);
                assert.deepEqual(normal.issues, []);
                assert.ok(normal.links > 0);
                await shot(label, name === "home" || name === "ai");
                if (name === "articles") await shot("full-" + label, true);
                // Reach both topics of the first entry via the site's skip link.
                await key("Tab", 9);
                assert.ok(await run(() => document.activeElement.matches(".skip-link")));
                await key("Enter", 13);
                for (let i = 0; i < 12; i++) {
                    await key("Tab", 9);
                    if (await run(() => document.activeElement.matches(".article-topics a"))) break;
                }
                for (let index = 0; index < 2; index++) {
                    if (index) await key("Tab", 9);
                    await wait(80);
                    const focused = await run(inspect, true);
                    assert.equal(focused.index, index, label);
                    assert.ok(focused.focus && focused.ratio >= 4.5 && focused.outlineRatio >= 3, JSON.stringify(focused));
                    assert.match(focused.outline, /2px solid/);
                    results.push({ label, normal, focused });
                    if (index && name === "post") await shot("focus-" + label);
                    if (index) {
                        await key("Enter", 13);
                        await loaded(focused.path);
                        assert.ok(await run(() => document.querySelectorAll("main .article-entry").length));
                    }
                }
                console.log(label, normal.links, "links,", normal.ratio.toFixed(2), "contrast, keyboard passed");
            }
        }
    }
    writeFileSync(out + "/browser.json", JSON.stringify(results, null, 2) + "\n");
} finally {
    sessionId = undefined;
    await send("Browser.close").catch(() => chrome.kill());
    await closed;
    await wait(300);
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
