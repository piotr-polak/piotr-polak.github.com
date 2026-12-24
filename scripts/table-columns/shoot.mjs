// From stonefish: node scripts/table-columns/shoot.mjs <base-url> <out-dir> <label>
// Headless Chromium over CDP. Screenshots the attacker profiles summary table at 1440, 1024 and 390 px in light mode
// and at 1440 in dark mode, and writes <label>-metrics.json with, for every table on the article pages that have
// tables, the column widths and the line count of each cell in the first two columns, plus page overflow and console
// errors per page and view.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./cdp.mjs";

const [base, out, label] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const profiles = "/post/attacker_profiles_for_the_ai_security_series/";
const pages = [profiles, "/post/what_tools_do_the_ai_hackers_actually_run/", "/post/iec-62443-cra-amendments/",
    "/cra/", "/cra/standards/"];
const views = [[1440, 900, "light"], [1024, 768, "light"], [390, 844, "light"], [1440, 900, "dark"]];

const measure = `(() => {
    const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el);
        const tops = new Set([...r.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top)));
        return tops.size; };
    const doc = document.documentElement;
    return {
        overflow: doc.scrollWidth - doc.clientWidth,
        articleWidth: Math.round(document.querySelector("article")?.getBoundingClientRect().width ?? 0),
        tables: [...document.querySelectorAll("main table")].map((t) => {
            const head = [...(t.querySelector("thead tr")?.children ?? [])];
            const row = t.querySelector("tbody tr");
            const cols = [...(row?.children ?? [])];
            return {
                cls: t.className, width: Math.round(t.getBoundingClientRect().width),
                scrollOverflow: t.scrollWidth - t.clientWidth,
                headers: head.map(h => h.textContent.trim()),
                colWidths: cols.map(c => Math.round(c.getBoundingClientRect().width)),
                headerLines: head.map(lines),
                firstColLines: [...t.querySelectorAll("tbody tr")].map(r => r.children[0] ? lines(r.children[0]) : 0),
                secondColLines: [...t.querySelectorAll("tbody tr")].map(r => r.children[1] ? lines(r.children[1]) : 0),
                height: Math.round(t.getBoundingClientRect().height),
            };
        }),
    };
})()`;

const page = await launch(9381);
await page.send("Log.enable");
const errors = [];
const results = {};
for (const path of pages) {
    for (const [w, h, scheme] of views) {
        await page.setView(w, h, scheme);
        page.events.length = 0;
        await page.go(base + path);
        const m = await page.evaluate(measure);
        m.consoleErrors = page.events.filter((e) => e.method === "Runtime.exceptionThrown"
            || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")
            || (e.method === "Log.entryAdded" && e.params.entry.level === "error"))
            .map((e) => JSON.stringify(e.params).slice(0, 300));
        errors.push(...m.consoleErrors);
        results[`${path} ${w} ${scheme}`] = m;
        if (path === profiles) {
            // Clip to the summary table with a margin
            const box = await page.evaluate(`(() => { const t = document.querySelector("article table");
                t.scrollIntoView({block: "start"}); window.scrollBy(0, -80);
                const r = t.getBoundingClientRect(); return {x: 0, y: r.top + scrollY - 40, w: innerWidth, h: r.height + 80}; })()`);
            await page.setView(w, Math.ceil(box.y + box.h) + 10, scheme);
            await page.sleep(300);
            const { data } = await page.send("Page.captureScreenshot", { format: "png",
                clip: { x: 0, y: box.y, width: w, height: box.h, scale: 1 }, captureBeyondViewport: true });
            writeFileSync(join(out, `${label}-${w}-${scheme}.png`), Buffer.from(data, "base64"));
            await page.setView(w, h, scheme);
        }
    }
}
await page.close();
writeFileSync(join(out, `${label}-metrics.json`), JSON.stringify(results, null, 1));
console.log("console errors total:", errors.length);
for (const [k, v] of Object.entries(results)) {
    console.log(k, "overflow", v.overflow, "article", v.articleWidth, "errors", v.consoleErrors.length);
    for (const t of v.tables) console.log("  ", t.cls || "-", t.width, "cols", t.colWidths.join("/"),
        "c1 lines", t.firstColLines.join(","), "c2 lines", t.secondColLines.join(","), "h", t.height);
}
