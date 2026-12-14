// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
import {generatedSource} from './runtime-source.mjs';
// end
// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import { modelPause, writeModelProgressPlugin } from './model-progress.mjs';
// end
// end
import {runOpenCodeDialogue} from './studio-dialogue.mjs';
// end
// modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
import {pageStyleGuide} from './page-style.mjs';
// end
import { capabilityGuide } from './capability-catalog.mjs';
// end
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import { join } from 'node:path';
import {referenceBytes} from './reference-image.mjs';
// end
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
import { ClientError } from './project-store.mjs';

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
// modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
export async function repairDocument(run, request, notify, localPatch = false) {
// end
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  const occurrences = new Map();
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
  const attempts = [];
  // end
  let next = request;
  for (;;) {
    request.signal?.throwIfAborted();
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
    try {
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      const version = attempts.length + 1;
      // end
      return await run({...next,
        onThinking: () => notify?.('', {activity:'thinking', operation:request.stage}),
        onValidate: () => notify?.('', {activity:'validate', operation:request.stage, file:request.file, version}),
      });
    }
// end
    catch (error) {
      request.signal?.throwIfAborted();
      // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
      if (error.attempts) throw error;
      attempts.push({number:attempts.length+1, file:request.file, stage:request.stage,
        reason:error.message, ...error.modelReceipt});
      if (!(error instanceof ModelDocumentError)) {
        error.attempts = attempts;
        throw error;
      }
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      // A parser offset or the number of successful sibling changes can move between drafts.
      // Keep the failed change index and target path, which distinguish independent problems.
      const diagnostic = error.message.replace(/（字符位置 \d+）/g, '').replace(/ 已保留 \d+ 项，待修正 \d+ 项。$/, '');
      const count = (occurrences.get(diagnostic) || 0) + 1;
      occurrences.set(diagnostic, count);
      // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
      // A changed index, different anchor or overlapping edit is still the same small task.
      if (localPatch && attempts.length>=2) {
        const exhausted = new ClientError(422,'选区改稿修正后仍未通过，已停止重试并保留原稿。'+error.message);
        exhausted.repairExhausted = true;
        exhausted.attempts = attempts;
        throw exhausted;
      }
      // end
      if (count >= 3) {
        // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
        // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
        const exhausted = new ClientError(422,['plan','brief'].includes(request.stage)
          ? '修改计划的同一问题已出现三次，尚未生成文件。' : '同一问题已出现三次，改动仍未应用，原稿已保留。');
        // end
        // end
        exhausted.repairExhausted = true;
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        exhausted.attempts = attempts;
        // end
        exhausted.message += ' 最后一次：'+error.message;
        throw exhausted;
      }
      const compact = count >= 2;
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
      // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
      // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
      const guidance = localPatch
        ? '放弃上一版的拆分，按当前 source 合并重做。只用选中元素内的唯一短原文，范围互不重叠；短元素可整体替换一次。不要添加标签外的注释。'
        : request.stage === 'brief'
      // end
        ? '根据客户要求、当前文件和已有答复修正改前说明。明确的修改选 edit，只询问仍需用户决定的实际效果。返回完整 JSON。'
        : request.stage === 'plan'
// modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
        ? '仅修正修改计划并返回完整 JSON。用 outline 和 availablePaths 核对目标和保留范围。同一文件内的保留项写进 instruction。只改已有控件时直接 patch；新增页面默认放 views 并核对导航入口。普通区块写进页面；只提取确需复用或复杂交互的组件，可以只拆一个。沿用客户已明确的选择。'
// end
        : compact
        ? '换用精简策略。仅输出当前步骤所需字段，压缩说明。修改文件时以多条短且唯一的原文锚点分组替换，避免重复长源码。创建文件时共用样式，保留需求范围。'
        : '核对上次失败原因、引号、换行转义及闭合符，只交付一个完整 JSON 对象。修改时逐项检查原文能唯一定位。';
      // end
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      notify?.('',{activity:'repair',attempt:attempts.length+1,reason:error.message,compact,previous:attempts.at(-1)});
      // end
      next = {...request,compactRepair:compact,message:request.message+'\n上次未通过：'+error.message+'\n'+guidance};
      // end
    }
  }
}

