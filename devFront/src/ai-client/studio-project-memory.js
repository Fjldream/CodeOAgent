// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import {computed, ref, shallowRef} from 'vue';
import {loginPagePath} from '../../../dev/ai-client/src/login-page.mjs';
import {projectSources} from '../../../dev/ai-client/src/project-sources.mjs';
import {projectPageLayout, workspaceOutline} from './variable-usage.js';

// Stable identities for annotations only. The server authorizes access and checks both versions.
function fingerprint(parts) {
  let value = 2166136261;
  const text = JSON.stringify(parts);
  for (let i=0; i<text.length; i++) value = Math.imul(value ^ text.charCodeAt(i),16777619);
  return (value >>> 0).toString(36);
}

export function draftFacts(files, bindings) {
  const rows = [];
  function fact(kind,key,parts,identity) {
    const text = parts.filter(Boolean).join(' · ').slice(0,500);
    const sourceId = kind+'-'+fingerprint(key);
    rows.push({id:sourceId,kind,auto:true,sourceId,sourceHash:fingerprint([parts,identity]),text,sourceText:text});
  }
  const layout = projectPageLayout(files);
  const pages = layout.pages?.length ? [...layout.pages] : [{file:layout.home,title:'首页'}];
  if (files[loginPagePath] && !pages.some(page=>page.file===loginPagePath))
    pages.push({file:loginPagePath,title:'运行登录页'});
  const references = new Map();
  let outline = [];
  try { outline = workspaceOutline(files); } catch { /* A half-written page may not parse yet. */ }
  const modules = new Map(outline.map(row=>[row.file,row]));
  for (const {file,title,id} of pages) {
    if (!files[file]) continue;
    const reachable = new Set([file]);
    const components = [];
    for (const path of reachable) {
      const info = modules.get(path);
      if (!info) continue;
      for (const alias of info.points) {
        if (!references.has(alias)) references.set(alias,new Set());
        references.get(alias).add(title || file);
      }
      if (path !== file && path.endsWith('.vue')) components.push(path.split('/').pop());
      for (const dependency of info.uses) reachable.add(dependency);
    }
    fact('page',[file,id],[title, file, id && '标识 '+id, file===layout.home && layout.pages && '默认页',
      components.length && '组件 '+components.slice(0,10).join('、')],components);
  }
  const sources = projectSources(bindings);
  for (const source of sources) {
    const services = [['point','实时'],['history','历史'],['liveAlarm','报警'],['alarmArchive','历史报警']]
      .filter(([key])=>source[key]).map(([,label])=>label);
    if (source.source) fact('binding',['source',source.appId || source.source],
      ['数据源 '+source.source,services.join('、')],source.projectId);
  }
  const variables = [...(bindings.variables || [])];
  if (bindings.pressure?.tag && !variables.some(row=>row.alias==='pressure'))
    variables.push({...bindings.pressure,alias:'pressure'});
  for (const {alias,sourceId,source,tag,type,unit,ref} of variables) {
    const name = source || sources.find(row=>sourceId && row.point?.ref===sourceId)?.source;
    const usedBy = [...(references.get(alias) || [])];
    fact('binding',['variable',alias],[alias+' → '+[name,tag].filter(Boolean).join(' / '),type,unit,
      usedBy.length && '引用 '+usedBy.join('、')],[sourceId,ref,usedBy]);
  }
  return rows;
}

export function memoryRows(items,facts) {
  const overrides = new Map(items.filter(item=>item.sourceId).map(item=>[item.sourceId,item]));
  const rows = items.filter(item=>!item.sourceId);
  for (const fact of facts) {
    const saved = overrides.get(fact.sourceId);
    overrides.delete(fact.sourceId);
    rows.push(saved ? {...fact,id:saved.id,text:saved.text || fact.text,hidden:!saved.text,
      customized:!!saved.text,stale:!!saved.text && saved.sourceHash!==fact.sourceHash} : fact);
  }
  // Removed sources must never come back as manual instructions. Keep their notes available for cleanup.
  for (const saved of overrides.values()) rows.push({...saved,auto:true,stale:true,missing:true,
    hidden:!saved.text,customized:!!saved.text,text:saved.text || '来源已移除'});
  return rows;
}

