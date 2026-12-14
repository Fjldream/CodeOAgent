// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
import {buildPreviewDocument} from './preview-build.js';
import {mountedVueFiles,pointNamesInFile,projectPageLayout} from './variable-usage.js';
import {pageCopy} from './visual-review.js';
import {extractDataRequirements} from './data-requirements.mjs';
import {dataLabels,validateReadings} from './data-validation.mjs';
import probe from './data-probe.js?raw';

// No real point snapshot or user interaction is supplied to this short-lived preview.
function samplePage(files,bindings,labels,signal) {
  signal.throwIfAborted();
  const id=crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint32Array(4))].join('-');
  const documentCopy=buildPreviewDocument(files,id,{...bindings,schema:bindings?.schema ?? 2},undefined,true);
  if (documentCopy.issues.length) return {findings:documentCopy.issues};
  const frame=document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex=-1;
  frame.style.cssText='position:fixed;left:0;top:0;z-index:-1;opacity:0.001;pointer-events:none;border:0;width:1440px;height:900px;max-width:none;max-height:none';
  return new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    let started=false,closed=false;
    function finish(value,error) {
      if (closed) return;
      closed=true;
      clearTimeout(timeout);
      signal.removeEventListener('abort',cancel);
      window.removeEventListener('message',receive);
      channel.port1.close();
      channel.port2.close();
      frame.remove();
      if (error) reject(error); else resolve(value);
    }
    function cancel() {
      finish(null,signal.reason || new DOMException('已停止数据验收','AbortError'));
    }
    function receive(event) {
      if (event.source!==frame.contentWindow || event.data?.channel!=='kf-vue-preview' || event.data.buildId!==id) return;
      if (event.data.event==='error') return finish({manual:'预览未能启动'});
      if (started || event.data.event!=='ready') return;
      started=true;
      frame.contentWindow.postMessage({channel:'kf-data-review',labels},'*',[channel.port2]);
    }
    channel.port1.onmessage=({data})=>{
      if (!Array.isArray(data?.rows) || data.manual || data.rows.length>200 ||
          data.rows.some(row=>!labels.includes(row?.label) || typeof row.text!=='string' || row.text.length>500))
        return finish({manual:'未取得稳定、完整的读数'});
      finish({rows:data.rows});
    };
    const timeout=setTimeout(()=>finish({manual:'等待画面数据超时'}),9000);
    window.addEventListener('message',receive);
    signal.addEventListener('abort',cancel,{once:true});
    frame.srcdoc=documentCopy.html.replace('<div id="app">',()=>'<script>'+probe+'<'+'/script><div id="app">');
    document.body.append(frame);
  });
}

function scopes(files,changed) {
  const layout=projectPageLayout(files);
  const all=layout.pages || [{id:'home',title:'首页',file:layout.home}];
  const pages=all.map(page=>{
    const owners=mountedVueFiles(files,page.file);
    const paths=changed.filter(file=>owners.has(file) && /\.(vue|js)$/.test(file));
    return {page,paths};
  });
  const affected=pages.filter(({paths})=>paths.length);
  return {layout,pages:affected.length?affected:pages};
}

function summary(result) {
  const notes=[];
  if (result.passed.length) {
    const kinds=[...new Set(result.passed.map(test=>test.check))];
    const fields=new Set(result.passed.map(test=>test.label));
    notes.push('已在模拟预览核对 '+fields.size+' 个字段的'+kinds.join('、')+'。');
  }
  if (result.manual.length) {
    const additional=result.manual.length>3?'等 '+result.manual.length+' 项':'';
    notes.push('请手动核对'+additional+'，'+result.manual.slice(0,3).map(note=>note.replace(/。$/u,'')).join('，')+'。');
  }
  return notes;
}

export function createDataAcceptance({goal,supplements=[],previous}) {
  // The expectation is fixed by this turn, independently of the model's plan or repair.
  const text=[goal,...supplements.map(note=>note.split('客户答复：').at(-1))].join('\n');
  const requirements=extractDataRequirements(text);
  const labels=dataLabels(requirements);
  const guards=new Map((previous?.guards || []).filter(g=>labels.includes(g.label)).map(g=>[g.label,g.file]));
  let notes=[];

  async function inspect(files,changed,bindings,signal,step) {
    signal.throwIfAborted();
    notes=[];
    if (!labels.length) {
      notes=summary({passed:[],manual:requirements.manual});
      return [];
    }
    if (labels.length>80) {
      notes=['待核对的数据字段超过 80 个，请分组验收。'];
      return [];
    }
    const {layout,pages}=scopes(files,changed);
    const rows=[],manual=[];
    step('核对页面数据',labels.join('、').slice(0,280),'running','preview');
    for (const {page,paths} of pages) {
      const sample=await samplePage(pageCopy(files,layout,page),bindings,labels,signal);
      signal.throwIfAborted();
      if (sample.findings) return sample.findings;
      if (sample.manual) {
        manual.push('「'+page.title+'」'+sample.manual);
        continue;
      }
      const bound=bindings?.variables?.length>0 && [...mountedVueFiles(files,page.file)].some(path=>
        /\.(?:vue|js)$/.test(path) && (pointNamesInFile(files,path).length || files[path]?.includes('@kf/client')));
      for (const row of sample.rows) {
        // Never allow a path from preview code to expand the scope of a repair.
        const owner=paths.includes(row.file) ? row.file : paths.includes(page.file) ? page.file :
          paths.length===1 ? paths[0] : undefined;
        rows.push({label:row.label,text:row.text,file:owner,bound});
      }
    }
    const result=validateReadings(requirements,rows);
    result.manual.unshift(...manual);
    const findings=[];
    for (const issue of result.findings) {
      if (!issue.file) {
        result.manual.push(issue.message.split('。')[0]);
        continue;
      }
      guards.set(issue.label,issue.file);
      findings.push(issue);
    }
    // A "fix" that removes the value, or makes it impossible to verify, is not a successful repair.
    for (const [label,file] of guards) {
      if (findings.some(f=>f.label===label) || result.passed.some(p=>p.label===label)) continue;
      findings.push({file,signature:'data/'+label+'/missing',
        message:'数据核对「'+label+'」修复后缺少可验证的读数，请恢复原字段并按用户要求展示。'});
    }
    if (findings.length) {
      step('页面数据不符合要求',findings.map(issue=>issue.message).join('\n').slice(0,1400),'failed','preview');
    } else {
      notes=summary(result);
      step(result.manual.length?'部分数据待核对':'页面数据核对通过',notes.join('\n'),'done','preview');
    }
    return findings;
  }
  return {inspect,get notes(){return notes;},get expected(){
    if (guards.size) return {guards:Array.from(guards,([label,file])=>({label,file}))};
  }};
}
// end