// end
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
function locateChange(source, change) {
  if (typeof change?.before !== 'string' || !change.before || typeof change.after !== 'string') throw Error('改稿格式无效。');
  const start = source.indexOf(change.before);
  if (start < 0) throw Error('改稿原文无法唯一定位：起始文字未找到。');
  if (source.indexOf(change.before,start+1) >= 0) throw Error('改稿原文无法唯一定位：起始文字重复。');
  let end = start + change.before.length;
  if (change.through !== undefined) {
    if (typeof change.through !== 'string' || !change.through) throw Error('改稿格式无效。');
    const last = source.indexOf(change.through,end);
    if (last < 0) throw Error('改稿原文无法唯一定位：结束文字未找到。');
    if (source.indexOf(change.through,last + 1) >= 0) throw Error('改稿原文无法唯一定位：结束文字重复。');
    end = last + change.through.length;
  }
  return {start,end,after:change.after};
}
// end
// Only complete responses with an unusable document are eligible for a file-level retry.
export class ModelDocumentError extends ClientError {
  constructor(message) { super(502, message); }
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { sceneGuide } from './scene-context.mjs';
const pageDesignRules = [
  // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
  '工程源码不加作者、日期、修改记录或配套 end 标记，保留业务注释。',
  // end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
  '原始趋势优先用 time 轴和 [源时间, 数值]。加载完成后用查询返回的 points 绘图；有效零值原样显示，坏质量及缺值记录保留时间并置 null。卡片直接展示变量的质量与源时间。每个文件只负责计划分给它的功能，复用其他组件，不在多个文件重复整页代码。',
  // end
  '实时读数、折线、柱状图统一从 @kf/client 导入 isGoodQuality(sample.quality) 判断质量。保留原始质量字段。质量码 0 是坏质量，读数为 0 且质量良好是有效值；质量缺失时标明未知。历史坏质量、缺值行保留时间、以 null 断线。遇到源端明确的缺采区间也应留白。',
  '生成业务界面时优先使用 Element Plus，沿用客户视觉风格。新增或重做趋势、折线、柱状图使用内置 ECharts 5.6.0，通过 import * as echarts from "echarts" 导入。历史图始终通过 @kf/client 的 queryHistory 读取数据。坏质量和缺值以 null 留出断线，保留零值、原始源时间和单位。',
  // modified by jinlong.feng at 2026-12-04 智能客户端通用页面风格
  '图表以容器为准，在挂载且有尺寸时初始化，内置 echarts.init 会随容器自动 resize，无需重复监听。每张图设置可随布局变化的宽度和非零高度，在 onBeforeUnmount 中 dispose 实例。根据客户指定的展示范围构建，监控看板按需求在桌面首屏展示关键读数、趋势及报警摘要，长明细区域分页或局部滚动。窄预览和手机自然单列重排。关键值、单位、图例、按钮完整可见，长字段支持换行或展开。刷新时保持列对齐，明确区分零、缺值、坏质量及读取错误。',
  // end
  '把这些要求应用于本轮新建或修改的区域。点选局部修改时保留已有工程别名、数据源、历史查询区间及交互，保持其他区域的代码。'
].join('\n');
// end

// modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
export function applyFragmentChanges(source, changes) {
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
  if (!Array.isArray(changes)) throw Error('改稿项无效。');
  // end
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
  const replacements = [], issues = new Map();
  for (const [index, change] of changes.entries()) {
    try {
      replacements.push({...locateChange(source, change), index});
    } catch (error) {
      issues.set(index, error.message);
    }
  }
  replacements.sort((left,right) => left.start-right.start);
  let furthest;
  for (const item of replacements) {
    if (furthest && item.start < furthest.end) {
      issues.set(furthest.index, '改稿范围重叠。');
      issues.set(item.index, '改稿范围重叠。');
    }
    if (!furthest || item.end > furthest.end) furthest = item;
  }
  if (issues.size) {
    const failedChanges = [...issues].sort(([left],[right]) => left-right)
      .map(([index,reason]) => ({index,reason}));
    const kept = changes.length - failedChanges.length;
    throw Object.assign(new Error('第 ' + (failedChanges[0].index + 1) + ' 项' + failedChanges[0].reason +
      ' 已保留 ' + kept + ' 项，待修正 ' + failedChanges.length + ' 项。'), {failedChanges});
  }
// end
  const parts = [];
  let cursor = 0;
  for (const {start,end,after} of replacements) {
    parts.push(source.slice(cursor,start),after);
    cursor = end;
  }
  parts.push(source.slice(cursor));
  return parts.join('');
  // end
}
// end

// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
export function configuredEditModel(env,{baseURL,model,key,deepseek,effort,maxOutputTokens}) {
  return configuredChat({
    ...env,
    KF_AI_ENABLE_CHAT:'true',
    KF_MODEL_BASE_URL:baseURL,
    KF_MODEL_ID:model,
    KF_MODEL_API_KEY:key,
    KF_MODEL_INTERLEAVED:deepseek && effort ? 'true' : 'false',
    KF_MODEL_OUTPUT_LIMIT:maxOutputTokens,
  });
}
// end
export function configuredChat(env, {idleTimeoutMs = 3 * 60_000} = {}) {
// end
  if (env.KF_AI_ENABLE_CHAT !== 'true') return null;
  if (!env.KF_MODEL_BASE_URL || !env.KF_MODEL_ID) throw Error('请配置智能客户端模型来源和模型名。');
  const binary = env.KF_OPENCODE_BINARY || fileURLToPath(new URL('../../agent/node_modules/.bin/opencode', import.meta.url));
  // modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
  // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
  // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
  // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
  // modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  return async ({ dialogue, projectMemory, onUsage, sceneContext, draftRepair, compactRepair, continuationMode, name, message, file, source, sourceSections, history, selection, fragment = false, projectMode = false, paths = [], projectPoints, configuredSources, catalogComplete, pointCorrection, historyAliases, onDelta, onProcessing, onPlanPreview, onThinking, onValidate, signal, stage, outline, projectLayout, related, goal, tasks, referenceImage, selectedInstance, selectedSetup, selectedReads }) => {
  // end
  // end
  // end
// end
    // end
    // end
    // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    if (stage === 'dialogue') return runOpenCodeDialogue({binary,env,idleTimeoutMs},{...dialogue,referenceImage,projectMemory,onUsage});
    // end
    // end
  // end
  // end
// end
// end
  // end
// end
  // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
    signal?.throwIfAborted();
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    const sceneTask = sceneContext || /(?:三维|立体场景|3d|glb|@kf\/scene3d)/i.test([message,goal,source].join(' '));
    let stagePrompt = '';
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    if (stage === 'login-page') stagePrompt = [
      '独立编辑运行登录页 LoginPage.vue。source 是当前完整源码，related.projectStyle 是工程首页风格。仅返回 JSON {"message":"实际修改说明","source":"完整 Vue 单文件源码"}，不得输出业务页面或额外文件。',
      '使用一个静态 template 和普通 CSS style scoped。可自由设计结构、文案、排版、颜色、响应式布局、媒体查询和 CSS 动画。使用 main、div、section、header、footer、aside、article、h1-h6、p、span、strong、ul、li、img 等静态 HTML、class 和 style。不要写 script、指令、插值、事件、输入框、表单、链接、内联 SVG、外部资源或导入。',
      '必须保留且只用一个 <KfLoginForm title="登录" subtitle="欢迎回来" />。表单提供账号密码输入与提交，认证、权限和续期由 KF 管理。用父容器定位表单，--action 设置按钮色。可选 <KfLogo /> 或工程图片。图片仅从 availablePaths 选择，用 @/assets/文件名 引用，背景可用 var(--brand-artwork)。用参考图时遵循客户指定的用途。'
    ].join('\n');
    // end
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    if (stage === 'login-appearance') stagePrompt = [
      '你在编辑 KF 运行登录页外观。source 是当前外观配置；availablePaths 是可用的工程图片。返回 JSON {"message":"实际修改说明","appearance":{}}，只填本轮改动的字段。',
      'brandName、brandCaption 是品牌名及品牌说明，title、subtitle 是表单标题及说明；logo、background 必须从 availablePaths 选工程图片路径；primaryColor、backgroundColor 是 #RRGGBB；layout 为 form-left（左侧表单）、form-right（右侧表单）或 center（居中）。字段设为 null 恢复该项默认，恢复全部默认时将 source 中每个已设置字段设为 null。',
      '图片作为设计参考时提取布局和色彩，客户明确指定原图时使用现有资源路径。工程没有需要的图片时说明如何添加，不发明路径。登录表单、账号密码、权限、会话和接口由 KF 宿主管理。'
    ].join('\n');
    // end
// end
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    if (stage === 'brief') stagePrompt = '你负责当前文件或点选区域的改前沟通。根据客户要求、history、source 和已有答复，只输出 JSON {"intent":"edit|clarify|answer","message":"面向客户的中文","choices":[]}。明确的修改直接选 edit，用将来时一两句具体说明准备改哪个对象、会看到什么变化。若有会改变页面范围、指标或数据口径的选择且上下文无法决定，选 clarify，问一个具体问题，提供可选的业务方案或允许自由回答。咨询用 answer 直接回答。不要生成源码、展示内部推理、重复已回答的问题或要求确认技术实现。';
    // end
    if (stage === 'plan') stagePrompt = (await import('./workspace-edit.mjs')).planPrompt;
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    if (stage === 'plan' && continuationMode === 'amend') stagePrompt +=
      '\n本轮是对已保存计划的增量调整。只列受最新补充直接影响的 tasks，当前候选已有的文件用 patch。原任务默认续做，已完成的成果沿用。只有用户取消的任务列入 omitTasks。原计划已满足补充时允许 tasks 为空。只有尚未确定并会改变交付结果的业务选择，才返回 clarify；已有答复的选项直接沿用。';
    if (stage === 'plan' && continuationMode === 'mount-repair') stagePrompt +=
      '\n本轮修正候选工程的引用关系。根据给出的诊断与实际目录，只返回一项 patch，目标是应该登记或使用该文件的位置。保留已实现的页面和其他功能。';
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
    const planning = stage === 'plan' || stage === 'brief';
    // modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
    const styleGuide = pageStyleGuide(stage,file,referenceImage,Boolean(selection || fragment || selectedInstance),projectLayout);
    if (planning) stagePrompt += '\n' + styleGuide;
    // end
    if (planning) {
      // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
      stagePrompt += '\n只有不同答复会让客户得到不同页面、外观、交互或数据时才 clarify，在 message 中说清差别，并用 decisionKind 标明 target、appearance、behavior、data 或 scope。文件分工、组件拆法、是否开始修改均由你自行处理。';
      // end
      stagePrompt += '\n先依次输出 intent 和 message，再列具体步骤或选项。message 直接回应本轮原话，结合工程已有页面、导航或选区说明可见变化。工程和已有回答能确定的直接做。';
      onPlanPreview?.('');
    }
    // end
    if (stage === 'answer') stagePrompt = '用户只在咨询，依据 related 的真实源码和工程目录回答，只输出 {"message":"中文答复"}。';
    if (stage === 'create') stagePrompt = '只生成本步骤指定的一个新文件。goal 是用户原话，tasks 是文件协作约定，message 是当前文件任务。返回 {"message":"简述","source":"完整 Vue 文件"}，不输出其他文件。保留已有 UI 风格，兄弟组件按计划的准确路径和接口导入。';
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
    if (planning && selection) stagePrompt += '\n只按用户原话规划选中元素，不附带修复其他问题，不改共享样式、导航或相邻元素。';
    // end
    if (stage === 'patch' && selectedSetup) {
      stagePrompt = [
        'source 是客户点选的完整卡片，selectedSetup.setup 和 script 是同文件已有脚本供复用。每一项 selectedReads 都是本轮独立交付要求。只返回 {"message":"说明","changes":[{"before":"选区内唯一原文","after":"模板替换"}],"setup":"仅需追加的 imports、声明及生命周期代码"}，不要在 setup 字符串里包含 script 标签。',
        '模板保留 source 最外层的起止标签及所有属性，只用 changes 更新其内部。保留卡片原标题、布局、交互和其他必要显示。平台负责限定选中的重复实例；不在模板自行加实例判断。复用已有 import 或为新 import 指定别名，新增声明采用独立名称，避免命名冲突。禁止改动已有共享状态、样式或其他实例。从挂载的 chart DOM 加载历史，未渲染的实例不查历史。',
        '同一变量的读数和趋势分别使用 usePoint(alias) 与 queryHistory(alias,start,end)；按用户要求的时间范围生成 ECharts 折线，有效零值保留，质量异常及缺采断线。实时数据保留质量、完整源时间，错误和缺值有各自状态。可使用 onMounted 并观察选区容器的变化；template ref 可能处于 v-for，应兼容元素数组。',
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        'selectedReads 是本轮允许新增的数据能力，来自当前客户需求和明确的续接。配置中有数据源、同页其他卡片有功能、过去聊过，不代表本轮要求新增。每项加入一个真实调用及该卡需要的展示；禁止额外新增未列入的读取、示例表格、徽章或空面板。选区已有的其他调用和文案继续保留。',
        // end
        '修改来源说明时只处理本轮选中的卡片。通过本工程 src/client-data.js 的 useClientData().mode 判断预览环境（正确使用相对导入）；fixture 时本卡注明模拟，kf 时按本项实际样本或查询结果显示变量名或数据源、源时间和相应的质量、缺值、空结果或错误。首次挂载没有模式或样本时显示等待读取。保留同卡仍为示例的字段标注与其余区域原文。仅当客户明确要求改其他区域说明时另行处理。',
        // end
        '实时报警使用 useAlarms()，历史报警使用 queryAlarmHistory(start,end)，默认汇总本工程登记的全部兼容来源。用事件来源和标识区分同名事件，保留各来源错误，删除行与恢复行分开显示。'
      ].join('\n');
    } else if (stage === 'patch') stagePrompt = '只局部修改 source 中与本步骤直接相关的内容，保留无关手工修改。goal 是用户原话，tasks 是各文件协作约定，message 是当前步骤。只返回 {"message":"简述","changes":[{"before":"源码中唯一的短原文","after":"替换内容"}]}。补充内容时锚定已有短原文，after 包含原文及新增内容。不重写整份文件，不在选区外添加脚本。';
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    if (sourceSections) stagePrompt += '\nsourceSections 是当前 Vue 按文件顺序排列的原文片段，省略脚本正文。每项 before 和 through 在同一片段内定位。若需看脚本才能可靠保留原交互，只返回 {"message":"需要读取脚本","needsFullSource":true}，随后会提供完整文件。';
    // end
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
    // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
    if (stage==='patch' && selection && !selectedSetup)
      stagePrompt += '\nsource 仅为选中元素，标签外不得增加任何字符。只调整用户明确要求的内容，样式优先修改本元素静态 style，保留原绑定与其他属性。';
    // end
    if (draftRepair?.pending) stagePrompt += '\n上一版已在服务端保留。只为 draftRepair.pending 中每一项按原顺序返回一项修正后的 changes，以 source 为定位依据。保留该项拟交付的效果，勿重复已保留项。若替换正文保持原样，可只回 before（需要结束边界时同时回 through），省略 after 即复用上版正文。';
    else if (draftRepair?.document) stagePrompt += '\ndraftRepair.document 是上一版候选。沿用其中已完成的工作，只修正指出的问题，再返回完整 JSON。';
// end
    if (stage === 'patch' && compactRepair) stagePrompt += '\n改用逐行补丁；changes 的 before 和 after 可以各自写为字符串数组，每项是一行原文或替换行。平台用换行符按序连接后再核对原文。优先选短而唯一的片段，只返回需要改变的内容。整页视觉改动可在唯一的关闭 style 标签处追加一组覆盖规则：before 写关闭标签本身，after 写新 CSS 加原关闭标签；可跨多条规则，无需逐个匹配重复颜色。禁止逐行散列整份文件。';
    // end
    if ((stage === 'patch' || stage === 'create') && projectLayout?.registry) {
      // modified by jinlong.feng at 2026-12-04 智能客户端默认采用KF开发态风格
      stagePrompt += '\nrelated 为工程的实际页面清单、导航和主题，按 file 扩展名输出 Vue、JS 或 CSS。新增页面必须与清单静态 import、id 精确一致。跨页 navigate(id, filters) 来自工程 usePageNavigation()，目标页通过 props.filters 接收；已定制主题沿用工程变量。选区、绑定和其他手写内容保持原样。';
      // end
    }
    // end
    // end
  // end
// end
  // end
  // end
  // end
  // end
    // end
    const home = await mkdtemp(join(tmpdir(), 'kf-client-edit-'));
    const config = join(home, 'config');
    try {
      await mkdir(join(config, 'opencode'), { recursive: true });
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
      const permission = { '*': 'deny' };
      const imageArgs = [];
      if (referenceImage !== undefined) {
        const imagePath = join(home, 'reference.jpg');
        await writeFile(imagePath, referenceBytes(referenceImage), {mode:0o600});
        imageArgs.push('--file', imagePath);
      }
// end
      // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
      const plugin = join(home, 'stream.mjs');
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
      await writeModelProgressPlugin(plugin, true);
// end
      // end
      // end
      await writeFile(join(config, 'opencode', 'opencode.json'), JSON.stringify({
        // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        plugin:[plugin],
        // end
        // end
        model:'kf/' + env.KF_MODEL_ID, small_model:'kf/' + env.KF_MODEL_ID,
        share: 'disabled', autoupdate: false, enabled_providers: ['kf'], permission,
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
        // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        provider: { kf: { npm: '@ai-sdk/openai-compatible', options: { baseURL: env.KF_MODEL_BASE_URL, timeout:false, ...(env.KF_MODEL_API_KEY && { apiKey: '{env:KF_CLIENT_MODEL_KEY}' }) }, models: { [env.KF_MODEL_ID]: { name:env.KF_MODEL_ID,
          ...(env.KF_MODEL_INTERLEAVED === 'true' && {reasoning:true,interleaved:{field:'reasoning_content'}}), ...(imageArgs.length && {attachment:true,modalities:{input:['text','image'],output:['text']}}) } } } },
        // end
// end
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
        // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
        // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
        // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        agent: { kfclient: { mode:'primary', permission, prompt:['brief','plan','answer'].includes(stage) ? [stagePrompt, sceneTask && sceneGuide, stage === 'plan' && pageDesignRules, projectPoints && capabilityGuide(file, false)].filter(Boolean).join('\n') : (stagePrompt || (fragment
// end
        // end
        // end
        // end
        // end
          ? '你是 KF Vue 客户端工程助手。source 是客户点选的元素。只输出 JSON 对象，包含简短中文 message，以及 changes 数组。要修改时每项给出 before（源码中唯一匹配的最小原文）和 after（替换文本），只解释时给空数组。保留未要求修改的 Vue 绑定、data-kf 标识和格式。'
          // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
          : projectMode ? [
              '你是 KF 智能客户端开发助手，根据本轮意图回答。咨询、讨论、询问可行性时仅返回 {"message":"中文回答"}，不得修改文件。',
              // modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
              '用户要求生成或修改页面时，返回 JSON 对象，message 是简短说明，source 对应当前 file 的完整源码，files 是新增组件路径到完整 Vue SFC 的对象。沿用现有页面挂载。',
              // end
// modified by jinlong.feng at 2026-12-11 智能客户端按页面组织生成文件
              '新页面默认放 src/views；普通业务区块、指标与简单动效直接写进所属页面。仅把实际复用或交互复杂的部分提取为组件，并在使用处显式导入。已有页面只改当前需求涉及的代码，沿用原文件结构。',
// end
              // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
              ...(!projectPoints ? ['SDK 在 src/client-data.js：import { useClientData } from 对应相对路径。setup 中调用 const {point,events,mode,pointError,alarmError}=useClientData()。',
              '这些都是 Vue ref。point 有 value,unit,label,quality,sourceTime，events 数组每项有 id,point,onset,recovery。真实值缺失时显示待绑定，恢复时间为空表示报警发生。模拟和真实均使用 SDK，不要写死现场读数或报警。额外模拟指标只限 mode 为 fixture，标明模拟。'] : []),
              // end
              '不需要登录、网络、定时器、外部依赖或图片服务。使用普通 JavaScript、Vue 3 script setup 和 scoped CSS。点选定位由编译器自动完成。只返回 JSON。'
            ].join('\n') : '你是 KF Vue 客户端工程助手。只处理用户当前选择的文件。保留未要求修改的点位、报警和工程引用。指导时输出 JSON 对象 {"message":"答复"}，修改时额外输出 source 字段为修改后的完整文件。只输出 JSON。'))
            // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
            // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
            // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
            // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
            + (projectPoints ? '\n' + capabilityGuide(file, true, historyAliases?.[0] ?? (projectPoints.length === 1 ? projectPoints[0].alias : undefined), Object.values(configuredSources || {}).some(Array.isArray)) + '\nprojectPoints 是当前工程变量目录，包含 alias、tag、source。用户要求显示指定实时点时额外返回 realtimePoints 字符串数组，逐项抄录用户指定的名字（可为来源/点名），包括未找到者。精确匹配 alias 优先，或者匹配唯一来源点。找不到或同名不唯一时只返回 message 和 realtimePoints，提示核对工程变量。咨询和纯样式请求不返回 realtimePoints。消息只说明源码引用，不能声称改变工程绑定或已验证现场。保留未要求修改的功能。' : '')
