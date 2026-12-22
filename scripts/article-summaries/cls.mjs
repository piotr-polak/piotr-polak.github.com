// From stonefish: node scripts/article-summaries/cls.mjs [base-url]
// Chromium: records layout-shift entries (buffered) on the home page and two articles after load, per width and theme.
import { launch } from "./cdp.mjs";

const base = (process.argv[2] || "http://127.0.0.1:4482").replace(/\/$/, "");
const page = await launch(9348);
for (const scheme of ["light", "dark"]) for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]])
    for (const path of ["/", "/post/cra_overview/", "/post/attacker_profiles_for_the_ai_security_series/"]) {
        await page.setView(w, h, scheme);
        await page.go(base + path);
        await page.sleep(700);
        const cls = await page.evaluate(`new Promise(ok => { let s = 0, n = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { s += e.value; n++; })).observe({ type: "layout-shift", buffered: true }); setTimeout(() => ok({ s: +s.toFixed(4), n }), 300); })`);
        console.log(`${w} ${scheme} ${path} CLS ${cls.s} (${cls.n} shifts)`);
    }
await page.close();
