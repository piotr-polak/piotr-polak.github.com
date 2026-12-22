// From stonefish: node scripts/site-style-release/states.mjs <reference-base> <candidate-base>
// Compares interactive states that a static snapshot misses: the floating header after scrolling, and the keyboard
// focus ring on a menu link, a topic link, a theme slider button, a footer theme pill, a resource row and a summary.
import assert from "node:assert/strict";
import { launch } from "./cdp.mjs";

const [refBase, candBase] = process.argv.slice(2);
const props = ["outline-color", "outline-style", "outline-width", "outline-offset", "box-shadow", "color", "background-color"];
const probe = `(async () => {
    const props = ${JSON.stringify(props)};
    const pick = el => { const c = getComputedStyle(el); return props.map(p => c.getPropertyValue(p)).join(" | "); };
    const result = {};
    scrollTo(0, 2400); await new Promise(r => setTimeout(r, 400));
    const bar = document.querySelector(".floating-header");
    result.floating = [bar.className, pick(bar), ...[...bar.querySelectorAll("a, button")].map(pick)];
    scrollTo(0, 0); await new Promise(r => setTimeout(r, 400));
    return result;
})()`;
const page = await launch(9353);
const tabTo = async (selector) => {
    for (let i = 0; i < 80; i++) {
        await page.key("Tab", "Tab", 9);
        if (await page.evaluate(`document.activeElement.matches(${JSON.stringify(selector)})`)) {
            return page.evaluate(`(() => { const c = getComputedStyle(document.activeElement); return ${JSON.stringify(props)}.map(p => c.getPropertyValue(p)).join(" | "); })()`);
        }
    }
    return "not reached";
};
let failures = 0;
try {
    for (const [route, targets] of [["/post/what_tools_do_the_ai_hackers_actually_run/", ["#nav-links a", ".article-topics a", ".masthead-theme button", "#TableOfContents a"]],
        ["/", [".start-row", "#theme-switch button"]], ["/cra/standards/", ["summary"]]]) {
        for (const width of [1440, 390]) for (const theme of ["light", "dark"]) {
            await page.setView(width, 900, theme);
            const seen = [];
            for (const base of [refBase, candBase]) {
                await page.go(base + route);
                const state = await page.evaluate(probe);
                for (const target of targets) {
                    await page.go(base + route);
                    state[target] = await tabTo(target);
                }
                seen.push(state);
            }
            for (const key of Object.keys(seen[0])) {
                const same = JSON.stringify(seen[0][key]) === JSON.stringify(seen[1][key]);
                if (!same) failures++;
                console.log(same ? "same" : "DIFF", route, width, theme, key, same ? "" : JSON.stringify(seen));
            }
        }
    }
} finally {
    await page.close();
}
assert.equal(failures, 0);
