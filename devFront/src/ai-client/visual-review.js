// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
import {buildPreviewDocument} from './preview-build.js';
import {projectPageLayout,mountedVueFiles} from './variable-usage.js';
import inspection from './visual-inspection.js?raw';
import probe from './visual-probe.js?raw';

export const visualViewports = [
  {label:'桌面',width:1440,height:900},
  {label:'平板',width:768,height:1024},
  {label:'手机',width:390,height:844}
];
const kinds = {occlusion:'遮挡',overflow:'溢出',alignment:'布局错位',chart:'图表尺寸异常',blank:'页面空白'};
const text = (value,length=96) => typeof value==='string' ? value.replace(/\s+/g,' ').trim().slice(0,length) : '';
const dimensions = view => view.label+' '+view.width+'×'+view.height;
const script = '(() => {\n'+inspection.replace(/\bexport\s+function\s+inspectVisualLayout\b/,'function inspectVisualLayout')+
  '\n'+probe+'\n})();';
const token = () => crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint32Array(4))].join('-');

// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
export function pageCopy(files,layout,page) {
// end
  if (!layout.pages || layout.defaultId===page.id) return files;
  const [start,end] = layout.defaultRange;
  const catalogue = files[layout.registry];
  return {...files,[layout.registry]:catalogue.slice(0,start)+JSON.stringify(page.id)+catalogue.slice(end)};
}

function measureViewport(html,buildId,view,signal,pageFile) {
  signal.throwIfAborted();
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex = -1;
  // Keep an intersection with the viewport so Chrome processes animation and resize frames.
  frame.style.cssText='position:fixed;top:0;left:0;opacity:0.001;z-index:-1;pointer-events:none;border:0;max-width:none;max-height:none;';
  frame.style.width = view.width+'px';
  frame.style.height = view.height+'px';
  return new Promise((resolve,reject) => {
    const {port1,port2} = new MessageChannel();
    let started=false,finished=false;
    function finish(value,error) {
      if (finished) return;
      finished=true;
      clearTimeout(timeout);
      signal.removeEventListener('abort',cancel);
      window.removeEventListener('message',receive);
      port1.close();
      port2.close();
      frame.remove();
      if (error) reject(error); else resolve(value);
    }
    function receive(event) {
      if (event.source!==frame.contentWindow) return;
      const msg=event.data;
      if (msg?.channel!=='kf-vue-preview' || msg.buildId!==buildId) return;
      if (msg.event==='error') return finish({runtime:msg.data || {}});
      if (started || msg.event!=='ready') return;
      started=true;
      frame.contentWindow.postMessage({channel:'kf-start-visual-review',pageFile},'*',[port2]);
    }
    port1.onmessage = ({data}) => {
      if (data?.width!==view.width || data.height!==view.height || !Array.isArray(data.findings) ||
          data.findings.some(item=>!item || !Object.hasOwn(kinds,item.kind) || typeof item.message!=='string'))
        return finish({unavailable:'未取得对应尺寸的测量结果'});
      finish({findings:data.findings,charts:data.charts,controls:data.controls});
    };
    const cancel=()=>finish(null,signal.reason || new DOMException('已停止视觉验收','AbortError'));
    const timeout=setTimeout(()=>finish({unavailable:'等待渲染超时'}),15000);
    window.addEventListener('message',receive);
    signal.addEventListener('abort',cancel,{once:true});
    frame.srcdoc=html;
    document.body.append(frame);
  });
}

function locate(issue,files,page,changed,view) {
  const valid=items=>Array.isArray(items) ? items.filter(item=>typeof item?.file==='string' &&
    Object.hasOwn(files,item.file) && item.file.endsWith('.vue')).slice(0,8) : [];
  const owners=valid(issue.owners), related=valid(issue.related);
  const owner=owners[0]?.file || page.file;
  const paths=[owners[0],related[0],...owners,...related].filter(Boolean).map(value=>value.file);
  const target=paths.find(path=>changed.includes(path)) ||
    (changed.includes(page.file) && page.file) || changed.find(path=>path.endsWith('.css')) ||
    (changed.length===1 && changed[0]) || owner;
  const id=text(owners[0]?.id,80);
  const selector=text(issue.selector);
  const other=text(issue.other);
  const where=[selector,other].filter(Boolean).join(' 与 ');
  const description=kinds[issue.kind]+' '+where+' '+text(issue.message,360);
  return {kind:issue.kind,pageId:page.id,file:target,owner,description,elementId:id,width:view.width,height:view.height,
    signature:['visual',page.id,issue.kind,owner,id || selector,view.width].join('/'),
    message:'「'+text(page.title)+'」'+dimensions(view)+'，'+(target===owner?'':owner+' ')+description.trim()};
}

export async function reviewVisualLayout(files,bindings,spec={},signal=new AbortController().signal) {
  signal.throwIfAborted();
  const layout=projectPageLayout(files);
  const pages=spec.pages || layout.pages || [{id:'home',title:'首页',file:layout.home}];
  const receipt={pages:pages.map(({id,title,file})=>({id,title,file})),viewports:visualViewports,checked:[],inventory:[]};
  const findings=[],notes=[];
  for (const page of pages) {
    signal.throwIfAborted();
    if (!Object.hasOwn(files,page.file) || (layout.pages ?
        !layout.pages.some(p=>p.id===page.id && p.file===page.file) : layout.home!==page.file)) {
      findings.push({file:layout.registry || page.file,signature:'visual/'+page.id+'/missing',
        message:'视觉复核找不到「'+text(page.title)+'」，请恢复原定页面。'});
      continue;
    }
    const buildId=token();
    const candidate=buildPreviewDocument(pageCopy(files,layout,page),buildId,{...bindings,schema:bindings?.schema ?? 2},undefined,true);
    if (candidate.issues.length) return {findings:candidate.issues,notes,receipt};
    const html=candidate.html.replace('<div id="app">',()=>'<script>'+script+'<'+'/script><div id="app">');
    const dependencies=mountedVueFiles(files,page.file);
    const changed=(spec.changed || []).filter(path=>dependencies.has(path) || spec.global?.includes(path));
    const results=await Promise.all(visualViewports.map(view=>measureViewport(html,buildId,view,signal,page.file)));
    signal.throwIfAborted();
    results.forEach((result,index)=>{
      const view=visualViewports[index];
      if (result.unavailable) {
        notes.push('「'+text(page.title)+'」'+dimensions(view)+result.unavailable+'，需手动核对。');
      } else if (result.runtime) {
        findings.push({file:Object.hasOwn(files,result.runtime.file) ? result.runtime.file : page.file,
          message:dimensions(view)+' '+(text(result.runtime.message,320) || '运行预览失败。')});
      } else {
        receipt.checked.push({pageId:page.id,width:view.width,height:view.height});
        receipt.inventory.push({pageId:page.id,width:view.width,charts:result.charts,controls:result.controls});
        const seen=new Set();
        for (const raw of result.findings) {
          const issue=locate(raw,files,page,changed,view);
          if (seen.has(issue.signature)) continue;
          seen.add(issue.signature);
          findings.push(issue);
        }
      }
    });
  }
  if (!findings.length && !notes.length && pages.length) {
    notes.push('已在'+visualViewports.map(dimensions).join('、')+'核对'+
      (pages.length===1?'「'+text(pages[0].title)+'」':pages.length+' 个页面')+'的布局。');
  }
  return {findings,notes,receipt};
}
// end
