() => {
    const all = sel => [...document.querySelectorAll(sel)];
    const get = sel => all(sel).find(n => n.getBoundingClientRect().width);
    const rect = n => {
        if (!n) return null;
        const {x,y,width,height} = n.getBoundingClientRect();
        return [x,y,width,height].map(k=>+k.toFixed(1));
    };
    const types = {};
    for (const selector of ['.masthead-name','.masthead-tagline','#nav-social a','#nav-links a','.home-message p','.home-proof','.start-title','.start-desc','.latest-head h2','.article-entry-title','main h1','article h2','article h3','article p','article li','article table td','.article-topics a','main time','.standard-id','.toc-panel a','.stage','figcaption','code','pre','.follow-x-title']) {
        const node = get(selector);
        if (!node) continue;
        const css = getComputedStyle(node);
        types[selector] = [rect(node), css.fontFamily.split(',')[0], css.fontSize,css.lineHeight,css.fontWeight,css.color,css.backgroundColor];
    }
    const boxes = Object.fromEntries(['#content','.masthead-top','.masthead-nav','#home-image','.masthead-utility','.masthead-theme','#main','.page-head','article','main>.pl-sm-2','.toc-panel','.toc-panel summary','.footer-rule','.follow-x','.home-intro','.home-latest'].map(s=>[s,rect(get(s))]));
    const hit = all('header a,header button,.article-topics a,.toc-panel summary,.toc-panel a,footer button,footer a').filter(n=>n.getBoundingClientRect().width).map(n=>[(n.innerText || n.getAttribute('aria-label') || '').slice(0,45),...rect(n)]);
    const over = all('main *').filter(n=>n.clientWidth && n.scrollWidth > n.clientWidth+2).map(n=>[n.tagName,n.className,rect(n),n.scrollWidth,getComputedStyle(n).overflowX]);
    const lineLengths = [];
    for (const p of all('article p').filter(el => el.innerText.length>170).slice(0,8)){
        const counts = {}, walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), rg=document.createRange();
        while (walk.nextNode()) {
            const text=walk.currentNode;
            for(let i=0;i<text.length;i++) {
                rg.setStart(text,i); rg.setEnd(text,i+1);
                const y=Math.round(rg.getBoundingClientRect().top);
                counts[y]=(counts[y]||0)+1;
            }
        }
        lineLengths.push(...Object.values(counts).slice(0,-1).filter(n=>n>20));
    }
    const resources = [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
        .filter(x=>!x.name.includes("umami")).map(x=>[new URL(x.name).pathname,x.encodedBodySize,x.transferSize,x.decodedBodySize,Math.round(x.responseEnd)]);
    return {boxes,types,hit,over,lineLengths,resources,overflow:document.documentElement.scrollWidth-innerWidth,
        body:getComputedStyle(document.body).backgroundColor,shifts:window.shifts,fonts:[...document.fonts].filter(f=>f.status=='loaded').map(f=>[f.family,f.style,f.weight]),
        toc:get('.toc-panel') && getComputedStyle(get('.toc-panel')).position, h1:all('h1').length, main:all('main').length,
        missingAlt:all('img:not([alt])').length, broken:all('img').filter(i=>!i.naturalWidth).map(i=>i.src),
        table:all('table').map(t=>[t.className,rect(t),t.scrollWidth,getComputedStyle(t).display,getComputedStyle(t.querySelector('thead')).display]),
        navCurrent:all('header [aria-current]').map(n=>n.innerText),docHeight:document.documentElement.scrollHeight};
}
