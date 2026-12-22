// From stonefish: node scripts/article-summaries/capture.mjs <before|after> [base-url]
// Headless Chromium: home page and the Read next block of two articles at 1440, 1024 and 390 px, light and dark.
// Saves screenshots to report/article-summaries/<label>/ and layout measurements to measure.json there.
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";
import { measure } from "./measure.mjs";

const label = process.argv[2];
const base = (process.argv[3] || "http://127.0.0.1:4482").replace(/\/$/, "");
const out = `report/article-summaries/${label}`;
mkdirSync(out, { recursive: true });
const views = [[1440, 900], [1024, 768], [390, 844]];
const articles = { "cra-overview": "/post/cra_overview/", "attacker-profiles": "/post/attacker_profiles_for_the_ai_security_series/" };

const page = await launch(9347);
const results = {};
for (const scheme of ["light", "dark"]) for (const [w, h] of views) {
    const key = `${w}-${scheme}`;
    await page.setView(w, h, scheme);
    await page.go(base + "/");
    results[`home-${key}`] = await page.evaluate(measure);
    const { data } = await page.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${out}/home-${key}-viewport.png`, Buffer.from(data, "base64"));
    await page.fullShot(w, h, scheme, `${out}/home-${key}-full.png`);
    for (const [name, path] of Object.entries(articles)) {
        await page.go(base + path);
        const m = await page.evaluate(measure);
        results[`${name}-${key}`] = m;
        const r = await page.evaluate(`(() => { const r = document.querySelector(".read-next").getBoundingClientRect(); return { y: r.top + scrollY, h: r.height }; })()`);
        await page.setView(w, Math.ceil(m.height), scheme);
        await page.sleep(250);
        const { data } = await page.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: Math.max(0, r.y - 24), width: w, height: r.h + 48, scale: 1 }, captureBeyondViewport: true });
        writeFileSync(`${out}/read-next-${name}-${key}.png`, Buffer.from(data, "base64"));
        await page.setView(w, h, scheme);
    }
}
await page.close();
writeFileSync(`${out}/measure.json`, JSON.stringify(results, null, 1));
for (const [k, v] of Object.entries(results)) {
    const list = k.startsWith("home") ? v.home : v.readNext;
    const third = v.home[2]?.top;
    console.log(k.padEnd(32), "h", v.height, "overflow", v.overflow, k.startsWith("home") ? `third@${third} ${third < v.innerHeight ? "on" : "below"} first screen` : "",
        "lines", list.map(e => e.desc === null ? "-" : `${e.lines}/${e.fullLines}`).join(" "), "contrast", [...new Set(list.map(e => e.contrast).filter(Boolean))].join(","));
}
