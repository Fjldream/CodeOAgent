// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
import { ClientError } from './project-store.mjs';
import {validSourcePath as sourcePath} from './project-assets.mjs';
import { applyFragmentChanges } from './chat.mjs';
import { generatePointEdit } from './point-edit.mjs';

const businessVue = path => sourcePath(path) && path.endsWith('.vue') && path !== 'src/KfLocalForm.vue';
const fail = message => { throw new ClientError(422, message); };
const list = (value, limit) => Array.isArray(value) && value.length <= limit;
const short = (value, limit) => typeof value === 'string' && value.length <= limit;

export const planPrompt = [
  '先理解客户本轮要交付什么，区分新增、修改、仅保留、咨询。历史对话用于消解指代。本轮提到保留的对象不能列作修改目标或数据接入要求。',
  'outline 是当前编辑器各 Vue 文件的路径、标题、引用和变量。请按页面语义选文件。同一目标确实有多个合理候选才在 message 询问。只输出一个 JSON 对象。',
  '格式 {"intent":"edit|answer|clarify","message":"简短中文","keep":["要原样保留的已有文件路径"],"read":["仅咨询需要阅读的文件"],"tasks":[{"file":"完整路径","kind":"create|patch","instruction":"该文件具体交付和与其他文件的接口","data":"none|realtime|history","points":["客户本轮要求接入的工程变量或来源点名"]}]}。',
  '咨询选 answer，即使请求中提到查询、历史或代码。存在歧义选 clarify。两者 tasks 为空。编辑只列实际需要改的文件，一个文件只列一次。保留范围若只是同一文件的一部分，将保留要求写进该文件 instruction，不把整个文件列入 keep。',
  '新增功能优先复用工程现有控件、文件和入口。业务子页放 src/pages 或 src/components。新可见页面必须安排已有入口挂载及导航。跨文件先列独立组件，最后列使用这些组件的文件，明确 props/emits、默认导入、显示条件。不要虚构文件。选区内只能修改该元素，若任务需要超出选区先澄清。',
  // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
  'points 仅填写客户要查的工程变量或来源点。质量、源时间、报警来源、事件字段属于公共能力，单独配置的报警来源不占工程变量名。同时使用实时和历史时 data 选 history，instruction 保留两类读取和报警展示。',
  // end
  'data 只用于该文件本轮实际新增或更改的数据调用。历史展示应指定 history，实时读数应指定 realtime。仅提及、保留、改样式或解释时用 none。'
].join('\n');

export function readWorkspace(input, project) {
  const {outline, overrides} = input.workspace || {};
  if (project.template !== 2 || !list(input.paths,48) || input.paths.some(p => !sourcePath(p)) ||
      !list(outline,48) || !overrides || typeof overrides !== 'object' || Array.isArray(overrides))
    fail('当前编辑区的工程文件清单无效。');
  const paths = new Set(input.paths);
  const files = Object.fromEntries([...paths].map(p => [p,project.files[p]]));
  for (const [path, source] of Object.entries(overrides)) {
    if (!paths.has(path) || !businessVue(path) || typeof source !== 'string' || Buffer.byteLength(source)>128000)
      fail('未保存的 Vue 源码超出工程范围。');
    files[path] = source;
  }
  files[input.file] = input.source;
  const documents = new Map();
  for (const item of outline) {
    if (!item || !businessVue(item.file) || !paths.has(item.file) || typeof files[item.file] !== 'string' ||
        documents.has(item.file) || !list(item.labels,12) || item.labels.some(v=>!short(v,90)) ||
        !list(item.uses,48) || item.uses.some(p=>!paths.has(p)) ||
        !list(item.points,32) || item.points.some(v=>!short(v,300))) fail('Vue 文件索引与当前工程不一致。');
    documents.set(item.file,{file:item.file,labels:item.labels,uses:item.uses,points:item.points});
  }
  if (!documents.has(input.file)) fail('当前文件不在可编辑的 Vue 文件中。');
  return {files,paths,documents};
}

