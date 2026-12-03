// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
import { ClientError } from './project-store.mjs';
import {readDecisions, resolveQuestionPoints, plannerQuestion} from './edit-clarification.mjs';
// end
import {validSourcePath as sourcePath} from './project-assets.mjs';
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
import { applyFragmentChanges, ModelDocumentError } from './chat.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import { generatePointEdit, mentionedNames, pointUsage, savedSourceNames } from './point-edit.mjs';
import {applySelectedDataEdit, readSelectedInstance, selectedReadContract, validDataReads} from './selected-data-edit.mjs';
// end
// end

const businessVue = path => sourcePath(path) && path.endsWith('.vue') && path !== 'src/KfLocalForm.vue';
const fail = message => { throw new ClientError(422, message); };
const list = (value, limit) => Array.isArray(value) && value.length <= limit;
const short = (value, limit) => typeof value === 'string' && value.length <= limit;

// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
export const planPrompt = [
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  '点选时，按本轮客户真实业务语义规划 reads，即使客户没有说方法名和技术术语。在 task.readBasis 提供每项能力对应的需求原文片段，如 {"history":"想看这段时间怎样变化"}。来源清单和其他卡片代码只用于实施。客户只改样式时 data=none、reads=[]。当用户只说告警且无法确定实时或历史时询问种类。只有明确要求照前面做时才能继承前述用户需求。',
  // end
  'selectedInstance 指客户已经点中的卡片或卡片内的元素。该对象明确时无需再次选择页面或卡片。点选可以在原布局内接入实时读数、趋势、报警，同时补充该卡片必要的 setup。只列选中文件的一个 patch。把本次实际新增或更新的每一类数据读取列入 reads 数组（realtime、history、liveAlarm、alarmHistory）。例如要求显示变量且趋势看最近一小时，reads 同时包含 realtime、history，data 选 history、rawTrend 为 true，points 填同一变量，在 instruction 写明原查询区间。纯样式改动 reads 为空。',
  '有多种报警来源的实时表使用 useAlarms()，历史报警使用 queryAlarmHistory(start,end)，默认汇总工程已配置的所有兼容来源。客户指定只看某个来源才在该任务填 alarmSource 为该来源 appId；需要可筛选时仍默认汇总。历史报警数据与点值历史使用不同接口。',
// end
  // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  '当交付取决于用户从现有页面对象中选择，返回 {"intent":"clarify","message":"要修改哪一项？","choices":["实际候选名称一","实际候选名称二"],"tasks":[]}。outline.choiceGroups 为当前 Vue 实际渲染的列表，按本轮业务选取同一组真实名称，最多六项。可直接确定对象时继续 edit。',
  // end
  '明确的需求直接 edit。只在需要客户决定时 clarify，并给出 choices 字符串数组（2 至 6 个简短选项）；没有可列的真实候选时允许自由回答。点位目录能唯一匹配就直接改稿，使用已确认的来源/点名和对应工程别名。已回答的澄清沿用最新答复，继续完成原需求。',
// end
  // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
  '空工程也要先判断交付规模。一个简单读数、单一表单或局部调整只列一个已有入口的 patch。复杂大屏按独立职责（读数、趋势、报警等）分列 create，最后 patch src/App.vue 挂载。读取数据的任务与实际调用所在文件一致；纯展示子组件使用 props。由你选择结构，不要求客户选择或提供技术名词。交付原始历史折线的任务额外标 rawTrend:true，聚合、表格和柱图不标。历史查询可按业务要求设默认区间并提供刷新。草稿由客户点击保存。',
  // end
  '先理解客户本轮要交付什么，区分新增、修改、仅保留、咨询。历史对话用于消解指代。本轮提到保留的对象不能列作修改目标或数据接入要求。',
  'outline 是当前编辑器各 Vue 文件的路径、标题、引用和变量。请按页面语义选文件。同一目标确实有多个合理候选才在 message 询问。只输出一个 JSON 对象。',
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  '格式 {"intent":"edit|answer|clarify","message":"简短中文","keep":["要原样保留的已有文件路径"],"read":["仅咨询需要阅读的文件"],"tasks":[{"file":"完整路径","kind":"create|patch","instruction":"该文件具体交付和与其他文件的接口","data":"none|realtime|history|alarmHistory","points":["客户本轮要求接入的工程变量或来源点名"]}]}。',
  // end
  '咨询选 answer，即使请求中提到查询、历史或代码。存在歧义选 clarify。两者 tasks 为空。编辑只列实际需要改的文件，一个文件只列一次。保留范围若只是同一文件的一部分，将保留要求写进该文件 instruction，不把整个文件列入 keep。',
  '新增功能优先复用工程现有控件、文件和入口。业务子页放 src/pages 或 src/components。新可见页面必须安排已有入口挂载及导航。跨文件先列独立组件，最后列使用这些组件的文件，明确 props/emits、默认导入、显示条件。不要虚构文件。选区内只能修改该元素，若任务需要超出选区先澄清。',
  // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
  'points 仅填写客户要查的工程变量或来源点。质量、源时间、报警来源、事件字段属于公共能力，单独配置的报警来源不占工程变量名。同时使用实时和历史时 data 选 history，instruction 保留两类读取和报警展示。',
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  '按时间查报警发生、确认、恢复或删除使用 data=alarmHistory，points 留空，使用工程历史报警源。原始点值曲线才使用 history。',
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  '实时报警订阅使用 data=liveAlarm。每个任务用 sources 数组列举实际新增或更改的来源能力（liveAlarm、alarmHistory、history）。界面美化、普通实时点值和保留已有功能用空数组。configuredSources 来自本工程已保存的配置；已配置则直接使用，缺少本轮必需来源才询问。',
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
    // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
    if (item.choiceGroups !== undefined && (!list(item.choiceGroups,4) ||
        item.choiceGroups.some(group => !list(group,12) || group.some(label => !short(label,80) || !label.trim())))) fail('页面候选对象目录无效。');
    documents.set(item.file,{file:item.file,labels:item.labels,uses:item.uses,points:item.points,
      ...(item.choiceGroups?.length && {choiceGroups:item.choiceGroups})});
    // end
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
        // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
        // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
        !task.instruction.trim() || !['none','realtime','history','alarmHistory','liveAlarm'].includes(task.data) ||
        (task.sources !== undefined && (!list(task.sources,3) || task.sources.some(key=>!['history','alarmHistory','liveAlarm'].includes(key)))) ||
        // end
        // end
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
(task.reads !== undefined && !validDataReads(task.reads)) ||
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        (task.readBasis !== undefined && (!task.readBasis || typeof task.readBasis!=='object' || Array.isArray(task.readBasis) ||
          Object.keys(task.readBasis).length>4 || Object.entries(task.readBasis).some(([kind,quote])=>!validDataReads([kind]) || !short(quote,300)))) ||
        // end
        (task.alarmSource !== undefined && !short(task.alarmSource,160)) ||
        !list(task.points || [],32) || (task.points || []).some(p=>!short(p,300) || !p.trim())) fail('改稿步骤无效。');
