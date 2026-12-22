// From stonefish: node scripts/site-style-release/parity.mjs <reference-base> <candidate-base> <out.json> [page ...]
// Compares computed styles and element boxes, element by element, between the D1 preview and the release preview
// on the review pages at 1440 and 390 px in light and dark. Differences are grouped by element and property.
import { readFileSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [refBase, candBase, out, ...only] = process.argv.slice(2);
const pages = {home: "/", articles: "/post/", toolbox: "/post/what_tools_do_the_ai_hackers_actually_run/",
    profiles: "/post/attacker_profiles_for_the_ai_security_series/", ai: "/categories/ai-security/", guide: "/cra/",
    tracker: "/cra/standards/", about: "/about/", contact: "/contact/", iec: "/post/iec-62443-cra-amendments/"};
// ROUTES=<file> compares every route listed in the file instead (one path per line).
if (process.env.ROUTES) {
    for (const key of Object.keys(pages)) delete pages[key];
    for (const route of readFileSync(process.env.ROUTES, "utf8").split("\n").filter(Boolean)) pages[route] = route;
}
const props = ["display", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing",
    "text-transform", "text-align", "white-space", "color", "background-color", "background-image", "box-shadow",
    "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom",
    "padding-left", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
    "border-top-color", "border-bottom-color", "border-left-color", "border-radius", "text-decoration-line",
    "font-variant-numeric", "outline-style", "mask-image", "visibility", "opacity"];
const snapshot = `(() => {
    const props = ${JSON.stringify(props)};
    const path = el => { const p = []; for (; el && el !== document.body; el = el.parentElement) p.unshift(el.localName + (el.id ? "#" + el.id : "") + (el.classList.length ? "." + [...el.classList].join(".") : "")); return p.slice(-4).join(" > "); };
    return [...document.body.querySelectorAll("*")].filter(e => !e.closest("script,style,.floating-header")).map(e => {
        const c = getComputedStyle(e), r = e.getBoundingClientRect();
        return {path: path(e), text: (e.childNodes[0]?.nodeType === 3 ? e.childNodes[0].data.trim().slice(0, 30) : ""),
            box: [r.x, r.y + scrollY, r.width, r.height].map(v => Math.round(v)), style: props.map(p => c.getPropertyValue(p).replaceAll(location.origin, ""))};
    });
})()`;
const page = await launch(9352);
const report = [];
try {
    for (const [name, route] of Object.entries(pages)) {
        if (only.length && !only.includes(name)) continue;
        for (const width of (process.env.WIDTHS ?? "1440,390").split(",").map(Number)) for (const theme of (process.env.THEMES ?? "light,dark").split(",")) {
            await page.setView(width, width > 900 ? 960 : 844, theme);
            const snaps = [];
            for (const base of [refBase, candBase]) {
                await page.go(base + route);
                snaps.push(await page.evaluate(snapshot));
            }
            const [a, b] = snaps;
            const diffs = {};
            if (a.length !== b.length) diffs["element count"] = [a.length, b.length];
            for (let i = 0; i < Math.min(a.length, b.length); i++) {
                if (a[i].path !== b[i].path) { diffs["structure at " + i] = [a[i].path, b[i].path]; break; }
                props.forEach((p, j) => {
                    if (a[i].style[j] !== b[i].style[j]) (diffs[a[i].path + " :: " + p] ??= []).push([a[i].style[j], b[i].style[j], a[i].text]);
                });
                if (a[i].box.some((v, j) => Math.abs(v - b[i].box[j]) > 1)) (diffs[a[i].path + " :: box"] ??= []).push([a[i].box, b[i].box, a[i].text]);
            }
            const keys = Object.keys(diffs);
            console.log(name, width, theme, a.length, "elements,", keys.length, "differing element/property groups");
            for (const k of keys.slice(0, 12)) console.log("   ", k, JSON.stringify(diffs[k].slice ? diffs[k].slice(0, 2) : diffs[k]).slice(0, 260));
            report.push({name, width, theme, elements: a.length, diffs});
        }
    }
} finally {
    await page.close();
}
writeFileSync(out, JSON.stringify(report, null, 1));
