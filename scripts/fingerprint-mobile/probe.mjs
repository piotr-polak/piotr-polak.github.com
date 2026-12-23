// Print header geometry at the given widths. Run from the worktree root: node scripts/fingerprint-mobile/probe.mjs URL 390,1440
import { launch } from "../site-style-release/cdp.mjs";
const [url, list = "320,390,767,1440"] = process.argv.slice(2);
const page = await launch(9391);
await page.setView(390, 900, "dark");
await page.go(url);
for (const w of list.split(",").map(Number)) {
    await page.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 768 });
    await page.sleep(200);
    console.log(w, await page.evaluate(`(() => {
        const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(v => +v.toFixed(1)); };
        const fp = document.querySelector('.masthead-fingerprint'), cs = getComputedStyle(fp);
        return JSON.stringify({ band: r('.masthead-top'), fp: r('.masthead-fingerprint'), size: cs.backgroundSize, pos: cs.backgroundPosition,
            img: r('#home-image'), text: r('.masthead-text'), name: r('.masthead-name a'), tag: r('.masthead-tagline'), social: r('#nav-social'),
            lastSocial: r('#nav-social li:last-child'), sw: r('.masthead-theme-compact'), nav: r('.masthead-nav') });
    })()`));
}
await page.close();
