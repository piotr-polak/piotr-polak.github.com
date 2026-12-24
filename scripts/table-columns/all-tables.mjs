// From stonefish: node scripts/table-columns/all-tables.mjs <base-url> <out-dir> <label>
// Headless Chromium over CDP. For every page of the site that has a table, at 1440, 1024 and 390 px in light mode
// and 1440 in dark mode: screenshots each table in main (<label>-<page>-t<n>-<width>-<scheme>.png) and writes
// <label>-metrics.json with the column widths, header and cell line counts per column, table and page overflow,
// words broken inside (a line ending without a space or hyphen inside a word) and console errors.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./cdp.mjs";

const [base, out, label] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const pages = { profiles: "/post/attacker_profiles_for_the_ai_security_series/",
    toolkit: "/post/what_tools_do_the_ai_hackers_actually_run/", iec: "/post/iec-62443-cra-amendments/",
    tracker: "/cra/standards/" };
const views = [[1440, 900, "light"], [1024, 768, "light"], [390, 844, "light"], [1440, 900, "dark"]];

const measure = `(() => {
    // Lines of an element, and the number of line breaks that fall inside a word
    const info = (el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const tops = new Set(); let midWord = 0;
        for (let n; (n = walker.nextNode());) {
            if (n.parentElement.closest(".cell-label")) continue;
            const t = n.textContent; let prevTop = null;
            for (let i = 0; i < t.length; i++) {
                const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
                const q = r.getClientRects()[0]; if (!q || q.width === 0) continue;
                const top = Math.round(q.top); tops.add(top);
                if (prevTop !== null && top > prevTop + 2 && /[A-Za-z0-9]/.test(t[i]) && /[A-Za-z0-9]/.test(t[i - 1] || "")) midWord++;
                prevTop = top;
            }
        }
        return { lines: tops.size, midWord };
    };
    const doc = document.documentElement;
    return {
        overflow: doc.scrollWidth - doc.clientWidth,
        tables: [...document.querySelectorAll("main table")].map((t) => {
            const rows = [...t.querySelectorAll("tr")];
            const body = [...t.querySelectorAll("tbody tr")];
            const ncol = Math.max(...rows.map(r => r.children.length));
            const cols = [...Array(ncol).keys()].map((i) => {
                const cells = body.map(r => r.children[i]).filter(Boolean).map(info);
                const head = t.querySelector("thead tr")?.children[i];
                return { w: Math.round((body[0]?.children[i] || head)?.getBoundingClientRect().width || 0),
                    head: head?.textContent.trim(), headLines: head ? info(head).lines : 0,
                    maxLines: Math.max(0, ...cells.map(c => c.lines)), midWord: cells.reduce((a, c) => a + c.midWord, 0) };
            });
            return { cls: t.className, width: Math.round(t.getBoundingClientRect().width),
                tableOverflow: t.scrollWidth - t.clientWidth, height: Math.round(t.getBoundingClientRect().height), cols };
        }),
    };
})()`;

const page = await launch(9384);
await page.send("Log.enable");
const results = {};
let errors = 0;
for (const [name, path] of Object.entries(pages)) {
    for (const [w, h, scheme] of views) {
        await page.setView(w, h, scheme);
        page.events.length = 0;
        await page.go(base + path);
        const m = await page.evaluate(measure);
        m.consoleErrors = page.events.filter((e) => e.method === "Runtime.exceptionThrown"
            || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")
            || (e.method === "Log.entryAdded" && e.params.entry.level === "error")).length;
        errors += m.consoleErrors;
        results[`${name} ${w} ${scheme}`] = m;
        const boxes = await page.evaluate(`[...document.querySelectorAll("main table")].map((t) => {
            const r = t.getBoundingClientRect(); return { y: r.top + scrollY - 24, h: r.height + 48 }; })`);
        const docH = await page.evaluate(`document.documentElement.scrollHeight`);
        await page.setView(w, docH, scheme);
        await page.sleep(300);
        for (const [i, b] of boxes.entries()) {
            const { data } = await page.send("Page.captureScreenshot", { format: "png",
                clip: { x: 0, y: b.y, width: w, height: b.h, scale: 1 }, captureBeyondViewport: true });
            writeFileSync(join(out, `${label}-${name}-t${i + 1}-${w}-${scheme}.png`), Buffer.from(data, "base64"));
        }
    }
}
await page.close();
writeFileSync(join(out, `${label}-metrics.json`), JSON.stringify(results, null, 1));
console.log("console errors total:", errors);
for (const [k, v] of Object.entries(results)) {
    console.log(k, "page overflow", v.overflow);
    v.tables.forEach((t, i) => console.log(`  t${i + 1}`, t.cls || "-", "w", t.width, "ovf", t.tableOverflow, "h", t.height, "|",
        t.cols.map(c => `${c.head}:${c.w}px hl${c.headLines} max${c.maxLines} mid${c.midWord}`).join(" | ")));
}
