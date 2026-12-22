// Contents panel on phones: below 576px the existing "Contents" heading becomes the summary of a native disclosure,
// so the first paragraph moves up the first screen. Without this script the outline stays open in the page.
// All fragment IDs stay in place; a link to #toc-title (the tracker's "Back to contents") opens the list.
(() => {
    const panel = document.querySelector(".toc-panel");
    if (!panel) return;
    const title = panel.querySelector("#toc-title");
    const nav = panel.querySelector("#TableOfContents");
    if (!title || !nav) return;
    const narrow = matchMedia("screen and (max-width: 575.98px)");
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    const sync = () => {
        if (narrow.matches) {
            panel.append(details);
            details.append(summary, nav);
            summary.append(title);
            details.open = location.hash === "#toc-title";
        } else if (details.isConnected) {
            panel.append(title, nav);
            details.remove();
        }
    };
    sync();
    narrow.addEventListener("change", sync);
    window.addEventListener("hashchange", () => {
        if (location.hash === "#toc-title") details.open = true;
    });
    document.addEventListener("click", (event) => {
        if (event.target.closest("a")?.hash === "#toc-title") details.open = true;
    });
})();