export function memoryContext(version,rows) {
  const context = {version,requirements:[],todos:[],pages:[],bindings:[]};
  const groups = {requirement:'requirements',todo:'todos',page:'pages',binding:'bindings'};
  const remaining = {requirement:6000,todo:2000,page:3000,binding:5000};
  for (const row of rows) {
    if (row.hidden || row.done || row.missing) continue;
    const text = row.stale ? row.sourceText : row.text;
    if (!text) continue;
    // Never truncate a condition or a unit halfway through. New records come first.
    if (remaining[row.kind] < text.length || context[groups[row.kind]].length>=120) {
      context.omitted = (context.omitted || 0)+1;
      continue;
    }
    remaining[row.kind] -= text.length;
    context[groups[row.kind]].push(text);
  }
  return context;
}

export function confirmedDecision(question,response,answer) {
  if (!question?.key || question.mode==='permission' || question.operation) return;
  if (response?.action==='start' && question.mode==='confirm') return question.key.trim();
  if (response?.action==='answer' && answer.trim()) return question.key.trim()+' → '+answer.trim();
}

export function useProjectMemory({enabled,request,files,bindings,revision,turns,warn}) {
  const state = shallowRef({version:'0',items:[]});
  const open = ref(false), seed = ref(''), loading = ref(false), saving = ref(false), error = ref('');
  const facts = computed(()=>draftFacts(files.value,bindings.value));
  const rows = computed(()=>memoryRows(state.value.items,facts.value));
  let inFlight, pendingWrite;
  async function refresh() {
    if (!enabled) return false;
    if (pendingWrite) await pendingWrite.catch(()=>{});
    if (inFlight) return inFlight;
    loading.value = true;
    error.value = '';
    inFlight = request('GET').then(data=>{
      state.value = data;
      return true;
    }).catch(reason=>{
      error.value = reason.message || '无法读取工程记忆。';
      return false;
    }).finally(()=>{ loading.value = false; inFlight = null; });
    return inFlight;
  }
  function show(text='') {
    seed.value = text;
    open.value = true;
    void refresh();
  }
  async function change(action,entry) {
    if (!enabled || saving.value || loading.value) return false;
    const current = entry.id && rows.value.find(row=>row.id===entry.id);
    saving.value = true;
    error.value = '';
    try {
      if (entry.id && !current) throw Error('记录已变化，请刷新后再试。');
      const items = state.value.items.filter(row=>row.id!==entry.id);
      if (action==='save' || (action==='remove' && current.auto && !current.missing)) {
        if (current?.missing) throw Error('对应页面或点位已移除，请删除旧备注。');
        const kind = current?.kind || entry.kind;
        const id = entry.id || Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        items.unshift({id,kind,text:action==='remove' ? '' : entry.text.trim(),revision:revision.value,updatedAt:Date.now(),
          ...(kind==='todo' && {done:!!entry.done}),
          ...(current?.auto && {sourceId:current.sourceId,sourceHash:current.sourceHash})});
      }
      const cutoff = current && turns.value.at(-1)?.roundId;
      pendingWrite = request('PUT',{items,version:state.value.version,revision:revision.value,...(cutoff && {cutoff})});
      state.value = await pendingWrite;
      return true;
    } catch (reason) {
      error.value = reason.message || '工程记忆保存失败，请重试。';
      return false;
    } finally { pendingWrite = null; saving.value = false; }
  }
  async function confirm(text) {
    if (!enabled || !text || state.value.items.some(row=>row.kind==='requirement' && row.text===text)) return;
    if (text.length>500) return warn('确认内容较长，可在工程记忆中精简后保存。');
    if (!await change('save',{kind:'requirement',text})) warn(error.value || '确认内容未保存到工程记忆。');
  }
  function context(workingFiles=files.value) {
    if (!enabled) return;
    const current = workingFiles===files.value ? rows.value : memoryRows(state.value.items,draftFacts(workingFiles,bindings.value));
    return memoryContext(state.value.version,current);
  }
  const omitted = computed(()=>context()?.omitted || 0);
  return {enabled,open,seed,loading,saving,error,rows,omitted,show,refresh,change,confirm,context,cutoff:computed(()=>state.value.cutoff)};
}
// end