// end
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
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  let instance, region = range;
  try {
    instance = readSelectedInstance(input.workspace.selectedInstance, selected, input.selection);
    if (instance) {
      const usage = await pointUsage();
      const exact = usage.selectedRegionRange(selected,input.source,input.selection);
      if (!exact || exact.start !== range.start || exact.end !== range.end) throw Error('选区与当前源码不一致。');
      if (instance.regionElementId) {
        region = usage.selectedRegionRange(selected,input.source,instance.regionElementId);
        if (!region || region.start !== instance.regionRange.start || region.end !== instance.regionRange.end ||
            region.start > range.start || region.end < range.end) throw Error('卡片与所选元素的源码范围不一致。');
      }
    }
  } catch (error) { fail(error.message); }
  const scoped = file => selected ? input.source.slice(range.start,range.end) : workspace.files[file];
// end
  const points = (project.bindings?.variables || []).map(({alias,tag,source})=>({alias,tag,source}));
  // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
  const decisions=readDecisions(input.workspace.decisions);
  let intent=resolveQuestionPoints(input.message,points,decisions,decisions.some(d=>d.kind==='point'));
  if (intent.question && decisions.length && !input.workspace.repairFile) return intent.question;
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
  const context = {name:project.name,message:intent.goal || input.message,history:input.history,selection:input.selection,signal,configuredSources:savedSourceNames(project.bindings)};
  context.onProcessing = operation => onDelta?.('', {activity:'processing', operation});
  // end
