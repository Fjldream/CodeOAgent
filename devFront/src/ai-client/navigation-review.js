// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
import {buildPreviewDocument} from './preview-build.js';
import navigationProbe from './navigation-review-probe.js?raw';

export async function reviewNavigation(files, bindings, spec, signal) {
  signal.throwIfAborted();
  const findings = spec?.findings || [], notes = spec?.notes || [];
  if (!spec?.home || (!spec.targets?.length && !spec.bottom) || findings.length) return {findings,notes};

  const buildId = crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint32Array(4))].join('-');
  const candidate = buildPreviewDocument(files,buildId,{...bindings,schema:2},undefined,true);
  if (candidate.issues.length) return {findings:candidate.issues,notes};
  const viewport = {width:spec.viewport?.width || 390, height:spec.viewport?.height || 780};
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;border:0;pointer-events:none;';
  frame.style.width = viewport.width + 'px';
  frame.style.height = viewport.height + 'px';

  return new Promise((resolve,reject) => {
    const {port1,port2} = new MessageChannel();
    let started = false;
    function finish(report, error) {
      clearTimeout(deadline);
      window.removeEventListener('message',receive);
      signal.removeEventListener('abort',abort);
      port1.close();
      port2.close();
      frame.remove();
      if (error) reject(error); else resolve(report);
    }
    function fail(finding) {
      const file = Object.hasOwn(files,finding.file) ? finding.file : undefined;
      finish({findings:[{file,signature:finding.signature,message:finding.message}],notes});
    }
    function receive(event) {
      if (event.source !== frame.contentWindow) return;
      const msg = event.data;
      if (msg?.channel !== 'kf-vue-preview' || msg.buildId !== buildId) return;
      if (msg.event === 'error') {
        fail({file:msg.data?.file,message:String(msg.data?.message || '页面运行失败。')});
      } else if (!started && msg.event === 'ready') {
        started = true;
        frame.contentWindow.postMessage({channel:'kf-start-navigation-review',spec:{
          home:spec.home,targets:spec.targets,pages:spec.pages,bottom:spec.bottom,ownerFile:spec.ownerFile,handlerFile:spec.handlerFile,
        }},'*',[port2]);
      }
    }
    port1.onmessage = ({data}) => {
      if (typeof data?.finding?.message === 'string') return fail(data.finding);
      if (!Array.isArray(data?.checked) || data.checked.length !== spec.targets.length ||
          !data.checked.every((id,i) => id === spec.targets[i].id)) {
        return fail({message:'未收到全部导航入口的实点结果。'});
      }
      const titles = spec.targets.map(p => '「' + p.title + '」').join('、');
      const text = !spec.targets.length ? '已在模拟预览点击「' + spec.home.title + '」，核对当前页面、选中态及底部导航。' :
        '已在模拟预览逐个点击' + titles + '，核对目标页面和导航选中态，并分别返回「' +
        spec.home.title + '」。' + (spec.bottom ? '各页的底部导航均可见、可点击。' : '');
      finish({findings:[],notes:[...notes,text],receipt:{pages:spec.targets.map(({id,title}) => ({id,title})),
        home:spec.home.id,returnedHome:spec.targets.length > 0,bottom:Boolean(spec.bottom),viewport}});
    };
    const abort = () => finish(undefined,signal.reason || new DOMException('已取消导航验收','AbortError'));
    const deadline = setTimeout(() => fail({message:'模拟预览未能在时限内完成导航实点。'}),12000 + spec.targets.length * 4200);
    window.addEventListener('message',receive);
    signal.addEventListener('abort',abort,{once:true});
    frame.srcdoc = candidate.html.replace('<div id="app">',() => '<script>' + navigationProbe + '<' + '/script><div id="app">');
    document.body.append(frame);
  });
}
// end
