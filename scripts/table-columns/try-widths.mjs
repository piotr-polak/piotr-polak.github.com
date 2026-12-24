// From stonefish: node scripts/table-columns/try-widths.mjs <base-url>
// Injects candidate widths for the first two columns of the attacker profiles summary table (with overflow-wrap:
// normal in them) and prints column widths, line counts per row and table height at several viewport widths.
import { launch } from "./cdp.mjs";
const [base] = process.argv.slice(2);
const cands = [["auto", "auto"], ["18%", "20%"], ["20%", "22%"], ["21%", "23%"], ["22%", "24%"], ["24%", "24%"]];
const page = await launch(9382);
for (const vw of [1440, 768, 600]) {
    await page.setView(vw, 900, "light");
    await page.go(base + "/post/attacker_profiles_for_the_ai_security_series/");
    for (const [a, b] of cands) {
        const r = await page.evaluate(`(() => {
            // A constructed stylesheet, since the site CSP blocks injected <style> elements
            const s = new CSSStyleSheet();
            s.replaceSync("article table.stack-table tr > :nth-child(-n+2) { overflow-wrap: normal; }"
              + "article table.stack-table tr > :nth-child(1) { width: ${a}; } article table.stack-table tr > :nth-child(2) { width: ${b}; }");
            document.adoptedStyleSheets = [s];
            const t = document.querySelector("article table");
            const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el);
                return new Set([...r.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top))).size; };
            const rows = [...t.querySelectorAll("tbody tr")];
            return { cols: [...rows[0].children].map(c => Math.round(c.getBoundingClientRect().width)).join("/"),
                lines: rows.map(r => [...r.children].map(lines).join("-")).join(" "), h: Math.round(t.getBoundingClientRect().height),
                ov: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        })()`);
        console.log(vw, a, b, r.cols, "h", r.h, "ov", r.ov, "|", r.lines);
    }
}
await page.close();
