// From the repository root: node scripts/copy-no-consulting/shoot.mjs [base-url] [out-dir]
// Checks the no-consulting copy on home and About: full-page light screenshots at 1440 and 390 px, the hero/lead
// text, title, meta/og/twitter descriptions, horizontal overflow and console errors (including CSP violations).
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "../site-style-release/cdp.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:4577";
const out = process.argv[3] ?? "report/copy-no-consulting";
mkdirSync(out, { recursive: true });
const lead = "I turn cybersecurity requirements into secure connected products and practical compliance processes.";
const desc = {
    home: "Articles on the security of connected products, their architecture, development processes and regulations such as the EU Cyber Resilience Act and the RED Delegated Act, from an engineer with more than 20 years in connected product development.",
    about: "Piotr Polak works on the security of connected products: security architecture, secure development processes and regulatory compliance. Currently focused on the EU Cyber Resilience Act. More than 20 years at Philips, NXP and Signify.",
};
const pages = { home: "/", about: "/about/" };
const page = await launch(9377);
await page.send("Network.enable");
await page.send("Network.setBlockedURLs", { urls: ["*umami.is/*"] });
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = [];
    addEventListener("error", e => __errors.push(String(e.message || e.target?.src || e.target?.href)), true);
    addEventListener("unhandledrejection", e => __errors.push(String(e.reason)));
    addEventListener("securitypolicyviolation", e => __errors.push("CSP " + e.violatedDirective + " " + e.blockedURI));
    const orig = console.error; console.error = (...a) => { __errors.push(a.join(" ")); orig(...a); };` });
let failed = false;
try {
    for (const width of [1440, 390]) {
        for (const [name, path] of Object.entries(pages)) {
            await page.setView(width, width > 900 ? 960 : 844, "light");
            await page.go(base + path);
            const m = await page.evaluate(`({
                title: document.title,
                description: document.querySelector('meta[name="description"]').content,
                og: document.querySelector('meta[property="og:description"]').content,
                tw: document.querySelector('meta[name="twitter:description"]').content,
                first: (document.querySelector(".home-message p") || document.querySelector("main .about-portrait ~ p, main article p, main p")).textContent.replace(/\\s+/g, " ").trim(),
                body: document.body.innerText,
                overflow: document.documentElement.scrollWidth - innerWidth,
                errors: (window.__errors || []).filter(x => !x.includes("umami.is")),
            })`);
            const file = `${out}/${name}-light-${width}.png`;
            await page.fullShot(width, width > 900 ? 960 : 844, "light", file);
            try {
                assert.equal(m.description, desc[name]); assert.equal(m.og, desc[name]); assert.equal(m.tw, desc[name]);
                assert.ok(m.body.includes(lead), "lead text");
                assert.ok(!/helps? manufacturers|Practical guidance/i.test(m.body), "old wording in body");
                assert.equal(m.overflow, 0, "horizontal overflow");
                assert.deepEqual(m.errors, []);
                console.log("ok  ", width, name, JSON.stringify({ title: m.title, first: m.first }), file);
            } catch (e) {
                failed = true;
                console.log("FAIL", width, name, e.message, JSON.stringify({ title: m.title, first: m.first, errors: m.errors }));
            }
        }
    }
} finally {
    await page.close();
}
process.exit(failed ? 1 : 0);
