// Run from the worktree root with the preview URL and output directory.
// Optional arguments are the original compiled custom stylesheet for layout
// comparison and a Firefox binary to run the same sweep with WebDriver BiDi.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { launch } from "../site-style-release/cdp.mjs";

const [url, out, baseline, firefox] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const widths = process.env.WIDTHS?.split(",").map(Number) ?? Array.from({ length: 1281 }, (_, i) => i + 320);

// Sample all ridges, including the SVG rotation, once per page.
// A small extra radius covers the distance between centerline samples.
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
    window.outline = { points, radius, width: view.width, height: view.height };
    return points.length;
}

function measure() {
    const header = document.querySelector("header.site-masthead");
    const band = header.querySelector(".masthead-top").getBoundingClientRect();
    const fp = header.querySelector(".masthead-fingerprint");
    const ink = getComputedStyle(fp);
    const box = fp.getBoundingClientRect();
    if (!ink.backgroundImage.includes("fingerprint-new.svg") || ink.maskImage === "none" ||
        !box.height || !box.width || fp.getAttribute("aria-hidden") !== "true" || ink.pointerEvents !== "none")
        throw Error("Missing fingerprint or invalid decoration");
    // Use the entire containing grid box, including all transparent pixels.
    let gap = Infinity;
    const rects = [];
    function check(r, include = true) {
        if (!r.width || !r.height) return;
        rects.push([r.x, r.y, r.width, r.height]);
        if (!include) return;
        gap = Math.min(gap, Math.hypot(
            Math.max(r.left - box.right, box.left - r.right, 0),
            Math.max(r.top - box.bottom, box.top - r.bottom, 0)));
    }
    function collect() {
        const walker = document.createTreeWalker(header, NodeFilter.SHOW_TEXT);
        for (let n; (n = walker.nextNode());) {
            if (!n.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) check(r);
        }
        for (const e of header.querySelectorAll("img, a, button, .theme-slider, svg")) {
            // The desktop switch is in the separate navigation bar. Check
            // the icons there, and the whole control in the phone band.
            if (getComputedStyle(e).visibility === "visible")
                check(e.getBoundingClientRect(), !e.matches(".masthead-nav button, .masthead-nav .theme-slider"));
        }
        return JSON.stringify([header.getBoundingClientRect(), header.querySelector(".masthead-top").getBoundingClientRect(), rects]);
    }
    // Check that the right edge coincides with the frame. Firefox may
    // report shared edges a few ten-thousandths of a CSS pixel apart.
    const excess = Math.max(0, band.top - box.top, box.bottom - band.bottom,
        band.left - box.left, Math.abs(box.right - band.right));
    // Measure the full stroke, without clipping at either side of its box.
    const { points, radius, width, height } = window.outline;
    const scale = box.width * parseFloat(ink.backgroundSize) / 100 / width;
    const x = box.left + parseFloat(ink.backgroundPositionX);
    const y = box.top + (box.height - height * scale) * parseFloat(ink.backgroundPositionY) / 100;
    const r = radius * scale;
    let right = -Infinity, left = Infinity;
    for (const point of points) {
        const cy = y + point.y * scale;
        const dy = Math.max(box.top - cy, cy - box.bottom, 0);
        if (dy > r) continue;
        const dx = Math.sqrt(r * r - dy * dy);
        const cx = x + point.x * scale;
        right = Math.max(right, cx + dx);
        left = Math.min(left, cx - dx);
    }
    const rightGap = band.right - right;
    const now = collect();
    const textRight = Math.max(...rects.filter(([x, y, w, h]) =>
        x < box.left && y < box.bottom && y + h > box.top).map(([x, , w]) => x + w));
    const unmaskedGap = left - textRight;
    const leftTrim = Math.max(0, box.left - left);
    const clearance = gap;
    const before = document.getElementById("original-custom");
    let moved = false;
    if (before) {
        const current = document.querySelector('link[href*="/css/custom."]');
        current.sheet.disabled = true;
        before.sheet.disabled = false;
        rects.length = 0;
        moved = now !== collect();
        before.sheet.disabled = true;
        current.sheet.disabled = false;
    }
    const slider = header.querySelector(innerWidth < 768 ? ".masthead-theme-compact" : ".masthead-theme-wide");
    const color = (element, prop = "color") => getComputedStyle(element)[prop];
    const navy = color(header.querySelector(".masthead-top"), "backgroundColor");
    const track = color(slider, "backgroundColor");
    const thumb = getComputedStyle(slider, "::before");
    const nav = color(header.querySelector(".masthead-nav"), "backgroundColor");
    function ratio(a, b) {
        const luminance = rgb => rgb.match(/\d+/g).slice(0, 3).reduce((sum, component, i) => {
            const c = component / 255;
            const linear = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            return sum + linear * [0.2126, 0.7152, 0.0722][i];
        }, 0);
        const x = luminance(a) + 0.05, y = luminance(b) + 0.05;
        return +(Math.max(x, y) / Math.min(x, y)).toFixed(2);
    }
    const contrast = {
        name: ratio(color(header.querySelector(".masthead-name a")), navy),
        role: ratio(color(header.querySelector(".masthead-tagline")), navy),
        social: ratio(color(header.querySelector("#nav-social a")), navy),
        navigation: ratio(color(header.querySelector(".nav-links a")), nav),
        selected: ratio(color(slider.querySelector('[aria-pressed="true"]')), thumb.backgroundColor),
        unselected: ratio(color(slider.querySelector('[aria-pressed="false"]')), track),
        ring: ratio(thumb.getPropertyValue("--accent").trim().replace(/#(..)(..)(..)/, (_, a, b, c) =>
            [a, b, c].map(s => parseInt(s, 16)).join(",")), track),
    };
    return {
        rightGap, unmaskedGap, leftTrim, contrast, left: box.left, right: box.right, frameRight: band.right, patternHeight: box.height,
        width: innerWidth, height: band.height, bottom: header.getBoundingClientRect().bottom + scrollY, clearance, moved,
        overflow: document.documentElement.scrollWidth > innerWidth,
        excess,
    };
}

