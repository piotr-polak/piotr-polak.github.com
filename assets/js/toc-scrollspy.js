// Contents scroll-spy: marks the Contents entry of the section being read with aria-current="location" and
// .toc-current, and the H2 entry above a current H3 with .toc-parent. A section becomes current once its heading
// passes a reading line a quarter of the way down the window below the scroll header, so a heading reached through
// a Contents link (which lands at the scroll padding) is current at once. Before the first heading nothing is
// marked; once the end of the article is in view the last section is. A Contents link or a deep link pins its own
// entry until that heading has been on screen and left it (or the reader scrolls by wheel or touch), so a short H2
// introduction or a heading near the end still shows the section the reader chose. The sticky outline scrolls on its
// own to keep the entry visible. IntersectionObserver only, no scroll listener. Without this script the outline is unchanged.
(() => {
    const panel = document.querySelector(".toc-panel");
    const nav = panel && panel.querySelector("#TableOfContents");
    if (!nav || !("IntersectionObserver" in window)) return;

    // Contents links and the headings they point to, in document order
    const entries = [];
    for (const link of nav.querySelectorAll('a[href^="#"]')) {
        const id = decodeURIComponent(link.hash.slice(1));
        const heading = id && document.getElementById(id);
        if (heading && heading !== panel && !panel.contains(heading)) entries.push({ link, heading });
    }
    if (!entries.length) return;
    entries.sort((a, b) => (a.heading.compareDocumentPosition(b.heading) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

    const passed = new Set();
    const visible = new Set();
    let atEnd = false;
    let current = null;
    let pinned = null;
    let pinSeen = false;
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

    // Contents entries above a link: the entry of each enclosing list item
    const parentLinks = (link) => {
        const out = [];
        for (let li = link.closest("li")?.parentElement?.closest("li"); li && nav.contains(li); li = li.parentElement?.closest("li")) {
            const a = li.querySelector(":scope > a");
            if (a) out.push(a);
        }
        return out;
    };

    // Keep the entry inside a sticky outline that is taller than the window, without moving the page
    const reveal = (link) => {
        if (panel.scrollHeight <= panel.clientHeight + 1) return;
        const box = panel.getBoundingClientRect();
        const item = link.getBoundingClientRect();
        const margin = 24;
        let delta = 0;
        if (item.top < box.top + margin) delta = item.top - box.top - margin;
        else if (item.bottom > box.bottom - margin) delta = item.bottom - box.bottom + margin;
        if (delta) panel.scrollTo({ top: panel.scrollTop + delta, behavior: reduceMotion.matches ? "auto" : "smooth" });
    };

    const update = () => {
        if (pinned) {
            if (visible.has(pinned.heading)) pinSeen = true;
            else if (pinSeen) pinned = null;
        }
        let next = null;
        if (pinned) next = pinned;
        else if (atEnd && passed.size) next = entries[entries.length - 1];
        else for (const e of entries) if (passed.has(e.heading)) next = e;
        if (next === current) return;
        for (const a of nav.querySelectorAll(".toc-current, .toc-parent")) {
            a.classList.remove("toc-current", "toc-parent");
            a.removeAttribute("aria-current");
        }
        current = next;
        if (!current) return;
        current.link.classList.add("toc-current");
        current.link.setAttribute("aria-current", "location");
        for (const a of parentLinks(current.link)) a.classList.add("toc-parent");
        reveal(current.link);
    };

    // The reading zone runs from far above the page to the reading line, so "intersecting" means "heading passed"
    // and a jump past several headings still reports each one.
    let headingObserver, viewObserver;
    const observe = () => {
        headingObserver?.disconnect();
        viewObserver?.disconnect();
        const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        const line = Math.round(offset + (innerHeight - offset) * 0.25);
        const above = Math.max(document.documentElement.scrollHeight * 2, 100000);
        headingObserver = new IntersectionObserver((records) => {
            for (const r of records) r.isIntersecting ? passed.add(r.target) : passed.delete(r.target);
            update();
        }, { rootMargin: `${above}px 0px ${-(innerHeight - line)}px 0px` });
        // Headings on screen below the scroll header, for the pin
        viewObserver = new IntersectionObserver((records) => {
            for (const r of records) r.isIntersecting ? visible.add(r.target) : visible.delete(r.target);
            update();
        }, { rootMargin: `${-offset}px 0px 0px 0px` });
        for (const e of entries) {
            headingObserver.observe(e.heading);
            viewObserver.observe(e.heading);
        }
    };

    // Contents links, deep links and back or forward between fragments pin their entry
    const pin = () => {
        const id = decodeURIComponent(location.hash.slice(1));
        const entry = id && entries.find((e) => e.heading.id === id);
        if (!entry) return;
        pinned = entry;
        pinSeen = false;
        update();
    };
    const unpin = () => {
        if (!pinned) return;
        pinned = null;
        update();
    };
    window.addEventListener("hashchange", pin);
    nav.addEventListener("click", (event) => {
        const a = event.target.closest('a[href^="#"]');
        if (a && a.hash === location.hash) pin();
    });
    window.addEventListener("wheel", unpin, { passive: true });
    window.addEventListener("touchmove", unpin, { passive: true });

    // End of the article (or of the page's main column) in view: the last section is current
    const last = entries[entries.length - 1].heading;
    const container = last.closest("article") || last.parentElement;
    const end = document.createElement("div");
    end.className = "toc-end";
    end.setAttribute("aria-hidden", "true");
    container.append(end);
    new IntersectionObserver((records) => {
        atEnd = records[records.length - 1].isIntersecting;
        update();
    }).observe(end);

    observe();
    pin();
    // The reading line depends on the window height and on the scroll padding, which assets/js/floating-header.js
    // sets on <html> from the scroll header's height (after this runs, and again when that height changes)
    let resizeTimer;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(observe, 150);
    }, { passive: true });
    let padding = getComputedStyle(document.documentElement).scrollPaddingTop;
    new MutationObserver(() => {
        const now = getComputedStyle(document.documentElement).scrollPaddingTop;
        if (now === padding) return;
        padding = now;
        observe();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
})();
