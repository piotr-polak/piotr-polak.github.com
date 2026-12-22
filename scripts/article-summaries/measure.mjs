// Layout measurement run in the page: summary lines, clamp, size, family, colour contrast, height and overflow.
export const measure = `(() => {
    const rgb = s => s.match(/[\\d.]+/g).slice(0, 3).map(Number);
    const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
    const bg = e => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\\(.*, 0\\)$/.test(c) && c !== "transparent") return c; } return "rgb(255,255,255)"; };
    const entries = sel => [...document.querySelectorAll(sel + " .article-entry")].map(li => {
        const d = li.querySelector(".article-entry-desc"), t = li.querySelector(".article-entry-title");
        if (!d) return { top: Math.round(li.getBoundingClientRect().top + scrollY), desc: null };
        const cs = getComputedStyle(d), lh = parseFloat(cs.lineHeight);
        return { top: Math.round(li.getBoundingClientRect().top + scrollY), lines: Math.round(d.getBoundingClientRect().height / lh),
            fullLines: Math.round(d.scrollHeight / lh), clamped: d.scrollHeight > d.clientHeight + 1, size: cs.fontSize, family: cs.fontFamily.split(",")[0],
            color: cs.color, contrast: ratio(rgb(cs.color), rgb(bg(d))), titleSize: getComputedStyle(t).fontSize,
            descLeft: Math.round(d.getBoundingClientRect().left), titleLeft: Math.round(t.getBoundingClientRect().left) };
    });
    return { innerWidth, innerHeight, height: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth - innerWidth,
        home: entries(".home-latest"), readNext: entries(".read-next"),
        wide: [...document.querySelectorAll("main *")].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.localName + "." + e.className).slice(0, 5) };
})()`;
