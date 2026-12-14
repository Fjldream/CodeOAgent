// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
import {buildPreviewDocument} from './preview-build.js';
import {projectPageLayout,mountedVueFiles,pointNamesInFile} from './variable-usage.js';
import {pageCopy} from './visual-review.js';
import {exercise} from './operation-review.js';
import {dutyIntent,dutyKinds,hasDutyCode,resolveDutyTarget} from './duty-targets.mjs';
import simulator from './duty-simulator.js?raw';
import probe from './duty-probe.js?raw';

const titles={point:'写点',alarm:'报警确认'};
const cases={viewer:'巡检员只读',other:'未授权值班员只读',reject:'提交被拒绝',ok:'提交成功与实际回读',
  mismatch:'回读不一致',unavailable:'回读不可用',badQuality:'回读质量异常'};
const keyOf=(id,kind)=>JSON.stringify([id,kind]);
const short=value=>typeof value==='string' && value.length>0 && value.length<=240;
const valid=check=>['pass','fail','manual'].includes(check?.status) &&
  ['permission','target','submit','receipt','readback'].includes(check.key) && short(check.message);
function validate(check) {
  if (!valid(check)) return {manual:'未取得岗位操作结果'};
  const {key,status,message,file,label}=check;
  return {key,status,message,file:short(file)?file:undefined,label:short(label)?label:undefined};
}

// The probe and command recorder share a closure. Only fixture functions are exported to Vue.
function script(spec) {
  const payload=JSON.stringify(spec).replaceAll('<','\\u003c');
  return '(() => {\n'+simulator+'\n'+probe+'\ninstallDutyReview('+payload+');\n})();';
}

function plan(files,changed,bindings,intent,guards) {
  const layout=projectPageLayout(files);
  const pages=layout.pages || [{id:'home',title:'首页',file:layout.home}];
  const dependencies=pages.map(page=>({page,mounted:[...mountedVueFiles(files,page.file)]}));
  const inPage=new Set(dependencies.flatMap(item=>item.mounted));
  const shared=[...mountedVueFiles(files,layout.entry)].filter(path=>!inPage.has(path) && changed.includes(path));
  const touched=dependencies.map(({page,mounted})=>{
    // A shared action (header, navigation, etc.) only needs the default page to exercise it.
    const paths=page.id===(layout.defaultId || 'home')?[...mounted,...shared]:mounted;
    const scripts=paths.filter(path=>/\.(?:vue|js)$/u.test(path) && files[path]);
    return {page,mounted:scripts,paths:scripts.filter(path=>changed.includes(path))};
  }).filter(({page,paths})=>paths.length || [...guards.values()].some(guard=>guard.id===page.id));
  const tasks=[];
  for (const {page,mounted,paths} of touched) {
    const source=mounted.map(path=>files[path]).join('\n');
    const requested=touched.length===1 || intent.includes(page.title);
    const kinds=new Set(dutyKinds(source,requested?intent:''));
    for (const guard of guards.values()) if (guard.id===page.id) kinds.add(guard.kind);
    if (!kinds.size) continue;
    const aliases=[...new Set(mounted.flatMap(path=>pointNamesInFile(files,path)))];
    for (const kind of kinds) {
      const id=keyOf(page.id,kind),guard=guards.get(id);
      const owners=paths.filter(path=>hasDutyCode(files[path],kind));
      const file=owners.length===1?owners[0]:paths.includes(guard?.file)?guard.file:
        paths.includes(page.file)?page.file:paths.length===1?paths[0]:undefined;
      tasks.push({id,page,paths,kind,guard,file,...resolveDutyTarget(kind,bindings,intent,source,aliases,guard)});
    }
  }
  return {layout,tasks};
}

function guidance(target) {
  if (target.kind==='point') return '用 getSetpointPermission(source,alias).allowed 的异步结果限制入口。点击后调用 writePoint(source,alias,数值,{apply:true})，区分提交回执、拒绝、readback.value、质量异常和无法回读。';
  return '用 getAlarmPermission(source) 返回的 allowed 限制入口。按所选事件调用 ackAlarmCondition(source,row.id,备注,{apply:true})，区分提交、拒绝和待回读。仅 useAlarms(source) 中同一事件的 acknowledged 为真才显示已确认，显示来源错误。';
}
function issue(task,key,scenario,reason,file) {
  const {kind,page,target}=task;
  const caption='「'+page.title+'」'+titles[kind]+'（'+target.source+(kind==='point'?' / '+target.alias:'')+'）';
  return {file,signature:['duty',page.id,kind,key,scenario].join('/'),
    message:'岗位操作核对'+caption+'未通过，'+(cases[scenario] || '复查')+'。'+reason+' '+guidance(target)+
      '只修正当前文件相关交互，保留操作入口和现有绑定，禁止硬编码权限、模拟结果或绕过 KF。'};
}

