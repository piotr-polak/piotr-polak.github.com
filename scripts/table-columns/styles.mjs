// From stonefish: node scripts/table-columns/styles.mjs <base-url> [out-json]
// Prints the computed style of every table on the site (header cell, first body cell, last body cell, row rule,
// zebra check, caption) at 1440 light, 1440 dark and 390 light, to compare table styles across pages.
import { writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";
const [base, outJson] = process.argv.slice(2);
const pages = { profiles: "/post/attacker_profiles_for_the_ai_security_series/",
    toolkit: "/post/what_tools_do_the_ai_hackers_actually_run/", iec: "/post/iec-62443-cra-amendments/",
    tracker: "/cra/standards/" };
const probe = `(() => {
    const pick = (el, props) => { if (!el) return null; const s = getComputedStyle(el); return Object.fromEntries(props.map(p => [p, s.getPropertyValue(p)])); };
    const cell = ["font-family", "font-size", "font-weight", "line-height", "color", "background-color", "padding", "text-align", "vertical-align", "border-bottom", "border-top", "letter-spacing", "text-transform"];
    return [...document.querySelectorAll("main table")].map((t) => {
        const rows = [...t.querySelectorAll("tbody tr")];
        const bg = rows.slice(0, 2).map(r => getComputedStyle(r).backgroundColor + "/" + getComputedStyle(r.children[0]).backgroundColor);
        return { cls: t.className, display: getComputedStyle(t).display, table: pick(t, ["font-size", "margin", "border-top", "border-collapse", "width"]),
            caption: t.caption?.textContent.trim() || null,
            th: pick(t.querySelector("thead th"), cell), td1: pick(rows[0]?.children[0], cell), tdLast: pick(rows[0]?.lastElementChild, cell),
            tbodyTh: pick(t.querySelector("tbody th"), cell), tr: pick(rows[0], ["border-bottom", "padding", "background-color"]), zebra: bg };
    });
})()`;
const page = await launch(9386);
const all = {};
for (const [name, path] of Object.entries(pages)) for (const [w, scheme] of [[1440, "light"], [1440, "dark"], [390, "light"]]) {
    await page.setView(w, 900, scheme); await page.go(base + path);
    all[`${name} ${w} ${scheme}`] = await page.evaluate(probe);
}
await page.close();
if (outJson) writeFileSync(outJson, JSON.stringify(all, null, 1));
for (const [k, v] of Object.entries(all)) v.forEach((t, i) => console.log(k, `t${i + 1}`, JSON.stringify(t)));
