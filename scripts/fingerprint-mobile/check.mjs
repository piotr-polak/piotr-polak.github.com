// Mobile header fingerprint sweep: geometry, clearance and contrast at every width, plus screenshots.
// Run from the worktree root:
//   node scripts/fingerprint-mobile/check.mjs URL OUTDIR [FIREFOX_BINARY]
// Env: WIDTHS (comma list, default 320..1600), SHOTS (comma list), THEME (light|dark, default both).
import { writeFileSync, mkdirSync } from "node:fs";
import { launch } from "../site-style-release/cdp.mjs";

const [url, out, firefox] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const widths = process.env.WIDTHS?.split(",").map(Number) ?? Array.from({ length: 1281 }, (_, i) => i + 320);
const shots = (process.env.SHOTS ?? "320,360,390,430,600,767,768,1024,1440").split(",").map(Number);
const browser = firefox ? "firefox" : "chromium";

// Sample all ridges, including the SVG rotation, once per page (from scripts/fingerprint-new/check.mjs).
function prepareOutline(source) {
    const svg = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    const layer = svg.querySelector("g[stroke]");
    const matrix = layer.transform.baseVal.consolidate().matrix;
    const view = svg.viewBox.baseVal;
    const step = 0.1;
    const radius = Number(layer.getAttribute("stroke-width")) / 2 + step / 2;
    const points = [];
    for (const edge of layer.querySelectorAll("path")) {
        const length = edge.getTotalLength();
        const count = Math.ceil(length / step);
        for (let i = 0; i <= count; i++) {
            const point = edge.getPointAtLength(i * length / count).matrixTransform(matrix);
            points.push({ x: point.x - view.x, y: point.y - view.y });
        }
    }
    // The whorl core: the start of the inner spiral at (0, 0), rotated with the layer.
    const core = new DOMPoint(0, 0).matrixTransform(matrix);
    window.outline = { points, radius, width: view.width, height: view.height, core: { x: core.x - view.x, y: core.y - view.y } };
    return points.length;
}