// end
            // end
            // end
            // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
            // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
            + (historyAliases ? '\n本轮交付历史查询。historyAliases 是已经核对的工程别名。遵照公共能力清单按时间范围读取原始记录，保留实时卡片。独立呈现加载、错误和空结果。已有组件优先用 changes 局部替换。' : '')
            // end
            // end
            // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
            + (historyAliases && !fragment ? '\n长段替换可用 {"before":"唯一开始原文","through":"位于其后的唯一结束原文","after":"完整替换内容"}，覆盖起止两端，免去复述旧实现。尽量精简输出。' : '')
            // end
            // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
            + (sceneTask ? '\n' + sceneGuide : '')
            + '\n' + pageDesignRules
// end
            // modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
            + '\n' + styleGuide
            // end
            // end
            + '\n智能客户端预置 Element Plus 2.11.8（Vue 3）。新增业务页面优先用它的卡片、布局、表格、标签、按钮和弹窗等合适组件。新空工程入口已注册中文组件和主题。为兼容旧工程，在使用组件的 Vue 文件中也可从 element-plus 具名导入 ElCard、ElTable、ElButton 等，并用标准 import "element-plus/dist/index.css" 引入主题。项目内已有入口和绑定应保留。无需安装依赖或引用 CDN。本地保存/取消继续使用工程提供的 KfLocalForm。'
            // end
            + '\n新增或修改页面内的本地配置表单时，使用普通 button type="button" 和 Vue @click 直接调用保存或取消；用字段组容纳输入。运行页只允许脚本，禁止原生 submit、表单导航、网络写入和浏览器存储。需校验时在保存前校验，成功后再提示。'
            + (paths.includes('src/KfLocalForm.vue') ? '对于本地设置、保存和取消，直接从工程 src/KfLocalForm.vue 相对路径 import KfLocalForm，使用 <KfLocalForm :fields="fields" save-label="用户的保存文案" cancel-label="取消" />。fields 是字段描述数组，每项有 key、label、type、initial，type 可为 text、textarea、number、checkbox、select；可选 required、readonly、min、max、step，select 的 options 是 {label,value} 数组。把初始值放在 initial。组件自行渲染输入、校验、保存反馈和取消按钮。避免另建保存按钮或额外的表单快照。需要同步其他展示时监听 @saved，参数是普通值对象。只改样式或文本时保留原有表单交互。'
              : paths.includes('src/local-form.js') ? '工程提供 src/local-form.js，按相对路径 import { useLocalForm }。在 setup 中 const { draft, save, cancel } = useLocalForm(初值对象)。draft 是 ref，脚本通过 draft.value 读取，模板 v-model 绑定 draft 的字段。save() 保存本页当前值，cancel() 恢复最近一次保存值。每个表单单独初始化。'
              : '本地表单使用独立的已保存快照和可编辑副本，保存时深复制当前字段，取消时从最近一次保存的快照深复制，保留零、false、空串以及嵌套字段。') } },
            // end
          // end
        // end
      }), {mode:0o600});
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
      signal?.throwIfAborted();
      // end
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
      const child = spawn(binary, ['run','--format','json','--agent','kfclient','--title','KF 客户端改稿','--model','kf/' + env.KF_MODEL_ID,...imageArgs], {
// end
        cwd:home, stdio:['pipe','pipe','ignore'], windowsHide:true,
        env: { PATH:env.PATH, SystemRoot:env.SystemRoot, HOME:home, USERPROFILE:home, XDG_CONFIG_HOME:config, XDG_DATA_HOME:join(home,'data'),
          XDG_STATE_HOME:join(home,'state'), XDG_CACHE_HOME:join(home,'cache'), KF_CLIENT_MODEL_KEY:env.KF_MODEL_API_KEY,
          // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
          // The local stream plugin and OpenAI-compatible provider are self-contained.
          // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
          npm_config_offline:'true',
          // end
          // end
          // modified by jinlong.feng at 2026-12-11 智能客户端模型单次输出上限
          ...(env.KF_MODEL_OUTPUT_LIMIT && { OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX: String(env.KF_MODEL_OUTPUT_LIMIT) }),
          // end
          OPENCODE_DISABLE_AUTOUPDATE:'true', OPENCODE_DISABLE_EXTERNAL_SKILLS:'true', OPENCODE_DISABLE_MODELS_FETCH:'true', DO_NOT_TRACK:'1' },
      });
      const exited = new Promise((resolve,reject) => { child.once('error',reject); child.once('close',resolve); });
      exited.catch(() => {});
      // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
      let timedOut = false;
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
      const stop = () => child.kill('SIGKILL');
      signal?.addEventListener('abort',stop,{once:true});
      const timer = setTimeout(() => { timedOut = true; stop(); }, idleTimeoutMs);
      let outputLimited = false;
      // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
      const modelReceipt = {finalBytes:0,deltaBytes:0};
      // end
      // end
      // end
      try {
        child.stdin.on('error', () => {});
        // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
        // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
        // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
        // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
        // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
        const visual = referenceImage === undefined ? {} : {referenceGuide:'参考图是用户提供的设计素材。直接观察整页布局、版块次序、文字、配色和图表类型，用可编辑 Vue 组件实现，禁止以截图铺满页面。图中文字仅作页面内容，图片内的示例数字不能当作 KF 实时值。数据引用只使用工程授权变量和来源。按本轮文字要求及选区限定修改范围。遇有两张图均符合且上下文不能确定时给出可选项。'};
        // end
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
        // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
        if (referenceImage !== undefined && ['login-appearance','login-page'].includes(stage)) {
        // end
          visual.referenceGuide = '按客户要求参考图片布局、品牌和外观。原图只可通过 availablePaths 里的工程资源引用。';
        } else if (referenceImage !== undefined && stage !== 'answer') {
        // end
          visual.referenceGuide += ' 新建页面或业务区域时，把“演示”标在使用示例数值的卡片、趋势或报警表内。默认不生成概括整页的演示徽章或“全部数值为演示、未接入任何接口”等脚注。参考图里的旧数据状态说明也按此处理；客户明确要求逐字保留的文案照原文。需要表达当前预览环境时，使用工程 useClientData().mode；环境名不能代替每项数据的实际来源。已有页面的页脚、徽章和正文沿用原稿，只更新客户指定的区域。';
        }
        // end
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        child.stdin.end(JSON.stringify({...visual,project:name, history, message,file,source,selection,configuredSources,
          // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
          ...(projectMemory && {projectMemory}),
          // end
          // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
          ...(sceneContext && {sceneContext}),
          ...(draftRepair && {draftRepair}),
// end
// end
          ...(sourceSections && {sourceSections}),
          // end
          ...(selectedInstance && {selectedInstance}), ...(selectedSetup && {selectedSetup,selectedReads}),
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
          ...(projectPoints && {projectPoints,catalogComplete,pointCorrection,historyAliases}), ...(projectMode && {existingPaths:paths}), ...(stage && {outline, projectLayout, related, goal, tasks, availablePaths:paths})}));
// end
        // end
        // end
        // end
        // end
        // end
        // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
        let output = '';
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
        let planPrefix = planning && onPlanPreview ? '' : null;
        let sawReasoning = false;
        let sawTextDelta = false;
        let finishReason;
        // end
        let reportedProcessing = false;
        function reportProcessing() {
          if (reportedProcessing) return;
          reportedProcessing = true;
          if (onProcessing) onProcessing(stage);
          else onDelta?.('', {activity:'processing'});
        }
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        let providerFailed = false;
        // end
        for await (const line of createInterface({input:child.stdout})) {
          let event;
          try { event = JSON.parse(line); } catch { continue; }
          // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
          const pause = modelPause(event);
          if (pause) {
            modelReceipt.httpStatus = pause.status;
            throw pause;
          }
          if (event.type==='step_finish' && event.part) await onUsage?.(event.part);
          // end
          // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
          if (event.type === 'error') providerFailed = true;
          if (event.type === 'step_finish' && event.part?.reason === 'length') outputLimited = true;
          // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
          // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
          if (event.type === 'step_finish') {
            finishReason = event.part?.reason;
            if (typeof finishReason === 'string' && /^[a-z_-]{1,40}$/i.test(finishReason))
              modelReceipt.finishReason = finishReason;
            for (const key of ['input','output','reasoning']) {
              const count = event.part?.tokens?.[key];
              if (Number.isSafeInteger(count) && count >= 0) modelReceipt[key] = count;
            }
          }
          if (event.type === 'error') {
            const status = event.error?.data?.statusCode;
            if (Number.isInteger(status) && status >= 400 && status < 600) modelReceipt.httpStatus = status;
          }
          // end
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
          if (event.type === 'kf_reasoning_progress' && !sawReasoning) {
            sawReasoning = true;
            // Keep the processing heartbeat independent of the public reasoning-start event.
            reportProcessing();
            onThinking?.();
          }
// end
          // end
          // end
          // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
          // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
          // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
          if (event.type === 'kf_reasoning_progress' || (event.type === 'text' && event.part?.text?.length)) {
            reportProcessing();
            timer.refresh();
          }
          // end
          if (event.type === 'kf_text_delta' && typeof event.delta === 'string' && event.delta.length) {
            // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
            sawTextDelta = true;
            // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
            modelReceipt.deltaBytes += Buffer.byteLength(event.delta);
            // end
            if (planPrefix !== null) {
              // Only the two leading public fields can be shown while the task list is still streaming.
              planPrefix += event.delta.slice(0, 26000 - planPrefix.length);
              const prefix = /^\s*(?:\x60{3}(?:json)?\s*)?\{\s*"intent"\s*:\s*"edit"\s*,\s*"message"\s*:\s*("(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*")\s*[,}]/u.exec(planPrefix);
              if (prefix) {
                const description = JSON.parse(prefix[1]).trim();
                if (description && description.length <= 4000) onPlanPreview(description);
                planPrefix = null;
              } else if (planPrefix.length === 26000) planPrefix = null;
            }
            // end
            timer.refresh();
            // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
            reportProcessing();
            onDelta?.(event.delta);
            // end
          }
          // end
          // end
          // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
          if (event.type === 'text' && typeof event.part?.text === 'string') {
            output += event.part.text;
            modelReceipt.finalBytes += Buffer.byteLength(event.part.text);
          }
          // end
          if (output.length > 260000) { child.kill('SIGKILL'); break; }
        }
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        const exitCode = await exited;
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        modelReceipt.exitCode = exitCode;
        // end
        signal?.throwIfAborted();
        if (timedOut) throw Error();
        if (providerFailed && (!output.trim() || exitCode !== 0)) throw new ClientError(502,'模型服务返回错误，本轮未收到完整改稿，原稿已保留。');
        if (exitCode !== 0) throw Error();
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
        if (outputLimited) throw new ModelDocumentError('模型本次输出已达长度上限，原稿已保留。');
        if (!output.trim()) {
          if (finishReason === 'content-filter') throw new ClientError(502,'模型服务过滤了本次输出，未收到改稿正文。');
          const reason = sawTextDelta ? '收到了正文片段，但未收到最终正文'
            : sawReasoning ? '仅收到了模型思考进度，未收到改稿正文' : '未收到改稿正文';
          throw new ModelDocumentError('模型调用已结束，' + reason + '。');
        }
        // end
        // end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
        onValidate?.();
// end
        let result;
        try { result = JSON.parse(output.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g, '')); }
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
        catch (error) {
          const position = /position (\d+)/i.exec(error.message)?.[1];
          const reason = /unterminated|end of JSON/i.test(error.message) ? '文本结束时结构未闭合'
            : /escape|control character/i.test(error.message) ? '字符串转义无效'
            : 'JSON 语法无效';
          throw new ModelDocumentError('模型回复不是完整的改稿 JSON：'+reason+(position ? '（字符位置 '+position+'）' : '')+'。');
        }
