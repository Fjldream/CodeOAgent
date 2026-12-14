// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
// This script only runs in the disposable preview. No user data or DOM is sent to the parent.
(() => {
  const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
  const painted = () => Promise.race([delay(100),new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())))]);
  function owners(element) {
    const result = [];
    for (let node=element; node && result.length<8; node=node.parentElement) {
      const file = node.dataset?.kfStudioFile || node.dataset?.kfFile;
      if (file && !result.some(item=>item.file===file))
        result.push({file,id:node.dataset.kfStudioId || ''});
    }
    return result;
  }
  function describe(node) {
    if (!node) return '';
    const tag = node.localName || '';
    const classes = Array.from(node.classList || []).filter(name=>/^[\w-]{1,42}$/.test(name)).slice(0,2);
    return [tag,...classes].join('.');
  }
  function measure(root,pageFile) {
    return inspectVisualLayout(root,pageFile).slice(0,40).map(({kind,element,related,message}) => ({
      kind, owners:owners(element), related:owners(related), selector:describe(element),
      other:describe(related), message
    }));
  }
  async function settle(root) {
    await Promise.race([delay(500),Promise.all([
      document.fonts?.ready,...Array.from(document.images).filter(img=>!img.complete && img.loading!=='lazy')
        .map(img=>img.decode().catch(()=>{}))
    ])]);
    await painted();
    // Advance finite entrance transitions in the copy only. Leave infinite animations alone.
    for (const animation of root.getAnimations?.({subtree:true}) || []) {
      if (animation.playState==='running' && Number.isFinite(animation.effect?.getComputedTiming().endTime)) {
        try { animation.finish(); } catch { /* A detached target needs no further work. */ }
      }
    }
    await painted();
  }
  async function start(event) {
    if (event.source!==parent || event.data?.channel!=='kf-start-visual-review' || !event.ports[0]) return;
    window.removeEventListener('message',start);
    const port=event.ports[0];
    try {
      const root=document.getElementById('app'), pageFile=event.data.pageFile;
      await settle(root);
      let findings=measure(root,pageFile);
      if (findings.length) {
        // Give late Web fonts, chart observers and async Vue mounts time to settle.
        await delay(180);
        await painted();
        findings=measure(root,pageFile);
      }
      const visibleCount = selector => Array.from(root.querySelectorAll(selector)).filter(node=>{
        const box=node.getBoundingClientRect();
        return box.width>0 && box.height>0 && (node.checkVisibility ?
          node.checkVisibility({opacityProperty:true,visibilityProperty:true}) : getComputedStyle(node).visibility==='visible');
      }).length;
      const charts=visibleCount('[_echarts_instance_],[data-chart],[data-echarts]');
      const controls=visibleCount('button,a[href],input,select,textarea,[role=button],[role=tab]');
      port.postMessage({width:innerWidth,height:innerHeight,findings,charts,controls});
    } catch {
      port.postMessage({failed:true});
    } finally { port.close(); }
  }
  window.addEventListener('message',start);
})();
// end