// end
// end
  signal?.throwIfAborted();
  const outline = selected ? [workspace.documents.get(selected)] : [...workspace.documents.values()];
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const mentioned = new Set(mentionedNames(input.message,points));
  const relevant = points.filter(p=>[p.alias,p.tag,p.source+'/'+p.tag].some(name=>mentioned.has(name)));
  const focus = {file:input.file,source:selected ? scoped(input.file) : '',outline,
    projectPoints:[...new Set([...relevant,...points])].slice(0,64),...(instance && {selectedInstance:instance})};
// end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
  const repair = input.workspace.repairFile;
  if (repair !== undefined && (repair !== input.file || !workspace.documents.has(repair)))
    fail('交付复核只能修正当前候选文件。');
  const rawPlan = repair
    ? {intent:'edit',message:'修正组件',tasks:[{file:repair,kind:'patch',data:'none',points:[],instruction:input.message.slice(0,2400)}]}
    : await generate({...context,...focus,stage:'plan'});
  const plan = checkedPlan(rawPlan,workspace,selected);
// end
  signal?.throwIfAborted();
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const needsPoint = task => instance
    ? selectedReadContract(task,input.message,[...mentioned],input.history,decisions).reads.some(read=>read==='realtime' || read==='history')
    : ['realtime','history'].includes(task.data);
  if (!repair && (plan.intent==='clarify' || plan.tasks.some(needsPoint))) {
  // end
    intent=resolveQuestionPoints(input.message,points,decisions,true);
    if (intent.question) return intent.question;
    context.message=intent.goal;
  }
  if (plan.intent === 'clarify') return plannerQuestion(rawPlan,workspace.documents);
// end
  if (plan.intent === 'answer') {
    const sources = Object.fromEntries((plan.read.length ? plan.read : [input.file]).map(p=>[p,scoped(p)]));
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    const reply = await generate({...context,...focus,stage:'answer',related:sources,onDelta});
    // end
    signal?.throwIfAborted();
    if (!short(reply?.message,12000) || !reply.message.trim()) fail('没有收到完整答复。');
    return {message:reply.message};
  }
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const candidate = {...workspace.files}, changed = {}, additions = {};
  let selectedReceipt, selectedReview;