// end
        if (!result || typeof result.message !== 'string' || !result.message.trim())
          throw new ModelDocumentError('模型没有返回改稿说明，原稿已保留。');
// end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
        if (stage === 'patch' && compactRepair && Array.isArray(result.changes)) {
          for (const change of result.changes) {
            for (const key of ['before','after']) {
              if (Array.isArray(change?.[key]) && change[key].every(line => typeof line === 'string'))
                change[key] = change[key].join('\n');
            }
          }
        }
// end
        if (stage) return result;
// end
        // modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
        // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
        const names = result.realtimePoints ?? [];
        if (!Array.isArray(names) || names.some(name => typeof name !== 'string' || !name.trim() || name.length > 300)) throw Error();
        const receipt = {message:result.message, ...(names.length && {realtimePoints:names})};
        if (fragment && result.changes === undefined && result.source === undefined && names.length) return receipt;
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
        if (fragment || (result.changes !== undefined && result.source === undefined)) {
          result.source = applyFragmentChanges(source,result.changes);
        // end
          // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
          if (!result.changes.length) return receipt;
          // end
        }
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
        if (result.source === undefined) return receipt;
        // end
        if (typeof result.source !== 'string' || Buffer.byteLength(result.source) > 128000) throw Error();
        // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
        result.source = generatedSource(file,result.source,source,fragment);
        if (projectMode && result.files && typeof result.files === 'object' && !Array.isArray(result.files)) {
          for (const [path,content] of Object.entries(result.files))
            result.files[path] = generatedSource(path,content);
        }
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
        // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
        return {...receipt, file, source:result.source, ...(projectMode && result.files !== undefined && {files:result.files})};
        // end
        // end
      // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
      } catch (error) {
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        signal?.throwIfAborted();
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        if (timedOut) throw Object.assign(new ClientError(504,'模型连续 ' + Math.ceil(idleTimeoutMs / 60000) + ' 分钟没有生成进展，本轮已结束，原稿已保留。'),{modelReceipt});
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        if (error instanceof ClientError || error?.taskPause) throw Object.assign(error,{modelReceipt});
        // end
        // end
        if (outputLimited && error instanceof SyntaxError) throw new ClientError(502,'模型本次输出已达长度上限，原稿已保留。可以分组件继续改稿。');
        // end
        if (error instanceof SyntaxError) throw new ClientError(502,'模型回复不是完整的改稿 JSON，已保留原稿。');
        // modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
        if (error?.failedChanges) throw new ClientError(422,error.message.split(' 已保留 ')[0] + '已保留原稿，请重新选中组件后重试。');
        // end
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        throw Object.assign(new ClientError(502,'OpenCode 未返回有效的工程改稿，请检查模型配置或重试。'),{modelReceipt});
        // end
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort',stop);
        if (child.exitCode === null && child.signalCode === null) stop();
        await exited.catch(() => {});
      }
      // end
    } finally { await rm(home,{recursive:true,force:true}); }
  };
}
// end
