// From stonefish: node scripts/site-style-release/ids.mjs <base-url> <out.json> <route-file>
// Records every identifier mark (.standard-id, .tool-name, .data-date) per page, with the nearest block element,
// so the D1 preview (script-marked) and the release build (build-time marks) can be compared.
import { readFileSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [base, out, routeFile] = process.argv.slice(2);
const routes = readFileSync(routeFile, "utf8").split("\n").filter(r => r.endsWith("/"));
const page = await launch(9351);
const result = {};
try {
    await page.setView(1440, 900, "light");
    for (const route of routes) {
        await page.go(base + route);
        result[route] = await page.evaluate(`[...document.querySelectorAll(".standard-id, .tool-name, .data-date")].map(e =>
            [e.className, e.textContent, e.parentElement.closest("li, td, th, h1, h2, h3, p, span.small")?.localName ?? "?"].join(" | "))`);
    }
} finally {
    await page.close();
}
writeFileSync(out, JSON.stringify(result, null, 1));
console.log(Object.values(result).flat().length, "marks on", routes.length, "pages");