// end
  for (const task of plan.tasks) {
    signal?.throwIfAborted();
    const creating = task.kind === 'create';
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    const contract = instance && selectedReadContract(task,input.message,[...mentioned],input.history,decisions);
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    if (contract?.clarification) return {message:contract.clarification.key,clarification:contract.clarification};
    // end
    const reads = contract?.reads;
    const bindingRegion = instance && reads.length && !repair;
    if (bindingRegion && instance.instanceCount > 1 && !instance.guardExpression) {
      return {message:'当前卡片有多个实例，尚未取得能区分它们的稳定标识。请点选带有设备标识的卡片，或为列表设置唯一 key。'};
    }
    const source = bindingRegion ? input.source.slice(region.start,region.end) : creating ? '' : scoped(task.file);
    const setup = bindingRegion ? (await pointUsage()).selectedSetupContext(task.file,input.source) : undefined;
// end
    const stage = creating ? 'create' : 'patch';
    const begin = () => onDelta?.('',{file:task.file});
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    const writeOnce = async request => {
      begin();
      const raw = await generate({...request,stage});
      signal?.throwIfAborted();
      if (!raw || raw.files || (creating ? typeof raw.source !== 'string' : !list(raw.changes,16) || !raw.changes.length))
        throw new ModelDocumentError('模型没有返回要求的文件修改。');
      let updated;
      try { updated = creating ? raw.source : applyFragmentChanges(source,raw.changes); }
      catch (error) { throw new ModelDocumentError(error.message); }
      if (!updated.trim() || updated === source || Buffer.byteLength(updated)>128000)
        throw new ModelDocumentError('文件没有可应用改动或超出单文件大小限制。');
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (bindingRegion) {
        const receipt = {element:updated,setup:raw.setup ?? '',setupEnd:setup.setupEnd,
          ...(instance.guardExpression && {guardExpression:instance.guardExpression}),
          ...(instance.regionElementId && {regionElementId:instance.regionElementId})};
        let full;
        try { full=applySelectedDataEdit(input.source,region,receipt); }
        catch (error) { throw new ModelDocumentError(error.message); }
        if (Buffer.byteLength(full)>128000) throw new ModelDocumentError('改稿超出单文件大小限制。');
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        let unexpected;
        try { unexpected=(await pointUsage()).unexpectedSelectedReads(setup,source,receipt.element,receipt.setup,reads); }
        catch (error) { throw new ModelDocumentError('无法核对本轮 Vue 数据调用：'+error.message); }
        if (unexpected.length) throw new ModelDocumentError('本轮未要求新增 '+unexpected.join('、')+
          '。仅实现 selectedReads 中的读取，移除新加的额外调用及展示，保留原有功能。');
        // end
        selectedReceipt=receipt;
        const verificationSource = (setup.script ? '<script>'+setup.script+'</script>' : '') +
          '<script setup>'+setup.setup+'\n'+receipt.setup+'</script><template>'+receipt.element+'</template>';
        return {file:task.file,source:full,verificationSource,message:raw.message || task.instruction};
      }
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (instance && !bindingRegion) {
        const usage=await pointUsage();
        const unexpected=usage.unexpectedSelectedReads(usage.selectedSetupContext(task.file,input.source),source,updated,'',[]);
        if (unexpected.length) throw new ModelDocumentError('本轮选区未要求新增 '+unexpected.join('、')+'，请仅修改客户要求的内容。');
      }
      // end
      return {file:task.file,source:updated,message:raw.message || task.instruction};
// end
    };
    const write = async request => {
      try { return await writeOnce(request); }
      catch (error) {
        signal?.throwIfAborted();
        if (!(error instanceof ModelDocumentError)) throw error;
        const guidance = creating ? '精简重复的样式与标记，交付一个完整的 Vue 文件。' : '用源码中唯一的短原文作锚点，逐项替换。';
        try { return await writeOnce({...request,message:request.message+'\n上次该文件未通过格式检查：'+error.message+' '+guidance}); }
        catch (retryError) {
          if (!(retryError instanceof ModelDocumentError)) throw retryError;
          throw new ClientError(422,task.file+' 修正后仍未通过：'+retryError.message+' 原稿已保留。');
        }
      }
    };
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    const chosen=(intent.resolved || []).filter(p=>needsPoint(task) &&
    // end
      ((task.points || []).some(n=>[p.alias,p.tag,p.source+'/'+p.tag].includes(n) || points.some(q=>q.tag===p.tag && q.alias===n)) ||
        (!task.points?.length && plan.tasks.filter(t=>t.data===task.data).length===1)));
    const names=(task.points || []).map(name=>chosen.find(p=>p.tag===name || points.some(q=>q.tag===p.tag && q.alias===name))?.alias || name);
    const instruction=[task.instruction,...chosen.map(p=>'客户已选定 '+p.source+'/'+p.tag+'，该点使用工程别名 '+p.alias+'。')].join('\n');
    const edit = await generatePointEdit(write,{...context,file:task.file,source,message:instruction,
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      goal:context.message,tasks:plan.tasks,paths:[...workspace.paths],onDelta,pointIntent:task.data,
      ...(bindingRegion && {selectedInstance:instance,selectedSetup:setup,selectedReads:reads,alarmSource:task.alarmSource}),
      sourceNeeds:task.sources,pointNames:bindingRegion && !chosen.length && mentioned.size ? [...mentioned] :
        [...new Set([...names,...chosen.map(p=>p.alias)])]}, {...project,files:candidate}, workspace.files[task.file] || '', bindingRegion ? undefined : range);
// end
    // end
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    if (!edit.source) return edit;
    // end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    if (bindingRegion) selectedReview = {...contract,aliases:edit.selectedAliases || []};
    const result = selected && !bindingRegion ? input.source.slice(0,range.start)+edit.source+input.source.slice(range.end) : edit.source;
// end
    candidate[task.file] = result;
    (creating ? additions : changed)[task.file] = result;
  }
  signal?.throwIfAborted();
  if (Buffer.byteLength(JSON.stringify({...changed,...additions}))>420000) fail('本轮源码改动超出工程限制，原稿已保留。');
  const target = Object.keys(changed)[0] || Object.keys(additions)[0];
  // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const review = plan.tasks.map(({file,data,rawTrend}) => ({file,data,rawTrend:rawTrend === true || Boolean(selectedReview?.reads.includes('history') && /趋势|曲线|折线/u.test(input.message)),...selectedReview}));
  // end
  // end
  return {message:'已修改 ' + [...Object.keys(changed),...Object.keys(additions)].join('、') + '。',file:target,
    // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    source:candidate[target],workspaceResult:true,updated:changed,files:additions,review,...(selectedReceipt && {selectedDataEdit:selectedReceipt})};
// end
    // end
}
// end
