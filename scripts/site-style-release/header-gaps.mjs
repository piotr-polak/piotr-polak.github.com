// From stonefish: node scripts/site-style-release/header-gaps.mjs <base-url> <out-dir>
// Measures the navy header band: its height, and the visible (ink) space above and below the logo group (portrait,
// name, role, social links and, below 768px, the theme control row). Each band is captured, the fingerprint
// artwork is painted over with the band colour, and ImageMagick trims the rest to the drawn pixels, so the gaps
// are measured from the band top to the highest drawn pixel and from the lowest drawn pixel to the navigation bar.
// Saves band screenshots for 1440 and 390 px in light and dark, and gaps.json for the width sweep.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "./cdp.mjs";

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const pages = { home: "/", article: "/post/what_tools_do_the_ai_hackers_actually_run/", about: "/about/" };
const widths = (process.env.WIDTHS ?? "320,360,375,390,430,576,700,768,900,1024,1280,1440,1600").split(",").map(Number);
const page = await launch(9356);
const results = [];
try {
    for (const [name, path] of Object.entries(pages)) for (const theme of ["light", "dark"]) for (const width of widths) {
        const shots = theme === "light" || width === 1440 || width === 390;
        if (!shots) continue;
        await page.setView(width, 900, theme);
        await page.go(base + path);
        const m = await page.evaluate(`(() => {
            const r = e => e.getBoundingClientRect();
            const band = r(document.querySelector(".masthead-top"));
            const fp = r(document.querySelector(".masthead-fingerprint"));
            const nav = r(document.querySelector(".masthead-nav"));
            const vis = getComputedStyle(document.querySelector(".masthead-theme-compact")).display !== "none";
            return {top: band.top + scrollY, height: band.height, bottom: band.bottom + scrollY, navTop: nav.top + scrollY,
                fp: {x: fp.left, y: fp.top - band.top, w: fp.width, h: fp.height, bottomGap: band.bottom - fp.bottom, topGap: fp.top - band.top},
                compactTheme: vis};
        })()`);
        // Whole pixels inside the band, so a fractional edge never picks up the navigation bar's lighter navy.
        const y0 = Math.ceil(m.top), y1 = Math.floor(m.bottom);
        m.fp.y -= y0 - m.top;
        m.height = y1 - y0;
        const clip = { x: 0, y: y0, width, height: m.height, scale: 1 };
        const { data } = await page.send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
        const file = `${out}/${name}-${theme}-${width}.png`;
        writeFileSync(file, Buffer.from(data, "base64"));
        // Paint the artwork in the band colour, then trim to the drawn pixels of the logo group.
        const fx = Math.max(0, Math.floor(m.fp.x)), fy = Math.max(0, Math.floor(m.fp.y));
        const geometry = execFileSync("magick", [file, "-fill", "#1d2635", "-draw",
            `rectangle ${fx},${fy} ${Math.ceil(m.fp.x + m.fp.w)},${Math.ceil(m.fp.y + m.fp.h)}`,
            "-fuzz", "6%", "-format", "%@", "info:"], { encoding: "utf8" });
        const [, w, h, x, y] = geometry.match(/(\d+)x(\d+)\+(\d+)\+(\d+)/).map(Number);
        const row = { name, theme, width, band: m.height, inkTop: y, inkBottom: Math.round(m.height) - (y + h),
            inkHeight: h, fingerprintTop: Math.round(m.fp.topGap), fingerprintBottom: Math.round(m.fp.bottomGap), navTouches: Math.abs(m.bottom - m.navTop) < 0.5 };
        if (!(width === 1440 || width === 390)) execFileSync("rm", [file]);
        results.push(row);
        console.log(JSON.stringify(row));
    }
} finally {
    await page.close();
}
writeFileSync(`${out}/gaps.json`, JSON.stringify(results, null, 1));
