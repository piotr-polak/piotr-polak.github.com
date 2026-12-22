// From stonefish: node scripts/site-style-release/zoom-nojs.mjs <base-url> <out-dir>
// Chromium at 200% zoom of a 1440 px window (720 CSS px, device scale 2) on the review pages in light and dark,
// then the long article and the tracker at 390 px with JavaScript disabled: the Contents outline must stay visible.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const pages = {home: "/", articles: "/post/", article: "/post/what_tools_do_the_ai_hackers_actually_run/",
    profiles: "/post/attacker_profiles_for_the_ai_security_series/", ai: "/categories/ai-security/", guide: "/cra/",
    tracker: "/cra/standards/", about: "/about/", contact: "/contact/"};
const page = await launch(9355);
const results = [];
try {
    for (const theme of ["light", "dark"]) for (const [name, path] of Object.entries(pages)) {
        await page.send("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 2, mobile: false });
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
        await page.go(base + path);
        const m = await page.evaluate(`(() => {
            const fp = document.querySelector(".masthead-fingerprint").getBoundingClientRect();
            const hits = [...document.querySelectorAll(".masthead-text, .masthead-utility, #home-image")].filter(e => {
                const r = e.getBoundingClientRect(); return r.right > fp.left && r.left < fp.right && r.bottom > fp.top && r.top < fp.bottom; });
            return {overflow: document.documentElement.scrollWidth - innerWidth, innerWidth, dpr: devicePixelRatio, hits: hits.length,
                menuRows: new Set([...document.querySelectorAll("#nav-links a")].map(a => Math.round(a.getBoundingClientRect().top))).size,
                wide: [...document.querySelectorAll("main *")].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length};
        })()`);
        const { data } = await page.send("Page.captureScreenshot", { format: "png" });
        writeFileSync(`${out}/${name}-${theme}-zoom200.png`, Buffer.from(data, "base64"));
        console.log(name, theme, JSON.stringify(m));
        assert.ok(m.overflow === 0 && m.innerWidth === 720 && m.dpr === 2 && m.hits === 0 && m.menuRows === 1 && m.wide === 0, name);
        results.push({ name, theme, ...m });
    }
    await page.send("Emulation.setScriptExecutionDisabled", { value: true });
    for (const path of [pages.article, pages.tracker]) {
        await page.setView(390, 844, "light");
        await page.go(base + path);
        const m = await page.evaluate(`({details: !!document.querySelector(".toc-panel details"),
            outline: document.querySelector("#TableOfContents").offsetHeight, links: document.querySelectorAll("#TableOfContents a").length,
            themeHidden: [...document.querySelectorAll("[data-theme-group]")].every(g => g.hidden),
            marks: document.querySelectorAll(".standard-id, .tool-name").length})`);
        console.log("no JavaScript", path, JSON.stringify(m));
        assert.ok(!m.details && m.outline > 100 && m.links > 3 && m.themeHidden, path);
        results.push({ noScript: path, ...m });
        const { data } = await page.send("Page.captureScreenshot", { format: "png" });
        writeFileSync(`${out}/${path.includes("standards") ? "tracker" : "article"}-light-390-nojs.png`, Buffer.from(data, "base64"));
    }
} finally {
    await page.close();
}
writeFileSync(`${out}/zoom-nojs-checks.json`, JSON.stringify(results, null, 1));
console.log("200% zoom and no-JavaScript checks passed");
