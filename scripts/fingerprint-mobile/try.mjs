// Inject candidate CSS into the preview and save header screenshots.
// Run from the worktree root: node scripts/fingerprint-mobile/try.mjs URL OUTDIR CSSFILE|- 320,390 [light|dark]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { launch } from "../site-style-release/cdp.mjs";
const [url, out, cssFile, list = "320,360,390,430,600,767", theme = "dark"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const css = cssFile && cssFile !== "-" ? readFileSync(cssFile, "utf8") : "";
const page = await launch(9392);
await page.setView(390, 900, theme);
await page.go(url);
await page.evaluate(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.append(s); })()`);
for (const w of list.split(",").map(Number)) {
    await page.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 2, mobile: w < 768 });
    await page.sleep(250);
    const h = await page.evaluate(`Math.ceil(document.querySelector('.masthead-nav').getBoundingClientRect().bottom + 8)`);
    const { data } = await page.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    writeFileSync(`${out}/${theme}-${w}.png`, Buffer.from(data, "base64"));
}
await page.close();
