// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import type {DatabaseSync} from 'node:sqlite';
import type {Store} from './store.ts';
import {HttpError, type Context} from './shared.ts';
import {planDescription} from './plan-goal.ts';

export const headings={goal:'业务目标',conditions:'已有条件',scope:'首期范围',route:'工程路线',pending:'待确认项',acceptance:'验收方法'} as const;
export type Section=keyof typeof headings;
export type Draft=Record<Section,string[]>;
export type WorkspaceAction='host-clarify'|'alarm-history-guide'|'collection-guide'|'node-example'|'client-contract'|'adopt'|'revoke'|'discuss'|'read'|'draft'|'revise'|'show'|'confirm'|'clarify'|'alarm-inventory'|'alarm-status';
export type WorkspaceIntent={action:WorkspaceAction;version?:number;name?:string;sections?:Section[];references?:{kind:'alarm'|'calculation'|'collection'|'datasource'|'client';name:string}[]};
const actions:WorkspaceAction[]=['host-clarify','alarm-history-guide','collection-guide','node-example','client-contract','adopt','revoke','discuss','read','draft','revise','show','confirm','clarify','alarm-inventory','alarm-status'];
export function workspaceIntent(raw:any,quote:string):WorkspaceIntent|undefined {
  if (!raw || !actions.includes(raw.action)) return;
  // Parse the customer's version token even if intent classification omits it. Never upgrade an explicit reference.
  const numbers=[...quote.normalize('NFKC').matchAll(/(?:\bv\s*|版本\s*|第\s*)(\d+)(?:\s*版)?|(\d+)\s*版/gi)].map(m=>Number(m[1]??m[2]));
  const chinese=[...quote.matchAll(/第([一二两三四五六七八九十]+)版/g)].map(m=>{
    const digits='〇一二三四五六七八九';
    const [a,b]=m[1].replace('两','二').split('十');
    return b===undefined ? digits.indexOf(a) : (a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0);
  });
  const versions=[...new Set([...numbers,...chinese])];
  if (['confirm','show','revise'].includes(raw.action) && (versions.length>1 || versions.some(n=>!Number.isSafeInteger(n) || n<1) ||
      (!versions.length && /上一版|旧版|之前那版|最初那版|前一版/.test(quote)))) return {action:'clarify'};
  const version=versions[0] ?? (Number.isSafeInteger(raw.version) && raw.version>0 && quote.includes(String(raw.version)) ? raw.version : undefined);
  const name=typeof raw.name==='string' && raw.name.trim() && quote.includes(raw.name) ? raw.name : undefined;
  const sections=Array.isArray(raw.sections)?raw.sections.filter((s:any)=>Object.hasOwn(headings,s)):undefined;
  const references=Array.isArray(raw.references)?raw.references.filter((r:any)=>r && ['alarm','calculation','collection','datasource','client'].includes(r.kind) && typeof r.name==='string' && r.name && quote.includes(r.name)):undefined;
  return {action:raw.action,version,name,sections,references};
}
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
export const workspaceInstruction='每项直接返回 action 字段。客户已明确采用、修改或撤销跨会话业务决定用 adopt/revoke；就方案选择试探或讨论利弊用 discuss，仅讨论，单次参数、脚本或会话进度不能保存。问方案背景、已定范围或待定项用 read。明确要一份可修改确认的方案/草案用 draft，看当前草稿用 show，要求修订已有草稿用 revise，明确同意这份草稿用 confirm（version 只填本轮明说的数字）。指代不清用 clarify。可依据 workspaceHints 和近期对话判断。草稿在讨论修改期间，先 revise，不能提前采用。系统怎么搭的一般咨询仍走原规划。先明确采用业务决定又要脚本时分为两项，按本轮要求交付脚本；明确要求配套调用时才提供 HTTP 请求体和预期回包。已有接口查询仍走原逻辑。一次声明多个决定合为一个 adopt。明确采用决定并要求按此出稿，分别返回 adopt 和 draft 两个交付。查报警工程所有已存条件且无指定点时用 alarm-inventory。查某个报警工程的完成情况、词典与连接等同一工程的现状合为一个 alarm-status（仅查当前配置）。只有跨工程的个人方案进度才取 ordinary。明确说出目标报警工程时 name 摘录原名。按点查规则、运行事件继续走原工具。只有用户明确要求开始、继续实际实施或答复进行中任务的追问才填 implementation:true。';
// end
export function initializeBackground(db:DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS plan_note_events(
      plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, version INTEGER NOT NULL,
      slot TEXT NOT NULL, section TEXT NOT NULL, body TEXT NOT NULL, source TEXT NOT NULL, run TEXT REFERENCES runs(id) ON DELETE SET NULL,
      origin TEXT REFERENCES chats(id) ON DELETE SET NULL, context TEXT NOT NULL, dependencies TEXT NOT NULL,
      PRIMARY KEY(plan,version,slot));
    CREATE TABLE IF NOT EXISTS plan_draft_versions(
      plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, version INTEGER NOT NULL,
      sequence INTEGER NOT NULL, background INTEGER NOT NULL, description INTEGER NOT NULL,
      body TEXT NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, origin TEXT REFERENCES chats(id) ON DELETE SET NULL,
      context TEXT NOT NULL, dependencies TEXT NOT NULL, PRIMARY KEY(plan,version));
    CREATE TABLE IF NOT EXISTS plan_draft_views(
      chat TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE, version INTEGER NOT NULL);
  `);
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
  db.exec(`CREATE TABLE IF NOT EXISTS plan_draft_technical_sources(
    plan TEXT NOT NULL, version INTEGER NOT NULL, sources TEXT NOT NULL, PRIMARY KEY(plan,version),
    FOREIGN KEY(plan,version) REFERENCES plan_draft_versions(plan,version) ON DELETE CASCADE)`);
  // end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  db.exec(`CREATE TABLE IF NOT EXISTS plan_draft_decisions(
    plan TEXT NOT NULL, version INTEGER NOT NULL, edits TEXT NOT NULL, PRIMARY KEY(plan,version),
    FOREIGN KEY(plan,version) REFERENCES plan_draft_versions(plan,version) ON DELETE CASCADE)`);
// end
}
type Note={id:string;section:Section;text:string;version:number;source:string;run?:string;origin:string|null};
type Guard=(row:any)=>Promise<boolean>;
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
type DraftView={edits?:Change[];technicalSources?:string[];version:number;body:Draft;confirmed:boolean;description:number;background:number};
// end
export function workspaceVersions(store:Store,owner:string,plan:string) {
  const desc=planDescription(store,owner,plan);
  const notes=Number(store.db.prepare('SELECT MAX(version) AS v FROM plan_note_events WHERE plan=?').get(plan)?.v??0);
  const d=store.db.prepare('SELECT version,sequence FROM plan_draft_versions WHERE plan=? ORDER BY version DESC LIMIT 1').get(plan);
  return {sequence:Math.max(notes,Number(d?.sequence??0)),notes,draft:Number(d?.version??0),description:desc.version};
}
export async function visibleWorkspace(store:Store,owner:string,plan:string,chat:string,canRead:Guard) {
  if (store.chat(owner,chat).plan!==plan) throw new HttpError(404,'对话不属于该方案');
  const versions=workspaceVersions(store,owner,plan);
  const notes:Note[]=[];
  const dependencies:Context[]=[];
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const noteDependencies=new Map<string,Context[]>();
  function include(row:any) {
    const refs=[JSON.parse(row.context),...JSON.parse(row.dependencies)];
    noteDependencies.set(String(row.slot),refs);dependencies.push(...refs);
  }
// end

  for (const row of store.db.prepare(`SELECT * FROM (SELECT *,rowid AS written,row_number() OVER(PARTITION BY slot ORDER BY version DESC) AS pos
    FROM plan_note_events WHERE plan=?) WHERE pos=1 AND body!='' ORDER BY version,written`).all(plan)) {
    if (!await canRead(row)) continue;
    notes.push({id:String(row.slot),section:row.section as Section,text:String(row.body),version:Number(row.version),source:String(row.source),run:row.run ? String(row.run):undefined,origin:row.origin ? String(row.origin):null});
    include(row);
  }
  const row=store.db.prepare('SELECT * FROM plan_draft_versions WHERE plan=? AND version=?').get(plan,versions.draft);
  let draft:DraftView|undefined;
  let draftDependencies:Context[]=[];
  if (row && await canRead(row)) {
    draft={version:Number(row.version),body:JSON.parse(String(row.body)),confirmed:!!row.confirmed,description:Number(row.description),background:Number(row.background)};
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const decisions=store.db.prepare('SELECT edits FROM plan_draft_decisions WHERE plan=? AND version=?').get(plan,draft.version);
    if(decisions)draft.edits=JSON.parse(String(decisions.edits));
// end
    const technical=store.db.prepare('SELECT sources FROM plan_draft_technical_sources WHERE plan=? AND version=?').get(plan,draft.version);
    if (technical) draft.technicalSources=JSON.parse(String(technical.sources));
    // end
    draftDependencies=[JSON.parse(String(row.context)),...JSON.parse(String(row.dependencies))];
  }
  const seen=Number(store.db.prepare('SELECT version FROM plan_draft_views WHERE chat=?').get(chat)?.version??0);
  return {versions,notes,draft,seen,noteDependencies,dependencies,draftDependencies,description:planDescription(store,owner,plan).text};
}
export type Workspace=Awaited<ReturnType<typeof visibleWorkspace>>;
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
// Project only already prepared changes; their predicted revision is checked in the same transaction at publication.
export function afterDecision(ws:Workspace,op:Operation,chat:string,context:Context,dependencies:Context[]):Workspace {
  if(op.type!=='adopt' && op.type!=='revoke')return ws;
  const version=ws.versions.sequence+1;
  const notes=new Map(ws.notes.map(n=>[n.id,n]));
  const refs=new Map(ws.noteDependencies);
  op.changes.forEach((change,i)=>{
    const id=change.id||version+'-'+i;
    if(change.text){
      notes.set(id,{id,section:change.section,text:change.text,version,source:'用户决定',origin:chat});
      refs.set(id,[context,...dependencies]);
    }else{notes.delete(id);refs.delete(id);}
  });
  return {...ws,notes:[...notes.values()],noteDependencies:refs,dependencies:[...refs.values()].flat(),
    versions:{...ws.versions,notes:version,sequence:version}};
}

// end
export function formatDraft(draft:DraftView) {
  return ['**方案草稿 v'+draft.version+' · '+(draft.confirmed?'已确认':'待确认')+'**',
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
    ...Object.entries(headings).map(([key,title])=>'**'+title+'**\n'+(draft.body[key as Section].map(s=>'- '+s).join('\n') || (key==='pending'?'暂无待确认项':'待定')))].join('\n\n');
// end
}
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
export function selectBackground(ws:Workspace,request:{question:string;alarm?:boolean;points?:string[];sections?:Section[];subjects?:string[]}):Workspace{
  const points=(request.points??[]).filter(Boolean);
  const terms=(text:string):string[]=>text.match(/[A-Za-z_$][A-Za-z0-9_$.-]*/g)??[];
  const identifiers=new Set(terms(request.question));
  const topics=request.subjects?.length ? request.subjects : (request.question.match(/报警|告警|采集|计算|报表|数据源|库存|入库|出库|计量/g)??[]);
  const notes=ws.notes.filter(note=>{
    if(request.sections?.length && !request.sections.includes(note.section))return false;
    const names=terms(note.text);
    if(request.alarm){
      const pointMatch=points.some(p=>names.includes(p) || (!terms(p).length && note.text.includes(p)));
      const otherTask=/报表|计算脚本|结算/u.test(note.text) && !/报警条件|报警限值|报警阈值|触发报警|恢复报警/u.test(note.text);
      if(pointMatch)return !otherTask;
      if(names.length || !/报警|告警/u.test(note.text) || /报表|计算脚本/u.test(note.text))return false;
      return /所有|全站|通用|全部|统一|只做|仅做/u.test(note.text);
    }
    if(request.sections?.length && !topics.length && !identifiers.size)return true;
    return names.some(n=>identifiers.has(n)) || topics.some(t=>note.text.includes(t));
  });
  const refs=new Map(notes.map(n=>[n.id,ws.noteDependencies.get(n.id)??[]]));
  return {...ws,notes,description:'',draft:undefined,draftDependencies:[],noteDependencies:refs,dependencies:[...refs.values()].flat()};
}
// end
export function formatBackground(ws:Workspace,sections?:Section[]) {
  const parts=Object.entries(headings).flatMap(([key,title])=>{
    if (sections?.length && !sections.includes(key as Section)) return [];
    const rows=ws.notes.filter(n=>n.section===key);
    return rows.length?['**'+title+'**\n'+rows.map(n=>'- '+n.text).join('\n')]:[];
  });
  return [ws.description && '**方案说明** '+ws.description,...parts].filter(Boolean).join('\n\n') || (ws.notes.length ? '这项内容尚未确定。' : '当前方案还没有已采用的共享背景。');
}
function validSection(key:string):key is Section {return Object.hasOwn(headings,key);}
export function draftPatch(raw:unknown,previous?:Draft):Draft {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) throw Error('草稿缺少分项内容。');
  const next={...previous} as Draft;
  const entries=Object.entries(raw);
  if (!entries.length) throw Error('未取得要修改的草稿内容。');
  for (const [key,value] of entries) {
    if (!validSection(key) || !Array.isArray(value) || value.length>14 ||
        value.some(v=>typeof v!=='string' || !v.trim() || v.length>1000)) throw Error('草稿分项格式有误。');
    next[key]=value.map(v=>v.trim());
  }
  if (Object.keys(headings).some(k=>!Object.hasOwn(next,k))) throw Error('草稿尚未覆盖六项内容。');
  return next;
}
// Recover a literal source replacement when the planner omitted its structured pair.
// Only compare the customer's previously adopted input with repeated text in the business goal.
export function sourceReplacement(request:string,prior:Draft,adopted:Note[],next:Draft) {
  const target=request.match(/(?:改成|改为|改用|换成|换用|替换为|调整为)\s*[「“]?([^，。；！？、」”\n]{2,60})/u)?.[1]?.trim();
  if (!target || JSON.stringify(prior.conditions)===JSON.stringify(next.conditions)) return [];
  const reference=adopted.filter(n=>n.section==='conditions').map(n=>n.text);
  const matches=new Set<string>();
  for (const line of prior.goal) for (const text of reference) {
    let longest='';
    for (let i=0;i<text.length;i++) for (let j=i+longest.length+1;j<=text.length;j++) {
      const piece=text.slice(i,j);
      if (!line.includes(piece)) break;
      longest=piece;
    }
    const term=longest.replace(/^(?:本方案|本期|首期|使用|采用|用|基于|以)+/u,'').trim();
    if (term.length>=3 && !target.includes(term) && prior.conditions.some(s=>s.includes(term)) &&
        !next.conditions.filter(s=>!/(?:不再|不使用|替代|替换|取消)/u.test(s)).some(s=>s.includes(term))) matches.add(term);
  }
  return [...matches].map(from=>({from,to:target}));
}
export function updateInheritedTerms(draft:Draft,prior:Draft,request:string,replacements:unknown) {
  if (!Array.isArray(replacements)) return draft;
  const result={...draft};
  for (const {from,to} of replacements.filter(pair=>pair && typeof pair==='object')) {
    if (typeof from!=='string' || typeof to!=='string' || from.trim().length<2 || from.length>80 || !to.trim() ||
        from===to || to.includes(from) || !request.includes(to) || !Object.values(prior).flat().some(line=>line.includes(from))) continue;
    for (const key of ['goal','scope'] as const) {
      result[key]=result[key].map(line=>line.includes(from) && !/(?:不再|不使用|取消)/u.test(line) ? line.replaceAll(from,to) : line);
    }
  }
  return result;
}
export type Change={section:Section; text:string;id?:string};
export function decisionChanges(raw:any,ws:Workspace,quote:string,action:'adopt'|'revoke'):Change[] {
  if (!Array.isArray(raw) || !raw.length || raw.length>24) throw Error('请说明要采用或撤销哪条决定。');
  const used=new Set<string>();
  return raw.map((item:any)=>{
    const existing=ws.notes.find(n=>n.id===item?.id);
    if (!item || !validSection(item.section) || (item.id && (!existing || used.has(item.id) || existing.section!==item.section)))
      throw Error('原决定尚未定位，请指定要改的内容。');
    if (item.id) used.add(item.id);
    if (action==='revoke' && (!existing || item.text)) throw Error('请指定要撤销的原决定。');
    if (item.text && (typeof item.text!=='string' || !item.text.trim() || !quote.includes(item.text) || item.text.length>700))
      throw Error('新决定需要能对应到本轮原话。');
    if (!existing && !item.text) throw Error('决定内容为空。');
    return {section:item.section,id:existing?.id,text:item.text||''};
  });
}
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
export type Operation={type:'adopt'|'revoke';changes:Change[]}|{type:'draft'|'revise';body:Draft;edits?:Change[];technicalSources?:string[];basedOn?:{notes:number;description:number}}|{type:'confirm'|'show';version:number};
// end
export function applyWorkspace(store:Store,owner:string,plan:string,chat:string,ws:Workspace,op:Operation,context:Context,dependencies:Context[],run?:string) {
  // Caller holds the same write transaction as the answer receipt.
  if (store.chat(owner,chat).plan!==plan) throw new HttpError(404,'对话不属于该方案');
  const current=workspaceVersions(store,owner,plan);
  if (current.sequence!==ws.versions.sequence || current.description!==ws.versions.description)
    throw new HttpError(409,'方案刚被修改，请重新查看当前版本后继续。');
  const seq=current.sequence+1;
  const rememberView=(v:number)=>store.db.prepare('INSERT INTO plan_draft_views(chat,version) VALUES(?,?) ON CONFLICT(chat) DO UPDATE SET version=excluded.version').run(chat,v);
  const refs=[JSON.stringify(context),JSON.stringify(dependencies)];
  function save(changes:Change[],source:string) {
    const insert=store.db.prepare('INSERT INTO plan_note_events(plan,version,slot,section,body,source,origin,context,dependencies,run) VALUES(?,?,?,?,?,?,?,?,?,?)');
    changes.forEach((n,i)=>insert.run(plan,seq,n.id || seq+'-'+i,n.section,n.text,source,chat,...refs,run??null));
  }
  if (op.type==='adopt' || op.type==='revoke') {
    save(op.changes,'用户决定');
    return op.type==='revoke'?'已撤销 '+op.changes.map(c=>ws.notes.find(n=>n.id===c.id)?.text).join('、')+'。':'已记入方案背景：'+op.changes.filter(c=>c.text).map(c=>c.text).join('；')+'。';
  }
  if (op.type==='draft' || op.type==='revise') {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const basis=op.basedOn??ws.versions;
    if(basis.notes!==current.notes || basis.description!==current.description)throw new HttpError(409,'生成草稿后背景已变化，请更新草稿。');
// end
    if (current.draft && !ws.draft) throw Error('当前草稿的工程引用不可见。');
    store.db.prepare('INSERT INTO plan_draft_versions(plan,version,sequence,background,description,body,origin,context,dependencies) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(plan,current.draft+1,seq,basis.notes,basis.description,JSON.stringify(op.body),chat,...refs);
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
    if (op.technicalSources?.length) store.db.prepare('INSERT INTO plan_draft_technical_sources(plan,version,sources) VALUES(?,?,?)')
      .run(plan,current.draft+1,JSON.stringify(op.technicalSources));
    // end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    if(op.edits?.length){
      if(op.edits.some(c=>!ws.notes.some(n=>n.id===c.id && n.section===c.section) ||
        !op.body[c.section].some(text=>text.includes(c.text))))throw Error('草稿未展示要修改的决定，请重新核对。');
      store.db.prepare('INSERT INTO plan_draft_decisions VALUES(?,?,?)').run(plan,current.draft+1,JSON.stringify(op.edits));
    }
// end
    rememberView(current.draft+1);
    return formatDraft({version:current.draft+1,body:op.body,confirmed:false,description:current.description,background:current.notes});
  }
  const d=ws.draft;
  if (!d || op.version!==d.version || current.draft!==op.version) throw Error('草稿版本不匹配，请先查看当前草稿。');
  if (op.type==='show') {rememberView(d.version);return formatDraft(d);}
  if (ws.seen!==d.version) throw Error('请先在本对话查看当前草稿，再确认该版本。');
  if (d.confirmed) return '方案草稿 v'+d.version+' 已确认。';
  if (current.notes!==d.background || current.description!==d.description) throw Error('生成草稿后背景已变化，请先更新草稿。');
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  const changes:Change[]=[...(d.edits??[])];
  for(const section of Object.keys(headings) as Section[]){
    const existing=ws.notes.filter(n=>n.section===section);
    // Only a displayed, explicit edit may replace a previously adopted decision.
    for(const text of new Set(d.body[section])){
      if(!existing.some(n=>n.text===text) && !changes.some(c=>c.section===section && c.text===text))changes.push({section,text});
    }
  }
// end
  save(changes,'已确认草稿 v'+d.version);
  store.db.prepare('UPDATE plan_draft_versions SET confirmed=1,sequence=? WHERE plan=? AND version=?').run(seq,plan,d.version);
  return '已确认方案草稿 v'+d.version+'，采用的内容已记入方案背景。'+(d.body.pending.length?'待确认项仍保留，可在新对话中查看。':'');
}
// end