function measure() {
    const header = document.querySelector("header.site-masthead");
    const band = header.querySelector(".masthead-top").getBoundingClientRect();
    const fp = header.querySelector(".masthead-fingerprint");
    const ink = getComputedStyle(fp);
    const box = fp.getBoundingClientRect();
    const phone = innerWidth < 768;
    const slider = header.querySelector(phone ? ".masthead-theme-compact" : ".masthead-theme-wide");
    const sliderBox = slider.getBoundingClientRect();
    const dist = r => Math.hypot(Math.max(r.left - box.right, box.left - r.right, 0), Math.max(r.top - box.bottom, box.top - r.bottom, 0));
    // Clearance from the avatar, name, role and social links (text runs, links, icons), using the whole
    // fingerprint box including transparent pixels. The theme switch is checked separately.
    let clearance = Infinity, nearest = "";
    const consider = (r, what) => {
        if (!r.width || !r.height) return;
        const d = dist(r);
        if (d < clearance) { clearance = d; nearest = what; }
    };
    const walker = document.createTreeWalker(header.querySelector(".masthead-top"), NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
        if (!n.textContent.trim() || n.parentElement.closest(".theme-choices")) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) consider(r, n.textContent.trim().slice(0, 20));
    }
    for (const e of header.querySelectorAll(".masthead-top :is(img, a, svg)")) {
        if (e.closest(".theme-choices") || getComputedStyle(e).visibility !== "visible") continue;
        consider(e.getBoundingClientRect(), e.tagName + (e.id ? "#" + e.id : ""));
    }
    const switchGap = phone ? dist(sliderBox) : null;
    // Drawn ridge extents with the full stroke width.
    const { points, radius, width, height, core } = window.outline;
    const imgW = box.width * parseFloat(ink.backgroundSize) / 100;
    const scale = imgW / width;
    const imgH = height * scale;
    const px = ink.backgroundPositionX, py = ink.backgroundPositionY;
    // background-position may be calc(P% - Npx): evaluate it the way the browser does.
    const resolve = (v, free) => {
        const m = v.replace(/\s+/g, " ").match(/^calc\(([-\d.]+)% ([-+]) ([\d.]+)px\)$/);
        if (m) return free * m[1] / 100 + (m[2] === "-" ? -1 : 1) * m[3];
        if (v.endsWith("%")) return free * parseFloat(v) / 100;
        if (v.endsWith("px")) return parseFloat(v);
        throw Error("Unparsed background position " + v);
    };
    const x = box.left + resolve(px, box.width - imgW);
    const y = box.top + resolve(py, box.height - imgH);
    const r = radius * scale;
    let right = -Infinity, left = Infinity, top = Infinity, bottom = -Infinity;
    for (const p of points) {
        const cx = x + p.x * scale, cy = y + p.y * scale;
        top = Math.min(top, cy - r); bottom = Math.max(bottom, cy + r);
        // Horizontal extent of the stroke inside the band only (the band crops everything above and below).
        const dy = Math.max(box.top - cy, cy - box.bottom, 0);
        if (dy > r) continue;
        const dx = Math.sqrt(r * r - dy * dy);
        right = Math.max(right, cx + dx); left = Math.min(left, cx - dx);
    }
    const coreX = x + core.x * scale, coreY = y + core.y * scale;
    function ratio(a, b) {
        const lum = rgb => rgb.match(/\d+/g).slice(0, 3).reduce((s, c, i) => {
            c /= 255; return s + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
        }, 0);
        const p = lum(a) + 0.05, q = lum(b) + 0.05;
        return +(Math.max(p, q) / Math.min(p, q)).toFixed(2);
    }
    const color = (e, prop = "color") => getComputedStyle(e)[prop];
    const navy = color(header.querySelector(".masthead-top"), "backgroundColor");
    const track = color(slider, "backgroundColor");
    const thumb = getComputedStyle(slider, "::before");
    const hex = h => h.trim().replace(/#(..)(..)(..)/, (_, a, b, c) => "rgb(" + [a, b, c].map(s => parseInt(s, 16)).join(",") + ")");
    const ridge = "rgb(66,85,108)"; // #42556C
    const contrast = {
        name: ratio(color(header.querySelector(".masthead-name a")), navy),
        role: ratio(color(header.querySelector(".masthead-tagline")), navy),
        social: ratio(color(header.querySelector("#nav-social a")), navy),
        selected: ratio(color(slider.querySelector('[aria-pressed="true"]')), thumb.backgroundColor),
        unselected: ratio(color(slider.querySelector('[aria-pressed="false"]')), track),
        ring: ratio(hex(thumb.getPropertyValue("--accent")), track),
        // Keyboard focus outline (custom.scss): 2px var(--pad) over a 6px #1c2534 halo; worst case also against a ridge.
        focusOnHalo: ratio(hex(getComputedStyle(header).getPropertyValue("--pad")), "rgb(28,37,52)"),
        focusOnRidge: ratio(hex(getComputedStyle(header).getPropertyValue("--pad")), ridge),
        ridgeOnNavy: ratio(ridge, navy),
    };
    return {
        width: innerWidth, clearance: +clearance.toFixed(2), nearest, switchGap: switchGap === null ? null : +switchGap.toFixed(2),
        switchOverlap: phone && switchGap === 0, switchMargin: phone ? getComputedStyle(slider).boxShadow : null,
        rightGap: +(box.right - right).toFixed(2), frameGap: +(band.right - box.right).toFixed(3),
        topCrop: +(box.top - top).toFixed(1), bottomCrop: +(bottom - box.bottom).toFixed(1),
        coreIn: +((coreX - box.left) / box.width).toFixed(3), coreInY: +((coreY - box.top) / box.height).toFixed(3),
        scale: +scale.toFixed(3), visibleHeight: +(box.height / imgH).toFixed(3),
        box: [box.left, box.top, box.width, box.height].map(v => +v.toFixed(1)),
        bandHeight: +band.height.toFixed(2), headerBottom: +header.getBoundingClientRect().bottom.toFixed(2),
        overflow: document.documentElement.scrollWidth > innerWidth, contrast,
    };
}

function monitorErrors() {
    window.headerErrors = [];
    addEventListener("error", e => headerErrors.push(e.message || e.target.tagName), true);
    addEventListener("unhandledrejection", () => headerErrors.push("Unhandled rejection"));
}

