// Theme controls: the Auto / Light / Dark groups in the masthead and the footer (partial theme-choices.html).
// Auto follows the system and is the default. Loaded as a blocking script before the stylesheets (head.html), so a
// saved choice applies without a flash. The groups start hidden and are shown here, so they never appear without
// JavaScript. An external file rather than an inline script, so the Content Security Policy needs no inline scripts.
(() => {
    const root = document.documentElement;
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    const [lightBar, darkBar] = [...metas].map((m) => m.content);
    const sync = () => {
        const s = root.dataset.theme || "auto";
        metas.forEach((m, i) => (m.content = s === "auto" ? [lightBar, darkBar][i] : s === "dark" ? darkBar : lightBar));
        document.querySelectorAll("[data-theme-group]").forEach((group) => {
            group.hidden = false;
            const slider = group.hasAttribute("data-theme-slider");
            if (slider) group.dataset.themeState = s;
            group.querySelectorAll("[data-theme-choice]").forEach((b) => {
                const selected = b.dataset.themeChoice === s;
                b.setAttribute("aria-pressed", selected);
                if (slider) b.tabIndex = selected ? 0 : -1;
            });
        });
    };
    try {
        const saved = localStorage.getItem("theme");
        if (saved === "light" || saved === "dark") root.dataset.theme = saved;
    } catch (e) {}
    sync();
    document.addEventListener("DOMContentLoaded", sync);
    document.addEventListener("keydown", (e) => {
        const button = e.target.closest("[data-theme-slider] [data-theme-choice]");
        if (!button || e.altKey || e.ctrlKey || e.metaKey) return;
        const steps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
        if (!(e.key in steps) && e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        const buttons = [...button.closest("[data-theme-slider]").querySelectorAll("[data-theme-choice]")];
        const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1
            : (buttons.indexOf(button) + steps[e.key] + buttons.length) % buttons.length;
        buttons[next].focus();
        buttons[next].click();
    });
    document.addEventListener("click", (e) => {
        const s = e.target.closest("[data-theme-group] [data-theme-choice]")?.dataset.themeChoice;
        if (!s) return;
        try {
            if (s === "auto") localStorage.removeItem("theme");
            else localStorage.setItem("theme", s);
        } catch (e) {}
        if (s === "auto") delete root.dataset.theme;
        else root.dataset.theme = s;
        sync();
    });
})();