export function createDutyAcceptance({goal,supplements=[],previous}={}) {
  const intent=dutyIntent(goal,supplements);
  const guards=new Map();
  for (const guard of previous?.guards || []) {
    if (short(guard?.id) && Object.hasOwn(titles,guard.kind) && short(guard.source) && short(guard.file))
      guards.set(keyOf(guard.id,guard.kind),guard);
  }
  let notes=[],coverage=[];
  async function inspect(files,changed,bindings,signal,step) {
    signal.throwIfAborted();
    notes=[];
    coverage=[];
    if (!guards.size && !dutyKinds('',intent).length && !Object.entries(files).some(([file,source])=>
      /\.(?:vue|js)$/u.test(file) && dutyKinds(source).length)) return [];
    const {layout,tasks}=plan(files,changed,bindings,intent,guards);
    if (!tasks.length && !guards.size) return [];
    const pending=[],lines=[],passed=[];
    step('核对岗位权限、提交结果与回读','仅在隔离模拟页操作，不向现场提交。','running','preview');
    function stop(finding) {
      step('岗位操作核对未通过',finding.message,'failed','preview');
      return [finding];
    }
    for (const [id,guard] of guards) {
      if (!tasks.some(task=>task.id===id))
        return stop({message:'岗位操作核对未通过，原页面或操作入口已丢失。',file:changed.includes(guard.file)?guard.file:undefined,
          signature:'duty/'+guard.id+'/'+guard.kind+'/missing'});
    }
    let remaining=4;
    for (const task of tasks.sort((a,b)=>Number(!!b.guard)-Number(!!a.guard))) {
      signal.throwIfAborted();
      const {page,kind,target,guard,file}=task;
      const caption='「'+page.title+'」'+titles[kind]+(target?' '+(kind==='point'?target.alias:target.source):'');
      if (!target || remaining<=0) {
        if (guard) return stop({message:'岗位操作核对中断，原有授权目标无法复验，已保留候选稿。'});
        pending.push(caption+'，'+(task.manual || '超出本轮实测范围'));
        continue;
      }
      remaining--;
      const id=crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint32Array(4))].join('-');
      const doc=buildPreviewDocument(pageCopy(files,layout,page),id,{...bindings,schema:2},undefined,true,undefined,undefined,true);
      if (doc.issues.length) return doc.issues;
      const scenarios=Object.keys(cases).filter(scene=>kind==='point' || scene!=='badQuality');
      const tested=[];
      let incomplete=false;
      // Bound concurrent frames and always give each permission/receipt its own clean mount.
      for (let i=0;i<scenarios.length;i+=2) {
        const checks=await Promise.all(scenarios.slice(i,i+2).map(async scenario=>({
          scenario,result:await exercise(doc.html,id,{},signal,{script:script({...target,scenario}),validate}),
        })));
        signal.throwIfAborted();
        for (const {scenario,result} of checks) {
          const owner=result.runtime?.file || result.file;
          const path=task.paths.includes(owner)?owner:file;
          const failure=result.runtime || result.status==='fail';
          const reason=result.runtime?'操作时出现运行错误。'+result.runtime.reason:result.manual || result.message;
          if (failure && path) {
            guards.set(task.id,{...target,id:page.id,file:path});
            return stop(issue(task,result.key || 'runtime',scenario,reason,path));
          }
          if (result.status!=='pass') {
            if (guard) return stop({message:'岗位操作核对无法复验之前的操作，已保留候选稿。'+reason});
            pending.push(caption+'，'+reason);
            incomplete=true;
            break;
          }
          tested.push({scenario,...result});
        }
        if (incomplete) break;
      }
      if (incomplete) continue;
      if (file) guards.set(task.id,{...target,id:page.id,file});
      for (const {scenario,label,message} of tested) {
        lines.push(caption+' · '+cases[scenario]+' · '+message);
        if (scenario==='ok' && label) coverage.push({id:page.id,label});
      }
      passed.push(caption);
    }
    if (passed.length) notes.push('已在隔离预览实测'+passed.join('、')+'。巡检员和未获授权的值班员只读，已核对授权后的提交成功、拒绝及实际回读，含不一致与不可用情况。未向现场提交。');
    if (pending.length) notes.push('以下岗位操作待手动核对，'+pending.slice(0,6).join('、')+'。');
    step(pending.length?'部分岗位操作待核对':'岗位操作核对通过',[...pending,...lines].join('\n').slice(0,2400),'done','preview');
    return [];
  }
  return {inspect,get notes(){return notes;},get coverage(){return coverage;},
    get expected(){if (guards.size) return {guards:[...guards.values()]};}};
}
// end