function checkedPlan(raw, workspace, selected) {
  if (!raw || !['edit','answer','clarify'].includes(raw.intent) || !short(raw.message,4000) ||
      !list(raw.tasks ?? [],48) || !list(raw.keep ?? [],48) || !list(raw.read ?? [],4)) fail('模型没有返回有效的本轮改稿计划，原稿已保留。');
  const tasks = raw.tasks ?? [], keep = new Set(raw.keep || []), read = [...new Set(raw.read || [])];
  if ([...keep,...read].some(p=>!workspace.documents.has(p)) ||
      (raw.intent === 'edit') !== Boolean(tasks.length)) fail('本轮目标与工程文件不一致，原稿已保留。');
  const seen = new Set(), existing = new Set([...workspace.paths].map(p=>p.normalize('NFC').toLowerCase()));
  for (const task of tasks) {
    if (!task || !businessVue(task.file) || !['create','patch'].includes(task.kind) || !short(task.instruction,2400) ||
        !task.instruction.trim() || !['none','realtime','history'].includes(task.data) ||
        !list(task.points || [],32) || (task.points || []).some(p=>!short(p,300) || !p.trim())) fail('改稿步骤无效。');
    const key = task.file.normalize('NFC').toLowerCase();
    if (seen.has(key) || keep.has(task.file) || (selected && task.file !== selected) ||
        (task.kind === 'patch' ? !workspace.documents.has(task.file) :
          existing.has(key) || !/^src\/(?:components|pages)\//.test(task.file))) fail('改稿计划与选区、保留项或现有文件冲突，原稿已保留。');
    seen.add(key);
    existing.add(key);
  }
  if (existing.size > 48 || (selected && read.some(p=>p!==selected))) fail('改稿范围超出当前工程或选区。');
  return {tasks,read,intent:raw.intent,message:raw.message};
}

export async function generateWorkspaceEdit(generate, input, project, onDelta, signal) {
  const workspace = readWorkspace(input,project);
  const selected = input.selection ? input.file : undefined;
  const range = input.range;
  if (selected && (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end) ||
      range.start<0 || range.end<=range.start || range.end>input.source.length)) fail('请重新点选当前预览元素。');
  const scoped = file => selected ? input.source.slice(range.start,range.end) : workspace.files[file];
  const points = (project.bindings?.variables || []).map(({alias,tag,source})=>({alias,tag,source}));
  const context = {name:project.name,message:input.message,history:input.history,selection:input.selection,signal};
  signal?.throwIfAborted();
  const outline = selected ? [workspace.documents.get(selected)] : [...workspace.documents.values()];
  const focus = {file:input.file,source:selected ? scoped(input.file) : '',outline,projectPoints:points.slice(0,64)};
  const plan = checkedPlan(await generate({...context,...focus,stage:'plan'}),workspace,selected);
  signal?.throwIfAborted();
  if (plan.intent === 'clarify') return {message:plan.message};
  if (plan.intent === 'answer') {
    const sources = Object.fromEntries((plan.read.length ? plan.read : [input.file]).map(p=>[p,scoped(p)]));
    const reply = await generate({...context,...focus,stage:'answer',related:sources});
    signal?.throwIfAborted();
    if (!short(reply?.message,12000) || !reply.message.trim()) fail('没有收到完整答复。');
    return {message:reply.message};
  }
  const candidate = {...workspace.files}, changed = {}, additions = {};
  for (const task of plan.tasks) {
    signal?.throwIfAborted();
    const creating = task.kind === 'create';
    const source = creating ? '' : scoped(task.file);
    const stage = creating ? 'create' : 'patch';
    const begin = () => onDelta?.('',{file:task.file});
    const write = async request => {
      begin();
      const raw = await generate({...request,stage});
      signal?.throwIfAborted();
      if (raw.files || (creating ? typeof raw.source !== 'string' : !list(raw.changes,16) || !raw.changes.length))
        fail(task.file + ' 没有返回要求的文件修改。');
      let updated;
      try { updated = creating ? raw.source : applyFragmentChanges(source,raw.changes); }
      catch (error) { fail(task.file + '：' + error.message + ' 原稿已保留。'); }
      if (!updated.trim() || updated === source || Buffer.byteLength(updated)>128000) fail(task.file + ' 没有可应用的改动或文件超限。');
      return {file:task.file,source:updated,message:raw.message || task.instruction};
    };
    const edit = await generatePointEdit(write,{...context,file:task.file,source,message:task.instruction,
      goal:input.message,tasks:plan.tasks,paths:[...workspace.paths],onDelta,pointIntent:task.data,
      pointNames:task.points || []}, {...project,files:candidate}, workspace.files[task.file] || '', range);
    if (!edit.source) return {message:edit.message};
    const result = selected ? input.source.slice(0,range.start)+edit.source+input.source.slice(range.end) : edit.source;
    candidate[task.file] = result;
    (creating ? additions : changed)[task.file] = result;
  }
  signal?.throwIfAborted();
  if (Buffer.byteLength(JSON.stringify({...changed,...additions}))>420000) fail('本轮源码改动超出工程限制，原稿已保留。');
  const target = Object.keys(changed)[0] || Object.keys(additions)[0];
  return {message:'已修改 ' + [...Object.keys(changed),...Object.keys(additions)].join('、') + '。',file:target,
    source:candidate[target],workspaceResult:true,updated:changed,files:additions};
}
// end
