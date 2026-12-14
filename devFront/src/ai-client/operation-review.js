// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
import {buildPreviewDocument} from './preview-build.js';
import {projectPageLayout,mountedVueFiles} from './variable-usage.js';
import {pageCopy} from './visual-review.js';
import {operationIntent} from './operation-intent.mjs';
import journey from './journey-probe.js?raw';
import probe from './operation-probe.js?raw';

const script='(() => {\n'+journey+'\n'+probe+'\n})();';
const names={detail:'详情跳转',return:'返回原页',filter:'筛选结果',page:'分页记录',keepFilter:'返回保留筛选',keepPage:'返回保留分页',reenter:'再次进入详情'};
const subject=key=>names[key] || '按钮「'+key.slice(7)+'」';
const controls=/<(?:el-)?(?:button|link|pagination|input|select|table|a)\b|role=["'](?:button|link|row)|@click|详情|返回列表/iu;
const detailPage=page=>/详情|明细|详细信息|detail/iu.test(page.id+' '+page.title);
const validKey=key=>typeof key==='string' && (Object.hasOwn(names,key) || /^button\/[^\r\n]{1,32}$/u.test(key));
const plain=value=>typeof value==='string' && value.length<=220;
const message=(page,key,description,file)=>({file,signature:'operation/'+page.id+'/'+key,
  message:'业务操作核对「'+page.title+'」'+subject(key)+'未通过，'+description+'请只修复相关行为，保留原有操作入口及其他功能。'});

// Only the built mock document has the probe. No bridge to live KF or to the user's preview.
// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
export function exercise(html,id,spec,signal,duty) {
// end
  signal.throwIfAborted();
  const frame=document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex=-1;
  frame.style.cssText='position:fixed;left:0;top:0;z-index:-1;opacity:0.001;pointer-events:none;border:0;width:1440px;height:900px;max-width:none;max-height:none';
  return new Promise((resolve,reject)=>{
    const {port1,port2}=new MessageChannel();
    let started=false,closed=false;
    function finish(value,error) {
      if (closed) return;
      closed=true;
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      window.removeEventListener('message',receive);
      port1.close();
      port2.close();
      frame.remove();
      if (error) reject(error);
      else resolve(value);
    }
    function abort() { finish(null,signal.reason || new DOMException('已停止操作核对','AbortError')); }
    function receive(event) {
      if (event.source!==frame.contentWindow || event.data?.channel!=='kf-vue-preview' || event.data.buildId!==id) return;
      if (event.data.event==='error') {
        const fault=event.data.data;
        if (started && plain(fault?.file) && typeof fault.message==='string')
          return finish({runtime:{file:fault.file,reason:fault.message.replace(/\s+/gu,' ').slice(0,120)}});
        return finish({manual:'预览运行异常'});
      }
      if (started || event.data.event!=='ready') return;
      started=true;
      // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
      if (duty) return frame.contentWindow.postMessage({channel:'kf-duty-review'},'*',[port2]);
      // end
      frame.contentWindow.postMessage({channel:'kf-operation-review',...spec},'*',[port2]);
    }
    port1.onmessage=({data})=>{
      // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
      if (duty) return finish(duty.validate(data));
      // end
      if (!Array.isArray(data?.checks) || data.checks.length>48 || !Array.isArray(data.names) || data.names.length>32 ||
          data.names.some(name=>!plain(name) || !validKey('button/'+name)) ||
          data.checks.some(check=>!validKey(check?.key) || !plain(check.description) ||
            !['pass','fail','manual'].includes(check.status) || (spec.action ? check.key!=='button/'+spec.action.name : (!Object.hasOwn(names,check.key) && check.status!=='manual'))))
        return finish({manual:'未取得完整的操作结果'});
      finish(data);
    };
    // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
    const timer=setTimeout(()=>finish({manual:'等待操作结果超时'}),duty || spec.action?7000:20000);
    // end
    signal.addEventListener('abort',abort,{once:true});
    window.addEventListener('message',receive);
    // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
    frame.srcdoc=html.replace('<div id="app">',()=>'<script>'+(duty?.script || script)+'<'+'/script><div id="app">');
    // end
    document.body.append(frame);
  });
}

function planPages(files,changed,intent,guards) {
  const layout=projectPageLayout(files);
  const pages=(layout.pages || [{id:'home',title:'首页',file:layout.home}]).map(({id,title,file})=>({id,title,file}));
  const related=pages.map(page=>{
    const mounted=mountedVueFiles(files,page.file);
    const paths=changed.filter(path=>mounted.has(path) && /\.(?:vue|js)$/u.test(path));
    const interactive=[...mounted].some(path=>/\.vue$/u.test(path) && controls.test(files[path]));
    return {page,paths,interactive};
  });
  const detailChanged=related.some(({page,paths})=>detailPage(page) && paths.length);
  const shared=changed.includes(layout.entry) || changed.includes(layout.registry);
  const scopes=related.filter(({page,paths,interactive})=>
    guards.some(guard=>guard.id===page.id) ||
    (paths.length && (interactive || intent.required.length || intent.buttons.length)) ||
    (shared && interactive) || (detailChanged && !detailPage(page) && (interactive || page.id===layout.defaultId)));
  return {layout,pages,scopes};
}

export function createOperationAcceptance({goal,supplements=[],previous}) {
  const intent=operationIntent(goal,supplements);
  const guards=new Map();
  const guardId=(id,key)=>JSON.stringify([id,key]);
  for (const guard of previous?.guards || []) {
    if (validKey(guard?.key) && plain(guard.id) && plain(guard.file)) guards.set(guardId(guard.id,guard.key),guard);
  }
  let notes=[],covered=new Set();
  // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
  async function inspect(files,changed,bindings,signal,step,dutyCoverage=[]) {
  // end
    signal.throwIfAborted();
    notes=[];
    covered=new Set();
    const {layout,pages,scopes}=planPages(files,changed,intent,[...guards.values()]);
    if (!scopes.length && !guards.size) return [];
    const unavailable=new Set(),blocked=new Set();
    const passed=new Map(),pending=new Set(),findings=new Map(),seenButtons=new Set(),attempted=new Set();
    const requireCheck=(page,key,file)=>{
      if (file) guards.set(guardId(page.id,key),{id:page.id,key,file});
    };
    const output=(page,paths,result,action)=>{
      const prefix='「'+page.title+'」';
      if (result.runtime) {
        const {file,reason}=result.runtime;
        const key=action ? 'button/'+action.name : 'runtime';
        const description=(action?'点击「'+action.name+'」':'实测页面操作')+'时出现运行错误「'+reason+'」。';
        if (!paths.includes(file) && !pages.some(target=>detailPage(target) && target.file===file && changed.includes(file)))
          return pending.add(prefix+description);
        blocked.add(page.id);
        findings.set(guardId(page.id,key),{file,signature:'operation/'+page.id+'/'+key,
          message:'业务操作核对'+prefix+description+'请检查此文件中对应的处理函数。'});
        if (action) requireCheck(page,key,file);
        return;
      }
      if (result.manual) {
        unavailable.add(page.id);
        return pending.add(prefix+result.manual);
      }
      for (const {key,status,description,owner,file} of result.checks) {
        const id=guardId(page.id,key);
        attempted.add(key);
        if (status==='manual') {
          if (key.startsWith('button/')) seenButtons.add(key.slice(7));
          // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
          if (key.startsWith('button/') && dutyCoverage.some(item=>item.id===page.id && item.label===key.slice(7))) continue;
          // end
          pending.add(prefix+description);
          continue;
        }
        // A sandbox hint can never add a file to the set of permitted repairs.
        const target=[file,owner].find(path=>paths.includes(path) ||
          (changed.includes(path) && pages.some(other=>other.file===path && detailPage(other)))) ||
          (!file && !owner && paths.includes(page.file) ? page.file : undefined);
        if (status==='fail') {
          if (!key.startsWith('button/')) blocked.add(page.id);
          if (!target) pending.add(prefix+description);
          else {
            findings.set(id,message(page,key,description,target));
            requireCheck(page,key,target);
          }
        } else if (!findings.has(id)) {
          covered.add(key);
          passed.set(id,prefix+description);
          requireCheck(page,key,target);
        }
      }
    };
    step('实测关键业务操作',scopes.map(({page})=>page.title).join('、'),'running','preview');
    let remaining=8;
    for (const {page,paths} of scopes.slice(0,10)) {
      signal.throwIfAborted();
      const id=crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint32Array(4))].join('-');
      const doc=buildPreviewDocument(pageCopy(files,layout,page),id,{...bindings,schema:2},undefined,true);
      if (doc.issues.length) return doc.issues;
      const required=[...new Set([...intent.required,...[...guards.values()].filter(guard=>guard.id===page.id).map(guard=>guard.key)])];
      // Only forward the flags needed for route discovery. Keep the full conversation in the host.
      const requestedBack=/返回按钮|[点按].{0,5}返回(?:列表|首页|原页)|[「“]返回/u.test(intent.goal);
      const spec={buttons:intent.buttons,page,pages,required,goal:requestedBack?'返回按钮':''};
      const run=action=>exercise(doc.html,id,{...spec,action},signal);
      const discovery=await run();
      output(page,paths,discovery);
      if (discovery.manual || discovery.runtime) continue;
      // Each button starts from a fresh copy so previous clicks cannot mask a broken result.
      const actions=discovery.names.map(name=>intent.forControl(name))
        .sort((left,right)=>Number(!!right.expected)-Number(!!left.expected));
      for (const action of actions) {
        seenButtons.add(action.name);
        if (remaining<=0) { pending.add('超出本次实测范围的按钮'); continue; }
        remaining--;
        output(page,paths,await run(action),action);
      }
    }
    signal.throwIfAborted();
    if (scopes.length>10) pending.add('超出本次实测范围的页面');
    const origins=scopes.filter(scope=>!detailPage(scope.page) && scope.paths.length);
    const source=origins.length===1 && origins[0];
    const missing=(key,description,definite)=>{
      const file=source && source.paths.includes(source.page.file) && source.page.file;
      if (!file || !definite || unavailable.size || scopes.length>10 || findings.size) return pending.add(description);
      findings.set(guardId(source.page.id,key),message(source.page,key,description+'。',file));
      requireCheck(source.page,key,file);
    };
    for (const action of intent.buttons) {
      // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
      if (dutyCoverage.some(item=>item.label===action.name)) continue;
      // end
      if (!seenButtons.has(action.name)) missing('button/'+action.name,'没有找到「'+action.name+'」按钮',!!action.expected);
    }
    for (const key of intent.required) {
      if (attempted.has(key)) continue;
      const explicit=key==='detail' && /(?:点|打开|进入|跳转|查看).{0,12}(?:详情|明细)/u.test(intent.goal);
      missing(key,'未能实测'+subject(key),explicit && intent.required.includes('return'));
    }
    // Checkpoints retain the exact operations across local fixes, later visual/data fixes and reconnects.
    for (const [id,guard] of guards) {
      if (findings.has(id) || passed.has(id) || (blocked.has(guard.id) && findings.size && !guard.key.startsWith('button/'))) continue;
      if (unavailable.has(guard.id)) {
        const reason='暂时无法重新验证'+subject(guard.key)+'，已保留候选稿，请接回任务复查。';
        step('操作复核中断',reason,'failed','preview');
        return [{message:reason}];
      }
      const page=pages.find(target=>target.id===guard.id) || {id:guard.id,title:guard.id};
      findings.set(id,message(page,guard.key,'修复后无法再次验证原操作，请恢复可用入口及可核对的结果。',
        changed.includes(guard.file) ? guard.file : undefined));
    }
    if (findings.size) {
      step('业务操作核对未通过',[...findings.values()].map(issue=>issue.message).join('\n').slice(0,1400),'failed','preview');
      return [...findings.values()];
    }
    const lines=[...passed.values()];
    if (lines.length) {
      const captions=[];
      for (const {page} of scopes) {
        const entries=[...passed].filter(([id])=>JSON.parse(id)[0]===page.id);
        if (!entries.length) continue;
        const actions=entries.map(([id,value])=>{
          const key=JSON.parse(id)[1];
          if (key.startsWith('button/')) return value.slice(page.title.length+2).replace(/。$/u,'');
          return subject(key);
        });
        captions.push('「'+page.title+'」的'+actions.join('、'));
      }
      notes.push('已在模拟预览实测'+captions.slice(0,3).join('，')+(captions.length>3?'等 '+captions.length+' 个页面，详见执行步骤':'')+'。');
    }
    if (pending.size) notes.push('以下操作待手动核对，'+[...pending].slice(0,6).join('、')+'。');
    step(pending.size?'部分操作待核对':lines.length?'业务操作核对通过':'未发现可实测的关键操作',
      [...lines,...pending].join('\n').slice(0,1800),'done','preview');
    return [];
  }
  function mergeNotes(legacy) {
    const mapping={'筛选':'filter','分页':'page'};
    return legacy.flatMap(note=>{
      const omitted=/^未提供可验证的模拟条件，请手动核对(.+)。$/u.exec(note);
      if (!omitted) return [note];
      const other=omitted[1].split('、').filter(label=>!covered.has(mapping[label]));
      return other.length?['未提供可验证的模拟条件，请手动核对'+other.join('、')+'。']:[];
    }).concat(notes);
  }
  return {inspect,mergeNotes,get notes(){return notes;},get expected(){
    if (guards.size) return {guards:[...guards.values()]};
  }};
}
// end
