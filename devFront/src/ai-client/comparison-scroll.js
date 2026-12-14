// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
// This bridge is bundled only inside isolated comparison documents.
(() => {
  const mirrored = new WeakMap();
  const pathTo = node => {
    const path = [];
    while (node !== document.documentElement && node.parentElement && path.length < 40) {
      path.unshift(Array.prototype.indexOf.call(node.parentElement.children,node));
      node = node.parentElement;
    }
    return path;
  };
  let pending;
  window.addEventListener('scroll', event => {
    const node = event.target === document ? document.scrollingElement : event.target;
    if (!(node instanceof Element)) return;
    const last = mirrored.get(node);
    if (last && last.x === node.scrollLeft && last.y === node.scrollTop) return;
    mirrored.delete(node);
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const dx = node.scrollWidth - node.clientWidth;
      const dy = node.scrollHeight - node.clientHeight;
      notify('comparison-scroll', {
        path:node === document.scrollingElement ? [] : pathTo(node),
        x:dx > 0 ? node.scrollLeft / dx : 0, y:dy > 0 ? node.scrollTop / dy : 0,
      });
    });
  }, {capture:true,passive:true});
  window.addEventListener('message', event => {
    const data = event.data;
    if (event.source !== parent || data?.channel !== 'kf-comparison-scroll' || !Array.isArray(data.path)) return;
    let node = data.path.length ? document.documentElement : document.scrollingElement;
    for (const index of data.path) node = node?.children[index];
    if (!node) return;
    node.scrollTo({top:data.y * (node.scrollHeight - node.clientHeight),
      left:data.x * (node.scrollWidth - node.clientWidth),behavior:'instant'});
    mirrored.set(node,{x:node.scrollLeft,y:node.scrollTop});
  });
})();
// end