async function chromium(theme) {
    const page = await launch(9393);
    await page.setView(320, 900, theme);
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${monitorErrors})()` });
    await page.go(url);
    return {
        ...page,
        resize: width => page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 }),
        shot: clip => page.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } }),
    };
}

let failed = 0;
for (const theme of process.env.THEME ? [process.env.THEME] : ["light", "dark"]) {
    const page = firefox ? await (await import("../fingerprint-new/firefox.mjs")).launchFirefox(firefox, theme, url, 1, monitorErrors) : await chromium(theme);
    try {
        const svg = await (await fetch(new URL("/images/fingerprint-new.svg", url))).text();
        await page.evaluate(`(${prepareOutline})(${JSON.stringify(svg)})`);
        const rows = [];
        for (const width of [...new Set([...widths, ...shots])].sort((a, b) => a - b)) {
            await page.resize(width);
            if (width === 768 || process.env.WIDTHS) await page.sleep(150);
            const row = await page.evaluate(`(${measure})()`);
            if (row.width !== width) throw Error("Unexpected viewport width " + row.width);
            if (widths.includes(width)) rows.push(row);
            if (shots.includes(width)) {
                await page.sleep(200);
                const { data } = await page.shot({ x: 0, y: 0, width, height: Math.ceil(row.headerBottom + 16) });
                writeFileSync(`${out}/${browser}-${theme}-${width}.png`, Buffer.from(data, "base64"));
            }
        }
        const phone = rows.filter(r => r.width < 768);
        const failures = phone.filter(r => r.clearance < 16 || r.rightGap < 2 || r.frameGap > 0.01 || r.topCrop <= 0 || r.bottomCrop <= 0 ||
            r.coreIn < 0.15 || r.coreIn > 0.9 || r.coreInY < 0.15 || r.coreInY > 0.85 || r.overflow ||
            (r.switchOverlap && !r.switchMargin.includes("6px")) ||
            Object.entries(r.contrast).some(([k, v]) => k !== "ridgeOnNavy" && v < (["name", "role", "social"].includes(k) ? 4.5 : 3)));
        const errors = await page.evaluate(`[...window.headerErrors, ...performance.getEntriesByType("resource")
            .filter(r => r.responseStatus >= 400).map(r => r.responseStatus + " " + new URL(r.name).pathname)]`);
        const min = k => phone.length ? phone.reduce((a, b) => a[k] <= b[k] ? a : b) : null;
        const summary = { errors, failures: failures.length, firstFailures: failures.slice(0, 3),
            minClearance: min("clearance") && { width: min("clearance").width, clearance: min("clearance").clearance, nearest: min("clearance").nearest },
            minRightGap: min("rightGap") && { width: min("rightGap").width, rightGap: min("rightGap").rightGap },
            coreRange: phone.length && [Math.min(...phone.map(r => r.coreIn)), Math.max(...phone.map(r => r.coreIn))],
            visibleHeightRange: phone.length && [Math.min(...phone.map(r => r.visibleHeight)), Math.max(...phone.map(r => r.visibleHeight))],
            views: rows.filter(r => shots.includes(r.width)) };
        writeFileSync(`${out}/${browser}-${theme}.json`, JSON.stringify(summary, null, 2));
        writeFileSync(`${out}/${browser}-${theme}.csv`, ["width,clearance,nearest,switch_gap,right_gap,top_crop,bottom_crop,core_x,core_y,scale,band_height,header_bottom",
            ...rows.map(r => [r.width, r.clearance, JSON.stringify(r.nearest), r.switchGap, r.rightGap, r.topCrop, r.bottomCrop, r.coreIn, r.coreInY, r.scale, r.bandHeight, r.headerBottom].join(","))].join("\n") + "\n");
        console.log(browser, theme, rows.length, "widths; phone failures", failures.length, "errors", errors.length,
            "min clearance", summary.minClearance, "min right gap", summary.minRightGap, "core x", summary.coreRange, "visible height", summary.visibleHeightRange);
        if (failures.length || errors.length) { failed++; console.error(JSON.stringify(failures.slice(0, 2)), errors); }
    } finally {
        await page.close();
    }
}
process.exitCode = failed ? 1 : 0;
