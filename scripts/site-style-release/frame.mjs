// From stonefish: node scripts/site-style-release/frame.mjs <base-url> <out.json>
// Measures the shared frame on every page type at 1440, 1280, 1024 and 390 px: the left edge of the portrait,
// name and first menu link, the left and right edge of the visible theme switch, the fingerprint's right edge,
// the footer rule, and the reading column (left edge and width of the first article or page paragraph).
// Fails when a header position differs by more than 1 px between pages at the same width.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [base, out] = process.argv.slice(2);
const pages = {home: "/", articles: "/post/", topics: "/categories/", topic: "/categories/cra/",
    article: "/post/what_tools_do_the_ai_hackers_actually_run/", ai: "/categories/ai-security/", guide: "/cra/",
    tracker: "/cra/standards/", about: "/about/", contact: "/contact/", notFound: "/404.html"};
const widths = (process.env.WIDTHS ?? "1440,1280,1024,390").split(",").map(Number);
const page = await launch(9358);
const rows = [];
try {
    for (const width of widths) for (const [name, path] of Object.entries(pages)) {
        await page.setView(width, 900, "light");
        await page.go(base + path);
        rows.push({ width, page: name, ...await page.evaluate(`(() => {
            const r = s => { const e = [...document.querySelectorAll(s)].find(e => e.getBoundingClientRect().width > 0); return e ? e.getBoundingClientRect() : null; };
            const x = v => v === null ? null : Math.round(v * 10) / 10;
            const text = r("main article > p, main .page-lead > p, main .home-message p, main .article-list, main > .pl-sm-2 > p");
            return {avatar: x(r("#home-image")?.left), nameLeft: x(r(".masthead-name")?.left), nav: x(r("#nav-links a")?.left),
                switchLeft: x(r(".masthead-theme:not([hidden])")?.left), switchRight: x(r(".masthead-theme:not([hidden])")?.right),
                fingerprintRight: x(r(".masthead-fingerprint")?.right), footer: x(r(".footer-rule")?.left), footerRight: x(r(".footer-rule")?.right),
                textLeft: x(text?.left), textWidth: x(text?.width), title: x(r("main h1")?.left),
                toc: r(".toc-panel") ? [x(r(".toc-panel").left), x(r(".toc-panel").top + scrollY), x(r(".toc-panel").width)] : null,
                overflow: document.documentElement.scrollWidth - innerWidth};
        })()`) });
    }
} finally {
    await page.close();
}
writeFileSync(out, JSON.stringify(rows, null, 1));
let spread = {};
for (const width of widths) {
    const set = rows.filter(r => r.width === width);
    for (const key of ["avatar", "nameLeft", "nav", "switchLeft", "switchRight", "fingerprintRight", "footer"]) {
        const values = set.map(r => r[key]);
        spread[width + " " + key] = Math.max(...values) - Math.min(...values);
    }
    console.log(width, set.map(r => `${r.page}: avatar ${r.avatar} name ${r.nameLeft} nav ${r.nav} switch ${r.switchLeft}-${r.switchRight} text ${r.textLeft}+${r.textWidth} toc ${JSON.stringify(r.toc)} ovf ${r.overflow}`).join("\n     "));
}
console.log("largest spread per width and element (px):", JSON.stringify(spread));
if (process.env.STRICT) assert.ok(Object.values(spread).every(v => v <= 1), "header moves between pages");
