// Screenshot the phone header with keyboard focus on the theme switch.
// Run from the worktree root: node scripts/fingerprint-mobile/focus.mjs URL OUTDIR 320,390
import { writeFileSync, mkdirSync } from "node:fs";
import { launch } from "../site-style-release/cdp.mjs";
const [url, out, list = "320,390,767"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const page = await launch(9394);
for (const w of list.split(",").map(Number)) {
    await page.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 3, mobile: true });
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await page.go(url);
    for (let i = 0; i < 20; i++) {
        await page.key("Tab", "Tab", 9);
        if (await page.evaluate(`!!document.activeElement.closest('.masthead-theme-compact')`)) break;
    }
    const info = await page.evaluate(`(() => { const e = document.activeElement, s = getComputedStyle(e);
        return { label: e.getAttribute('aria-label') || e.textContent.trim(), focusVisible: e.matches(':focus-visible'), outline: s.outline, shadow: s.boxShadow }; })()`);
    console.log(w, JSON.stringify(info));
    const h = await page.evaluate(`Math.ceil(document.querySelector('.masthead-nav').getBoundingClientRect().bottom + 8)`);
    const { data } = await page.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    writeFileSync(`${out}/focus-${w}.png`, Buffer.from(data, "base64"));
}
await page.close();