// Install before navigation so the check also sees startup errors.
function monitorErrors() {
    window.headerErrors = [];
    addEventListener("error", event => headerErrors.push(event.message || event.target.tagName), true);
    addEventListener("unhandledrejection", () => headerErrors.push("Unhandled rejection"));
    const error = console.error;
    console.error = (...args) => {
        headerErrors.push("console.error");
        error.apply(console, args);
    };
}

async function chromium(theme) {
    const page = await launch(9383);
    await page.setView(320, 900, theme);
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${monitorErrors})()` });
    await page.go(url);
    return {
        ...page,
        resize: width => page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 }),
        shot: clip => page.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } }),
    };
}

for (const theme of process.env.THEME ? [process.env.THEME] : ["light", "dark"]) {
    const page = firefox ? await (await import("./firefox.mjs")).launchFirefox(firefox, theme, url, 1, monitorErrors) : await chromium(theme);
    try {
        const svg = await (await fetch(new URL("/images/fingerprint-new.svg", url))).text();
        await page.evaluate(`(${prepareOutline})(${JSON.stringify(svg)})`);
        if (baseline) await page.evaluate(`(() => {
            const style = document.createElement('style');
            style.id = 'original-custom';
            style.textContent = ${JSON.stringify(readFileSync(baseline, "utf8"))};
            document.querySelector('link[href*="/css/custom."]').after(style);
            style.sheet.disabled = true;
        })()`);
        const rows = [];
        for (const width of widths) {
            await page.resize(width);
            if (width === 768 || process.env.WIDTHS) await page.sleep(150);
            const result = await page.evaluate(`(${measure})()`);
            if (result.width !== width) throw Error("Unexpected viewport width");
            rows.push(result);
            if ([1440, 1280, 1024, 768, 390, 320].includes(width)) {
                await page.sleep(200);
                const clip = { x: 0, y: 0, width, height: Math.ceil(result.bottom + 16) };
                const { data } = await page.shot(clip);
                writeFileSync(`${out}/${firefox ? "firefox" : "chromium"}-${theme}-${width}.png`, Buffer.from(data, "base64"));
            }
        }
        const failures = rows.filter(r => r.bottom > 300 || r.moved || r.excess > 0.001 || r.overflow || r.clearance < 16 || !(r.rightGap >= 2) ||
            Object.entries(r.contrast).some(([key, ratio]) => ratio < (["selected", "unselected", "ring"].includes(key) ? 3 : 4.5)));
        console.log(theme, rows.length, "widths, minimum clearance", Math.min(...rows.map(r => r.clearance)), "failures", failures.length);
        const errors = await page.evaluate(`[...window.headerErrors, ...performance.getEntriesByType("resource")
            .filter(r => r.responseStatus >= 400).map(r => r.responseStatus + " " + new URL(r.name).pathname)]`);
        if (errors.length) throw Error(errors.join(", "));
        const summary = {
            errors,
            minimumRightGap: rows.reduce((a, b) => a.rightGap <= b.rightGap ? a : b),
            minimumUnmaskedGap: rows.reduce((a, b) => a.unmaskedGap <= b.unmaskedGap ? a : b),
            needsTrim: rows.filter(r => r.unmaskedGap < 16).map(r => r.width),
            minimum: rows.reduce((a, b) => a.clearance <= b.clearance ? a : b), maxExcess: Math.max(...rows.map(r => r.excess)), failures: failures.length,
            views: rows.filter(r => [320, 390, 768, 1024, 1280, 1440].includes(r.width)) };
        console.log("Minimum right gap", summary.minimumRightGap.rightGap, "at", summary.minimumRightGap.width);
        writeFileSync(`${out}/${firefox ? "firefox" : "chromium"}-${theme}-gaps.csv`,
            ["width,right_gap,unmasked_gap,left_trim,clearance", ...rows.map(r =>
                [r.width, r.rightGap.toFixed(3), r.unmaskedGap.toFixed(3), r.leftTrim.toFixed(3), r.clearance.toFixed(3)].join(","))].join("\n") + "\n");
        writeFileSync(`${out}/${firefox ? "firefox" : "chromium"}-${theme}.json`, JSON.stringify(summary, null, 2));
        if (failures.length) {
            console.error(failures.slice(0, 3));
            process.exitCode = 1;
        }
    } finally {
        await page.close();
    }
}
