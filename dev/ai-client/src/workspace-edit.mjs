// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
import {studioTopic,withStudioDialogue} from './studio-dialogue.mjs';
// end
import {createHash} from 'node:crypto';
// end
import { ClientError } from './project-store.mjs';
// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
import {readDecisions, resolveQuestionPoints, plannerQuestion, clarificationIssue} from './edit-clarification.mjs';
// end
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { sceneContext } from './scene-context.mjs';
import {validSourcePath as sourcePath} from './project-assets.mjs';
// end
// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
import {editBase,workspaceTaskId} from './edit-checkpoints.mjs';
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
import { applyFragmentChanges, ModelDocumentError, repairDocument } from './chat.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import { generatePointEdit, mentionedNames, pointUsage, savedSourceNames } from './point-edit.mjs';
import {applySelectedDataEdit, readSelectedInstance, selectedReadContract, validDataReads} from './selected-data-edit.mjs';
// end
// end

// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
import {applicationModule,newApplicationFile} from './project-assets.mjs';
const workspaceFile = path => businessVue(path) || applicationModule(path);
// end
const businessVue = path => sourcePath(path) && path.endsWith('.vue') && path !== 'src/KfLocalForm.vue';
const fail = message => { throw new ClientError(422, message); };
const list = (value, limit) => Array.isArray(value) && value.length <= limit;
const short = (value, limit) => typeof value === 'string' && value.length <= limit;

// modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
async function presentationSourceSections(file, source) {
  if (source.length < 1000) return;
  let blocks;
  try { blocks = (await pointUsage()).selectedSetupContext(file, source); }
  catch { return; } // Old or nonstandard SFCs keep the complete write context.
  const {setup, setupEnd, script} = blocks;
  if (setup.length + script.length < 1000) return;
  const ranges = [];
  if (setup) ranges.push([setupEnd - setup.length, setupEnd]);
  if (script) {
    const start = source.indexOf(script);
    if (start < 0 || source.indexOf(script, start + 1) !== -1) return;
    ranges.push([start, start + script.length]);
  }
  const sections = [];
  let offset = 0;
  for (const [start, end] of ranges.sort((left, right) => left[0] - right[0])) {
    sections.push(source.slice(offset, start));
    offset = end;
  }
  sections.push(source.slice(offset));
  return sections;
}
// end

// modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
// Fingerprint the original visual files, including additional Vue/CSS in the current draft.
// A changed layout, stylesheet or page is evidence of an established project design.
const factoryVisualHashes = new Set([
  'aa2b0b84346e113fd5c465463a8fd3522fe48c15b2b825e31577b83d553c84f8', // original blue-grey
  '50b82a18ad67486aeb8b8f1058652b7fa608c779ba996f316cc56b7805735486', // warm white and teal
  'c4edae242d35250d463b001cf5f4a012e7e0795056744d5e06e90bd9cb7f9272', // system blue
]);
function hasFactoryVisuals(files) {
  const digest = createHash('sha256');
  const paths = Object.keys(files).filter(file => /\.(vue|css)$/.test(file) || file === 'src/main.js').sort();
  for (const file of paths) digest.update(file+'\0'+files[file].replaceAll('\r\n','\n').trim()+'\0');
  return factoryVisualHashes.has(digest.digest('hex'));
}
// end

// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
function createsPage(task) {
  if (task?.kind !== 'create' || !businessVue(task.file)) return false;
  return task.role === 'page' || /^src\/(?:views|pages)\/(?:[^/]+\/)*[^/]+Page\.vue$/.test(task.file) ||
    (task.role !== 'component' && /^src\/(?:views|pages)\/[^/]+\.vue$/.test(task.file));
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
export const planPrompt = [
  // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
  '若一个 Vue patch 只改页面排版、配色或静态文字，并沿用既有数据和交互，可给这个 task 标记 sourceScope:"presentation"，让写稿先读取模板和样式。涉及脚本逻辑、绑定或无法确定时省略。',
  // end
  // modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
  '已有控件的删除、样式或导航调整，先按 outline 找到真实渲染它的文件并直接 patch。outline.navigation 按模板顺序列出导航和内容插槽，结合 aria-label、循环按钮和组件引用区别公共布局与页面内的导航。只修改现有文件时可沿用当前分工；新建或重组首页区块时按下文给出 pageStructure。保留用户指定的另一组控件及其跳转。',
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  'edit 的 message 会在动手前直接显示给客户。用一两句简短中文说明准备改哪个页面或选区、会看到什么变化，使用将来时并与 tasks 一致。每个 task 的 progress 是当前步骤的简短业务动作，如“添加能源分析入口”。不展示代码、文件路径或推理。若页面范围、指标或数据口径有影响结果的多种解释，且工程、选区和本话题的答复无法确定，选 clarify，先概括已明确的部分，再问一个具体选择。技术实现、明确的需求及已选定的内容直接执行。',
  // end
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
  // modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
  '先看 projectLayout.entry、projectLayout.home 和 outline 的真实引用。home 是挂载的业务首页。已有工程按当前结构开发。简单读数或单一表单只 patch 所属页面；复杂大屏按独立职责分列 create，最后在实际业务页面导入和挂载组件。纯挂载入口保持原样；只有客户明确要改入口、导航或页面切换，才在对应入口任务填写 changeMount:true。点选或明确指定其他页面时以该对象为准。',
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  '修改已有控件、颜色、文字或布局，只列实际需要 patch 的文件，在 instruction 写清修改对象和同文件内要保留的内容，省略 pageStructure。仅在首页需要新建并组装独立业务区块时，使用 pageStructure: {"mode":"composed","owners":["具体 Vue 路径"]}，列出实际分工并在首页挂载。已有合适组件就复用。',
  '新增可独立访问的页面时，每个页面的 create 任务标 role:"page"，配套子组件放在 components 或标 role:"component"。按实际页面清单或已有挂载入口安排导航，说明各页与入口的对应关系。沿用已有导航切换机制，已能跳转的入口无需重复修改。调整现有导航外观或移除重复按钮时，只处理渲染该组按钮的文件。',
  // end
  'message 是本轮要求。single 首页直接在 home 实现。composed 的每个 create 任务加 basis，逐字引用本轮 message 中该区块的业务要求。一个点的值、质量和源时间属于同一读数。历史中曾经要求、但当前工程没有且本轮未要求的功能不能重新添加。仅当本轮明确承接历史要求时才引用本轮的承接语。',
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  '若 projectLayout.registry 存在，则 projectLayout.pages 为实际页面登记。新增页面创建 src/views/业务目录/页面.vue，并 patch registry；静态导入组件，保留 export const pages=[{id,title,component}] 和 export const defaultPageId。首页无需导入其他页面。导航使用从 src/composables/usePageNavigation.js 导入的 usePageNavigation().navigate(id, filters)，目标页用 props.filters 读取传入筛选（对象）；按业务要求在目标页挂载和筛选变化时查询。跨页普通按钮不能另造页面状态。多页任务无需 pageStructure；页面自己的组件才由页面组装。布局改 src/layouts，整站换主题优先只 patch src/styles/theme.css 的现有 CSS 变量；新增界面颜色引用 --app-primary、--app-bg、--app-surface、--app-text、--app-border。点选只改该元素。不要复制 SDK、绑定或宿主登录。JS/CSS 文件只交付对应语言的原文。引用使用明确的相对路径或 @/ 绝对源码路径。',
  // end
  '读取数据的任务与实际调用所在文件一致；纯展示子组件使用 props。由你选择结构，不要求客户选择或提供技术名词。交付原始历史折线的任务额外标 rawTrend:true，聚合、表格和柱图不标。历史查询可按业务要求设默认区间并提供刷新。草稿由客户点击保存。',
  // end
  '先理解客户本轮要交付什么，区分新增、修改、仅保留、咨询。历史对话用于消解指代。本轮提到保留的对象不能列作修改目标或数据接入要求。',
  // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
  'availablePaths 是当前范围内的工程路径。keep 只列本轮要求整份保留的已有文件。outline 是可读、可改的文件索引，read 和 patch 从中选取真实路径，create 使用尚不存在的目标路径。同一目标确实有多个合理候选才在 message 询问。只输出一个 JSON 对象。',
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  '格式 {"intent":"edit|answer|clarify","message":"简短中文","keep":["要原样保留的已有文件路径"],"read":["仅咨询需要阅读的文件"],"tasks":[{"file":"完整路径","kind":"create|patch","instruction":"该文件具体交付和与其他文件的接口","data":"none|realtime|history|alarmHistory","points":["客户本轮要求接入的工程变量或来源点名"]}]}。',
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  '咨询选 answer，即使请求中提到查询、历史或代码。answer 和 clarify 的 tasks 为空。编辑只列实际需要改的文件，一个文件只列一次。保留范围若只是同一文件的一部分，将保留要求写进该文件 instruction，不把整个文件列入 keep。',
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  '新增功能优先复用工程现有控件、文件和入口。按当前工程的页面目录放置子页。跨文件先列独立组件，最后列使用这些组件的文件，明确 props/emits、默认导入、显示条件。不要虚构文件。选区内只能修改该元素，若任务需要超出选区先澄清。',
  // end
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

// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
export function readWorkspace(input, project, sourceOnly = false) {
// end
  const {outline, overrides} = input.workspace || {};
  if (project.template !== 2 || !list(input.paths,48) || input.paths.some(p => !sourcePath(p)) ||
      // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
      (!sourceOnly && !list(outline,48)) || !overrides || typeof overrides !== 'object' || Array.isArray(overrides))
      // end
    fail('当前编辑区的工程文件清单无效。');
  const paths = new Set(input.paths);
  const files = Object.fromEntries([...paths].map(p => [p,project.files[p]]));
  for (const [path, source] of Object.entries(overrides)) {
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
    if (!paths.has(path) || (!workspaceFile(path) && path !== 'src/main.js') || typeof source !== 'string' || Buffer.byteLength(source)>128000)
// end
      fail('未保存的 Vue 源码超出工程范围。');
// end
    files[path] = source;
  }
  files[input.file] = input.source;
  // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
  if (sourceOnly) return {files,paths};
  const documents = new Map();
  // end
  for (const item of outline) {
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
    if (!item || !workspaceFile(item.file) || !paths.has(item.file) || typeof files[item.file] !== 'string' ||
// end
        documents.has(item.file) || !list(item.labels,12) || item.labels.some(v=>!short(v,90)) ||
        !list(item.uses,48) || item.uses.some(p=>!paths.has(p)) ||
        !list(item.points,32) || item.points.some(v=>!short(v,300))) fail('Vue 文件索引与当前工程不一致。');
    // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
    if (item.choiceGroups !== undefined && (!list(item.choiceGroups,4) ||
        item.choiceGroups.some(group => !list(group,12) || group.some(label => !short(label,80) || !label.trim())))) fail('页面候选对象目录无效。');
    // modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
    if (item.navigation !== undefined && (!list(item.navigation,8) || item.navigation.some(value => !short(value,240)))) fail('导航控件索引无效。');
    documents.set(item.file,{file:item.file,labels:item.labels,uses:item.uses,points:item.points,...(item.navigation?.length && {navigation:item.navigation}),
    // end
      ...(item.choiceGroups?.length && {choiceGroups:item.choiceGroups})});
    // end
  }
  if (!documents.has(input.file)) fail('当前文件不在可编辑的 Vue 文件中。');
  return {files,paths,documents};
}

function checkedPlan(raw, workspace, selected) {
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  if (!raw || !['edit','answer','clarify'].includes(raw.intent) || !short(raw.message,4000) || !raw.message.trim() ||
  // end
      !list(raw.tasks ?? [],48) || !list(raw.keep ?? [],48) || !list(raw.read ?? [],4)) fail('模型没有返回有效的本轮改稿计划，原稿已保留。');
  const tasks = raw.tasks ?? [], keep = new Set(raw.keep || []), read = [...new Set(raw.read || [])];
  // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
  const pathLabel = path => sourcePath(path) ? path : '（无效路径）';
  for (const path of keep) {
    if (!workspace.paths.has(path)) fail('保留清单 keep 中的文件不在当前工程：'+pathLabel(path)+'。');
  }
  for (const path of read) {
    if (!workspace.documents.has(path)) fail('读取清单 read 中的文件不在可读索引：'+pathLabel(path)+'。请按 outline 选择。');
  }
  if (raw.intent === 'edit' && !tasks.length) fail('修改计划缺少文件任务，请在 tasks 中列出要新建或修改的文件。');
  if (raw.intent !== 'edit' && tasks.length) fail('咨询或澄清计划包含了文件修改任务，需重新核对 intent 和 tasks。');
  // end
  const seen = new Set(), existing = new Set([...workspace.paths].map(p=>p.normalize('NFC').toLowerCase()));
  for (const task of tasks) {
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
    if (!task || !workspaceFile(task.file) || !['create','patch'].includes(task.kind) || !short(task.instruction,2400) ||
// end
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
        // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
        !list(task.points || [],32) || (task.points || []).some(p=>!short(p,300) || !p.trim())) fail('改稿步骤无效，请核对 '+pathLabel(task?.file)+' 的任务字段与数据类型。');
        // end
// end
    const key = task.file.normalize('NFC').toLowerCase();
    // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
    if (seen.has(key)) fail('任务路径重复：'+task.file+'。同一文件的修改应合并成一个步骤。');
    if (keep.has(task.file)) fail('保留清单与修改任务冲突：'+task.file+'。请按本轮需求核对保留范围。');
    if (selected && task.file !== selected) fail('任务目标 '+task.file+' 与选区 '+selected+' 冲突。');
    if (task.kind === 'patch' && !workspace.documents.has(task.file)) fail('修改目标不在可编辑文件索引：'+task.file+'。请核对已有路径或新建任务。');
    if (task.kind === 'create' && existing.has(key)) fail('新建文件与已有路径冲突：'+task.file+'。请核对是否应修改现有文件。');
    if (task.kind === 'create' && !newApplicationFile(task.file)) fail('新建文件路径不在允许的目录：'+task.file+'。');
    // end
    seen.add(key);
    existing.add(key);
  }
  if (existing.size > 48 || (selected && read.some(p=>p!==selected))) fail('改稿范围超出当前工程或选区。');
  return {tasks,read,intent:raw.intent,message:raw.message};
}

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
export async function generateWorkspaceEdit(generateModel, input, project, onDelta, signal, checkpoints) {
  const context3d = sceneContext(input);
  const model = context3d ? request => generateModel({...request,sceneContext:context3d}) : generateModel;
// end
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
  const workspace = readWorkspace(input,project,input.conversation !== undefined);
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
  const id = workspaceTaskId(input);
  const topic = input.conversation === undefined ? undefined : studioTopic(input);
  function run(receive,workerSignal,record,write) {
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    async function edit(goal,editSignal,announcement = record?.editAnnouncement) {
      const persist = write && (checkpoint => write({...checkpoint,dialogueGoal:goal,
        ...(announcement && {editAnnouncement:announcement})}));
      if (persist && announcement && !record?.editAnnouncement) await persist({});
    // end
      const indexed = topic ? readWorkspace(input,project) : workspace;
      return generateCandidate(model,input,project,receive,editSignal,checkpoints,indexed,record,persist,goal);
    }
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    if (record?.plan || record?.editAnnouncement || input.workspace.checkpoint || input.workspace.repairFile)
    // end
      return edit(record?.dialogueGoal || input.message,workerSignal);
    return withStudioDialogue(model,input,project,workspace.files,checkpoints,receive,workerSignal,edit);
  }
  if (id) {
    if (!checkpoints?.observe) throw new ClientError(503,'当前服务无法保存长任务进度。');
    const base = JSON.stringify([editBase(input,project,workspace.files),input.workspace.checkpoint || null,
      ...(topic ? [topic,input.conversation.text] : [])]);
    return checkpoints.observe(id,base,onDelta,signal,run);
  }
  return run(onDelta,signal);
  // end
}

// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
async function generateCandidate(model,originalInput,project,onDelta,signal,checkpoints,workspace,taskRecord,saveTask,goal) {
  const input = {...originalInput,message:goal};
// end
  // end
// end
  // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
  const generate = request => request.stage === 'answer'
    ? repairDocument(model,request,onDelta) : model(request);
  // end
// end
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
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
  context.onThinking = () => onDelta?.('', {activity:'thinking'});
// end
  context.onProcessing = operation => onDelta?.('', {activity:'processing', operation});
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  if (onDelta) context.onPlanPreview = message => onDelta('', {activity:'plan-preview', message});
  // end
  // end
// end
// end
  signal?.throwIfAborted();
  const outline = selected ? [workspace.documents.get(selected)] : [...workspace.documents.values()];
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const mentioned = new Set(mentionedNames(input.message,points));
  const relevant = points.filter(p=>[p.alias,p.tag,p.source+'/'+p.tag].some(name=>mentioned.has(name)));
  // modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  const {projectPageLayout,mountedVueFiles} = await pointUsage();
  const projectLayout = projectPageLayout(workspace.files);
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
  const pageStyles = {};
  if (!selected) {
    for (const item of input.workspace.outline) {
      if ((item.file === input.file || item.file === projectLayout.home) && item.styleSample &&
          short(item.styleSample,1000) && workspace.files[item.file].includes(item.styleSample))
        pageStyles[item.file] = item.styleSample;
    }
  }
  const themeFile = 'src/styles/theme.css';
  const theme = !selected && workspace.files[themeFile];
  // modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
  if (theme && projectLayout.pages?.length === 1 && hasFactoryVisuals(workspace.files))
    projectLayout.factoryPageStyle = true;
  // end
  // end
  const focus = {file:input.file,source:selected ? scoped(input.file) : '',outline,projectLayout,
    // modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
    ...((theme || Object.keys(pageStyles).length) && {related:{...pageStyles,...(theme && {[themeFile]:theme.slice(0,2200)})}}),
    // end
    paths:selected ? [selected] : [...workspace.paths],
  // end
    projectPoints:[...new Set([...relevant,...points])].slice(0,64),...(instance && {selectedInstance:instance})};
// end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
  const repair = input.workspace.repairFile;
  if (repair !== undefined && (repair !== input.file || !workspace.documents.has(repair)))
    fail('交付复核只能修正当前候选文件。');
  // modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
  // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
  const retain = checkpoints && input.workspace.retainCompleted === true && !selected && !repair;
  // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
  const base = retain ? editBase(originalInput,project,workspace.files) : undefined;
  // end
  const checkpoint = input.workspace.checkpoint;
  if (checkpoint !== undefined && !retain) fail('当前改稿范围无法使用该续改记录。');
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  const saved = taskRecord?.plan ? taskRecord : checkpoint === undefined ? undefined : await checkpoints.load(checkpoint,base);
  // end
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  // modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
  function plansHome(plan) {
    return !repair && !selected && projectLayout.home !== projectLayout.entry &&
      // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
      plan.intent === 'edit' && plan.tasks.some(task => task.kind === 'create' && businessVue(task.file)) &&
      !plan.tasks.some(createsPage) &&
      // end
      !plan.tasks.some(task => projectLayout.registry && task?.file === projectLayout.registry) &&
      plan.tasks.some(task => task?.kind === 'patch' && !task.changeMount && [projectLayout.entry,projectLayout.home].includes(task.file));
  }
  function homeStructureIssue(plan) {
    if (!plansHome(plan)) return;
    const tasks = plan.tasks;
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const newFiles = tasks.filter(task => task.kind === 'create' && businessVue(task.file));
    // end
    const {mode,owners} = plan.pageStructure || {};
    if (!list(owners,48) || !owners.length) return '缺少首页区块负责文件清单。';
    if (new Set(owners).size !== owners.length) return '首页区块负责文件重复。';
    if (mode === 'single' && (owners.length !== 1 || owners[0] !== projectLayout.home || newFiles.length))
      return '单区块首页的负责文件与当前首页或新增文件不一致。';
    if (mode !== 'single' && (mode !== 'composed' || owners.length < 2)) return '首页区块的数量与分工方式不一致。';
    if (newFiles.some(task => !short(task.basis,300) || !task.basis.trim() || !context.message.includes(task.basis.trim())))
      return '新增区块缺少本轮需求中的依据。';
    const planned = new Set(tasks.map(task => task?.file));
    if (owners.some(file => !businessVue(file) || file === projectLayout.entry || !(workspace.documents.has(file) || planned.has(file))))
      return '首页区块指向了无效或未列入计划的文件。';
  }
  // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
  function checkPageEntry(plan) {
    const pages = plan.tasks.filter(createsPage).map(task => task.file);
    if (!pages.length) return;
    const patches = plan.tasks.filter(task => task.kind === 'patch');
    if (projectLayout.registry) {
      if (!patches.some(task => task.file === projectLayout.registry))
        fail('新增页面 '+pages.join('、')+' 漏了页面登记。请在同一计划中补上 '+projectLayout.registry+' 的 patch，并沿用现有导航。');
      return;
    }
    // Include planned paths so an existing import of a previously missing page counts.
    const files = {...workspace.files,...Object.fromEntries(pages.map(file => [file,'']))};
    const mounted = mountedVueFiles(files,projectLayout.entry);
    if (!patches.some(task => /\.(?:js|vue)$/.test(task.file) && mounted.has(task.file)) && pages.some(file => !mounted.has(file)))
      fail('新增页面 '+pages.join('、')+' 缺少挂载入口。请从 '+projectLayout.entry+' 的已有引用中找到负责展示或切换页面的文件，补上对应的 patch。');
  }
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
  function validatePlan(document) {
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    let rawPlan = document;
    if (!repair && !selected && document?.intent === 'edit' && projectLayout.home !== projectLayout.entry && Array.isArray(document.tasks)) {
      rawPlan = {...document,tasks:document.tasks.map(task => task?.kind === 'patch' && task.file === projectLayout.entry && task.changeMount !== true
        ? {...task,file:projectLayout.home} : task)};
    }
    // Earlier checkpoints can contain completed pages without a registry step.
    const registry = projectLayout.registry;
    if (saved && registry && workspace.documents.has(registry) && Array.isArray(rawPlan?.tasks) && rawPlan.tasks.some(createsPage) &&
        !rawPlan.tasks.some(task => task?.file === registry) && !(rawPlan.keep || []).includes(registry)) {
      const pages = rawPlan.tasks.filter(createsPage).map(task => task.file);
      rawPlan = {...rawPlan,tasks:[...rawPlan.tasks,{file:registry,kind:'patch',data:'none',
        progress:'接入页面导航',instruction:'在现有页面清单中登记 '+pages.join('、')+'，保留已有页面和默认首页。'}]};
    }
    const plan = checkedPlan(rawPlan,workspace,selected);
    if (plan.intent === 'clarify') {
      const issue = clarificationIssue(rawPlan,decisions,workspace.documents);
      if (issue) fail(issue);
    }
    const issue = homeStructureIssue(rawPlan);
    if (issue) fail(issue);
    if (!saved && !repair && !selected) checkPageEntry(plan);
    return {rawPlan,plan};
    // end
  }
  const storedPlan = saved?.plan ?? (repair && {intent:'edit',message:'修正组件',
    tasks:[{file:repair,kind:'patch',data:'none',points:[],instruction:input.message.slice(0,2400)}]});
  const retainedFiles = new Set();
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
  let previousPlan;
// end
  const {rawPlan,plan} = storedPlan ? validatePlan(storedPlan) : await repairDocument(async request => {
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
    const document = await model(previousPlan ? {...request,draftRepair:{document:previousPlan}} : request);
    previousPlan = document;
// end
    signal?.throwIfAborted();
    try {
      // A file listed in both keep and tasks may contain a region to preserve.
      // Reject that attempt, but let a new plan resolve the contradiction.
      if (document?.intent === 'edit' && list(document.keep ?? [],48)) {
        const targets = new Set(Array.isArray(document.tasks) ? document.tasks.map(task => task?.file) : []);
        for (const path of document.keep || []) if (workspace.paths.has(path) && !targets.has(path)) retainedFiles.add(path);
        return validatePlan({...document,keep:[...new Set([...retainedFiles,...(document.keep || [])])]});
      }
      return validatePlan(document);
    }
    catch (error) {
      if (error instanceof ClientError && error.status === 422) throw new ModelDocumentError(error.message);
      throw error;
    }
  },{...context,...focus,stage:'plan'},onDelta);
  const componentOwners = plansHome(rawPlan) && rawPlan.pageStructure?.mode === 'composed' ? rawPlan.pageStructure.owners : [];
  // end
  // end
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  if (projectLayout.registry && !selected) context.projectLayout = projectLayout;
  // end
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
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  let announcedPlan = false;
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  const reportCount = completed => onDelta?.('',{activity:'files-completed',count:Object.keys(completed).length,total:plan.tasks.length});
  if (saveTask) {
    const completed = saved?.completed || {};
    if (!taskRecord?.plan) await saveTask({plan:rawPlan,completed});
    reportCount(completed);
  }
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
  if (saved) {
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    for (const task of plan.tasks) {
      if (!Object.hasOwn(saved.completed,task.file)) continue;
      candidate[task.file] = (task.kind === 'create' ? additions : changed)[task.file] = saved.completed[task.file];
    }
    const count = Object.keys(saved.completed).length;
    const receipt = !saveTask && count ? '已复用 '+count+' 个候选文件。' : '';
    onDelta?.('', {activity:'plan',message:(receipt+plan.message).slice(0,4000)});
    // end
    announcedPlan = true;
  }
  // end
  // end
// end
  for (const task of plan.tasks) {
    signal?.throwIfAborted();
    const creating = task.kind === 'create';
    // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    if (saved && Object.hasOwn(saved.completed,task.file)) continue;
    // end
    // end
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
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    const begin = () => {
      if (!repair && !announcedPlan) {
        onDelta?.('', {activity:'plan', message:plan.message.trim()});
        announcedPlan = true;
      }
      const progress = typeof task.progress === 'string' ? task.progress.trim().slice(0,100) : '';
      onDelta?.('', {file:task.file, operation:stage, progress});
    };
    // end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    let visualSections;
    if (!selected && !creating && task.data === 'none' && task.sourceScope === 'presentation' && task.file.endsWith('.vue'))
      visualSections = await presentationSourceSections(task.file, source);
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
    let previousDocument, failedChanges;
    const writeOnce = async request => {
      if (previousDocument) {
        const draftRepair = failedChanges
          ? {pending:failedChanges.map(({index,reason}) => ({change:previousDocument.changes[index],reason}))}
          : {document:previousDocument};
        request = {...request,draftRepair};
      }
// end
      begin();
      const sections = visualSections;
      // On repair, patch against the complete authoritative file, as with older plans.
      visualSections = undefined;
      let raw = await generate({...request,stage,...(sections && {source:undefined, sourceSections:sections})});
      const outsideExcerpt = sections && Array.isArray(raw?.changes) && raw.changes.some(change => {
        if (typeof change?.before !== 'string') return false;
        return !sections.some(part => {
          const start = part.indexOf(change.before);
          return start >= 0 && (change.through === undefined ||
            part.indexOf(change.through, start + change.before.length) >= 0);
        });
      });
      if (sections && (raw?.needsFullSource === true || outsideExcerpt)) {
        signal?.throwIfAborted();
        raw = await generate({...request,stage});
      }
      // end
      signal?.throwIfAborted();
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
      if (!raw || raw.files) throw new ModelDocumentError('应返回当前文件的改动，不能附带其他文件。');
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
      if (failedChanges) {
        if (!Array.isArray(raw.changes) || raw.changes.length !== failedChanges.length)
          throw new ModelDocumentError('请按顺序修正上版的 ' + failedChanges.length + ' 项：' + failedChanges[0].reason);
        const changes = previousDocument.changes.slice();
        failedChanges.forEach(({index}, i) => {
          const correction = raw.changes[i];
          changes[index] = {...correction};
          if (!Object.hasOwn(changes[index], 'after')) changes[index].after = previousDocument.changes[index]?.after;
        });
        raw = {...previousDocument,...raw,changes};
        failedChanges = undefined;
      }
      previousDocument = raw;
// end
      if (creating && typeof raw.source !== 'string') throw new ModelDocumentError('新文件缺少 source 源码字段。');
      if (!creating && !Array.isArray(raw.changes)) throw new ModelDocumentError('缺少 changes 数组，请用 before 和 after 描述本文件改动。');
      if (!creating && !raw.changes.length) throw new ModelDocumentError('changes 是空数组，尚未给出实际修改。');
// end
      let updated;
      try { updated = creating ? raw.source : applyFragmentChanges(source,raw.changes); }
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
      catch (error) {
        failedChanges = error.failedChanges;
        throw new ModelDocumentError(error.message);
      }
// end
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
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
    // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
    const write = request => repairDocument(writeOnce,{...request,stage},onDelta);
    // end
// end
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
    // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
    let edit;
    try {
      edit = await generatePointEdit(write,{...context,file:task.file,source,message:instruction,
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端多页工程
      // modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
      ...(!selected && (projectLayout.registry || creating) && {related:{
        // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
        ...(creating && pageStyles), ...Object.fromEntries(
          (task.sourceScope === 'presentation' && !creating && task.data === 'none' ? [themeFile] :
            [projectLayout.registry, 'src/composables/usePageNavigation.js', themeFile])
            .filter(file => file && file !== task.file && typeof candidate[file] === 'string')
            .map(file => [file,candidate[file].slice(0,6000)]))
        // end
      }}),
      // end
    // end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      goal:context.message,tasks:plan.tasks,paths:[...workspace.paths],onDelta,pointIntent:task.data,
      ...(bindingRegion && {selectedInstance:instance,selectedSetup:setup,selectedReads:reads,alarmSource:task.alarmSource}),
      sourceNeeds:task.sources,pointNames:bindingRegion && !chosen.length && mentioned.size ? [...mentioned] :
        [...new Set([...names,...chosen.map(p=>p.alias)])]}, {...project,files:candidate}, workspace.files[task.file] || '', bindingRegion ? undefined : range);
// end
    // end
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
    } catch (error) {
      signal?.throwIfAborted();
      const completed = {...changed,...additions};
      const files = Object.keys(completed);
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      if (retain && (saveTask || files.length) && ![401,403,409].includes(error.status) && Buffer.byteLength(JSON.stringify(completed)) <= 420000) {
      // end
        try {
          const id = await checkpoints.save({base,plan:rawPlan,completed});
          error.checkpoint = {id,files,next:task.file};
        } catch {
          error.message += ' 当前服务未能保存已生成的候选文件。';
        }
      }
      throw error;
    }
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
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    if (saveTask) {
      const completed = {...changed,...additions};
      if (Buffer.byteLength(JSON.stringify(completed)) > 420000) fail('本轮源码改动超出工程限制，原稿已保留。');
      await saveTask({plan:rawPlan,completed});
      reportCount(completed);
    }
    // end
  }
  signal?.throwIfAborted();
  if (Buffer.byteLength(JSON.stringify({...changed,...additions}))>420000) fail('本轮源码改动超出工程限制，原稿已保留。');
  // modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
  if (componentOwners.length) {
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const mounted = mountedVueFiles(candidate, projectLayout.home);
    // end
    const missing = componentOwners.filter(file => !mounted.has(file));
    if (missing.length) fail('首页尚未挂载计划中的组件 '+missing.join('、')+'，原稿已保留。');
  }
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  if (projectLayout.registry && !selected) {
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    async function failPageRegistration(message) {
      const registry = projectLayout.registry;
      const error = new ClientError(422,message);
      if (saveTask && Object.hasOwn(changed,registry)) {
        const completed = {...changed,...additions};
        delete completed[registry];
        const tasks = rawPlan.tasks.map(task => task.file === registry ? {...task,
          instruction:('上次导航校验失败：'+message+' 核对本轮新页面的静态导入、唯一页面标识和导航登记。'+task.instruction).slice(0,2400)} : task);
        const id = await checkpoints.save({base,plan:{...rawPlan,tasks},completed});
        error.checkpoint = {id,files:Object.keys(completed),next:registry};
      }
      throw error;
    }
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const nextLayout = projectPageLayout(candidate);
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    if (!nextLayout.registry) await failPageRegistration('页面清单、默认首页或静态组件引用无效，原稿已保留。');
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const mounted = mountedVueFiles(candidate,'src/main.js');
    // end
    const missing = Object.keys(additions).find(path => !mounted.has(path));
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const newPages = plan.tasks.filter(createsPage).map(task => task.file);
    if (missing && newPages.includes(missing)) await failPageRegistration('新增页面尚未接入工程：'+missing+'，原稿已保留。');
    if (missing) fail('新增文件尚未接入工程：'+missing+'，原稿已保留。');
    // end
    for (const path of newPages) {
      if (!nextLayout.pages.some(page => page.file === path)) await failPageRegistration('新增页面尚未登记：'+path+'。');
    }
    // end
  }
  // end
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
