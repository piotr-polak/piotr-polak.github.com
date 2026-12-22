// From stonefish: node scripts/scroll-header/measure.mjs <base-url> <out.json> [page-path]
// Measures the main navigation bar (.masthead-nav) and the scroll header (.floating-header) at 1440, 1024 and 390 px
// in light and dark: bar box, background, link typography and x positions, active marker, theme switch box,
// and the horizontal offsets between the two. The scroll header is measured after scrolling the masthead away.
import { writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [base, out, path = "/post/what_tools_do_the_ai_hackers_actually_run/"] = process.argv.slice(2);
const page = await launch(9361);
const result = {};
const probe = (barSel, linkSel, themeSel) => `(() => {
    const bar = document.querySelector(${JSON.stringify(barSel)});
    if (!bar) return null;
    const r = e => { const b = e.getBoundingClientRect(); return {x: +b.left.toFixed(2), y: +b.top.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2)}; };
    const cs = e => getComputedStyle(e);
    const links = [...bar.querySelectorAll(${JSON.stringify(linkSel)})].filter(a => a.offsetParent);
    const theme = [...document.querySelectorAll(${JSON.stringify(themeSel)})].find(e => e.offsetParent);
    const a = links[0], act = links.find(l => l.classList.contains("active"));
    // Painted band: the element whose background is drawn (the bar itself for the floating header)
    return {
        box: r(bar), background: cs(bar).backgroundColor, shadow: cs(bar).boxShadow,
        link: a && {font: cs(a).fontFamily.split(",")[0], weight: cs(a).fontWeight, size: cs(a).fontSize, line: cs(a).lineHeight,
            letter: cs(a).letterSpacing, color: cs(a).color, minH: cs(a).minHeight, pad: cs(a).padding},
        links: links.map(l => ({text: l.textContent.trim(), ...r(l)})),
        active: act && {text: act.textContent.trim(), color: cs(act).color, marker: cs(act).boxShadow},
        theme: theme && {...r(theme), step: cs(theme).getPropertyValue("--slider-step").trim(), track: cs(theme).backgroundColor},
    };
})()`;
for (const scheme of ["light", "dark"]) {
    for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
        await page.setView(w, h, scheme);
        await page.go(base + path);
        const main = await page.evaluate(probe(".masthead-nav", "#nav-links a", ".masthead-theme"));
        await page.evaluate(`scrollTo(0, document.querySelector(".site-masthead").offsetHeight + 400)`);
        await page.sleep(500);
        const floating = await page.evaluate(probe(".floating-header", "nav a", ".floating-header .theme-choices"));
        const visible = await page.evaluate(`document.querySelector(".floating-header")?.classList.contains("is-visible")`);
        const delta = main && floating ? {
            height: +(floating.box.h - main.box.h).toFixed(2),
            links: main.links.map((l, i) => floating.links[i] ? +(floating.links[i].x - l.x).toFixed(2) : null),
            linkTops: main.links.map((l, i) => floating.links[i] ? +((floating.links[i].y - floating.box.y) - (l.y - main.box.y)).toFixed(2) : null),
            theme: main.theme && floating.theme ? {x: +(floating.theme.x - main.theme.x).toFixed(2), y: +((floating.theme.y - floating.box.y) - (main.theme.y - main.box.y)).toFixed(2), w: +(floating.theme.w - main.theme.w).toFixed(2)} : null,
        } : null;
        result[`${w}-${scheme}`] = {main, floating, visible, delta};
        console.log(w, scheme, JSON.stringify(delta), "main h", main?.box.h, "floating h", floating?.box.h);
    }
}
writeFileSync(out, JSON.stringify(result, null, 1));
await page.close();
