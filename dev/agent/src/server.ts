// modified by jinlong.feng at 2026-11-20 KF开发助手M1
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
// modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
import { randomBytes, randomUUID } from 'node:crypto';
// end
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { Store } from './store.ts';
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
import { chatFileCleaner } from './physical-deletion.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
// modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
// modified by jinlong.feng at 2026-11-23 KF计算脚本生成与用电量验算
// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
import {scriptPurposeQuery, scriptPurposeQuestion, unspecifiedScriptGoal} from './skills.ts';
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
import {customAlarmScript, customAlarmQuery, alarmScriptTarget} from './custom-alarm-script.ts';
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
import {planningExcerpt,planningHistory,referencedPoint,relevantTurns,type PriorTurn,type Receipt,type TurnDecision} from './authoring-intent.ts';
// end
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
import {primaryTool,evidenceRoutes} from './turn-policy.ts';
// end
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
import {fieldLabels, publicFact, type CollectionFact, type MonitorQuery} from './collection-facts.ts';
import {composeDialogue, type DialogueGroup, type DialogueTurn} from './dialogue-answer.ts';
// modified by jinlong.feng at 2026-11-30 工程对象续问与验证
// modified by jinlong.feng at 2026-11-30 工程清单范围续用
// modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
import { availableDatasets, columnCatalog, datasets, matchingWords, pendingReadInstruction, routeInstruction, rowInstruction, sameWorkScope, tablePlanInstruction, workInstruction, type Workset } from './engineering-view.ts';
// end
// modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
import { itemResults,calculationInstruction, requirementInstruction, requirements, reviewEngineeringAnswer } from './engineering-calculation.ts';
// end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
import {appTarget} from './runtime.ts';
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { inspectSmartAlarmRule, projectVariableReport, smartFilter, traceSmartClient } from './smart-client-trace.ts';
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import {clientRead, qualityExplanation} from './client-question.ts';
import {nativeUpgrade} from './native-upgrade.ts';
import {scriptExecution} from './script-execution.ts';
// end
import {engineeringGuide} from './engineering-guide.ts';
// end
import { inspectSmartClientRuntime, smartClientRuntimeTargets, smartObservationPlan } from './smart-client-runtime.ts';
// end
// end
// end
import { engineeringQuery, type ReadProgress } from './engineering-query.ts';
// end
// end
// end

// end
import {savedTrigger,monitoredValue,sourceStatus} from './turn-evidence.ts';
// end

// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
import {progressAnswer, readableTasks, planDescription, setPlanDescription,matchingPlanTasks} from './plan-goal.ts';
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
import {sourceSetupReference, topicGuide} from './skills.ts';
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {visibleProjects} from './solution-start.ts';
import {calculateFunctionCases} from './standalone-host.ts';
import {selectBackground,afterDecision,workspaceVersions,visibleWorkspace,applyWorkspace,formatBackground,type Workspace} from './plan-background.ts';
import {prepareWorkspace,ruleRequirements,type Prepared} from './plan-background-turn.ts';
import {savedAlarmProject} from './plan-project-status.ts';
// end
// end
// end

import {eventAnswer,eventJournal,readAppEvents} from './alarm-events.ts';
// end
// end
// end
// end
import { prepareCalculation, generationQuery } from './calc-generation.ts';
// modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
import { formulaScope, formulaQuery, formulaInventory, compileFormula, clarifyFormula } from './formula.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
import { supportedTool,queryTools } from './query-tools.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF条件事件脚本生成与验收
// modified by jinlong.feng at 2026-11-23 KF自定义函数生成与调用验收
// modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
import {scriptEnvironment,scriptContracts,authorQuery,draftQuery,checkSubmission,checkDraftHosts,hasUncheckedScript,bindDraftFunctions,bindMemoryPlan,memorySetup,periodSetting,type MemoryVariable,scriptMenuNames} from './script-authoring.ts';
// end
// end
// end
// end
// end
// end
// end
// end
// modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
// modified by jinlong.feng at 2026-11-24 KF确认口径执行校验
import {planBusinessProbe,runBusinessProbe} from './business-probe.ts';
// end
import {qualityBindingErrors, qualityProbe} from './quality-probe.ts';
// end
import { runtimeReference, readRuntimeQuery } from './calc-runtime.ts';
// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
import { exampleFamily, type ExampleOptions } from './calc-runtime.ts';
import { connectionFamily, connectionForExample } from './calc-sources.ts';
import { mentionedDatabases } from './skills.ts';
// end
// end
// modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
// modified by jinlong.feng at 2026-11-27 调用续问按本轮交付
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
import {callMaterials} from './call-answer.ts';
import {deliveryProfile,exitInstruction,readExitItems,reviewDeliveries,type ExitItem} from './final-delivery.ts';
import {readTurnDecision} from './authoring-intent.ts';
// end
import {priorCallAnswer} from './call-answer.ts';
// end
import { deliveredRequestBody, requestGuide } from './request-guide.ts';
// end
import { projectVariableList, readCalcQuery, sectionForMenu } from './calc-config.ts';
// end
// end
// end
import { Center } from './center.ts';
import {
  HttpError,
  readContext,
  identifier,
  textField,
  missing,
  type Context,
  type Evidence,
} from './shared.ts';
// modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
import {
  canUseTool,
  // modified by jinlong.feng at 2026-11-23 KF计算工具计额与写入契约
  invokeQueryTool,
  // end
  modelSettings,
  projection,
  relay,
  reviewModelDraft,
  runOpenCode,
  type ModelRun,
} from './opencode.ts';
// end
import { compareInputs, evidenceGuide } from './guidance.ts';
// modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
// modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
import { parseGuidance, sameSelection } from './next-step.ts';
// modified by jinlong.feng at 2026-11-23 KF意图澄清与续问
import { clarificationQuestion } from './model-answer.ts';
// end
import { resolveModelAnswer, sourceTitle, type ToolText, type AnswerSource } from './model-answer.ts';
// end
// end

// modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
// modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
// modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
// modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
// modified by jinlong.feng at 2026-11-21 KF方案起步与开发流程指导
import { isQueryTool, readPointQuery, readQueryArguments } from './query-tools.ts';
// modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
// modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
import { inspectControlBinding, readBindingQuery } from './control-binding.ts';
// end
import { inspectCollectionSetup, readSetupQuery } from './collection-setup.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
// modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
import { planFromEntry, readStartQuery, startSolution } from './solution-start.ts';
// end
// end
// end
import { inspectClientPoints, pointProjection } from './client-points.ts';
// end
import { variableInventoryAnswer } from './client-variables.ts';
// end
// end
import { checkCandidate } from './candidate.ts';
import { traceReferences } from './trace.ts';
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
// modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
import {memoryRows, extractMemory, publicMemory, uptimeDecision, asksUptimeWindow, type MemoryItem} from './task-memory.ts';
// modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
import {requestedOutputs,lookupAdviceTopic,planningJson} from './task-memory.ts';
import {completeScriptDelivery,exampleReviewInstruction} from './script-delivery.ts';
import {draftSchema} from './script-authoring.ts';
// end
// end
// end
// end
import { readSkill } from './skills.ts';
import { scriptExample } from './examples.ts';
// modified by jinlong.feng at 2026-11-21 KF采样与报警事件联查
import { alarmRoute, type AlarmRoute } from './alarm-route.ts';
import { alarmTargets, correlateAlarm, alarmLines, type AlarmBatch } from './alarm-samples.ts';
// modified by jinlong.feng at 2026-11-22 KF报警规则回读
// modified by jinlong.feng at 2026-11-22 KF计算脚本运行回读
// modified by jinlong.feng at 2026-11-22 KF报表数据集运行核对
// modified by jinlong.feng at 2026-11-22 KF三维部件绑定回读
import { SceneJournal } from './scene-journal.ts';
// end
import { ReportJournal } from './report-journal.ts';
// end
import { CalcJournal } from './calc-journal.ts';
// end
import { inspectAlarmRule, compareRuleBatch, readRuleQuery, type RuleQuery } from './alarm-rule.ts';
async function ruleReport(owner: string, token: string, entry: Context, query: RuleQuery, chat?: string) {
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const result = entry.kind === 'smart-client' ? await inspectSmartAlarmRule(center,token,entry,query) :
    await inspectAlarmRule(center, token, entry, query);
  // end
  const lines = [...result.lines, 'Center 规则回读 · ' + result.at];
  const dependencies: (Context & { runtimeApp?: string })[] = [...result.dependencies];
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  if (entry.kind === 'smart-client') chat = undefined;
  let captures = 0,
  // end
    conflicts = 0,
    complete = 0,
    priorVersions = 0;
  if (chat) {
    store.chat(owner, chat);
    const rows = store.db
      .prepare('SELECT * FROM alarm_rule_captures WHERE chat=? ORDER BY rowid DESC LIMIT 4')
      .all(chat);
    const permitted = accessChecker(token);
    for (const row of rows) {
      const origin = JSON.parse(String(row.context)) as Context;
      if (
        entry.kind === 'page' &&
        (entry.projectId !== origin.projectId ||
          entry.object !== origin.object ||
          entry.control !== origin.control)
      )
        continue;
      if (!(await permitted(row))) continue;
      const details = compareRuleBatch(result.rule, JSON.parse(String(row.batch)));
      if (!details) continue;
      if (details.comparison === 'conflict') conflicts++;
      if (details.comparison === 'consistent') complete++;
      if (details.priorVersion) priorVersions++;
      captures++;
      lines.push('现场联查 ' + row.id, ...details.lines);
      dependencies.push(...JSON.parse(String(row.dependencies)));
    }
  }
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  if (!captures && entry.kind !== 'smart-client')
  // end
    lines.push(
      '本段对话尚无可比对的同词条规则快照。需要解释实际事件时，在目标运行报警窗关联扩展，再执行“联查采样与报警”。',
    );
  const check = accessChecker(token);
  if (!(await check({ context: JSON.stringify(entry), dependencies: JSON.stringify(dependencies) })))
    throw new HttpError(403, '关联工程或实例权限已变更。');
  return {
    lines,
    dependencies,
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    savedLines: result.lines,
    rule:result.rule,
// end

    at: result.at,
    projection: { state: result.rule.state, captures, conflicts, complete, priorVersions },
  };
}
// end
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
const alarmSessions = new Map<string, { owner: string; chat: string; start: number; route: AlarmRoute }>();

function controlBindingEvidence(result: Awaited<ReturnType<typeof inspectControlBinding>>): Evidence {
  return {
    id: randomUUID(), at: result.at, layer: 'saved', title: '二维控件绑定',
    source: 'client/batchGetPageFile · client/getVariableList · 客户端连接、实时源与数采点权限回读',
    references: [], gaps: [],
    facts: result.lines.slice(0, -1).map(value => ({label: '核对', value})),
    controlBinding: result.projection,
  };
}
// end
// end
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// end
const home = resolve(process.env.KF_AGENT_DATA_DIR || resolve(root, '.state'));
mkdirSync(home, { recursive: true, mode: 0o700 });
// Holding a separate SQLite lock keeps a second service from recovering this service's live runs.
const serviceLock = new DatabaseSync(resolve(home, 'service-lock.sqlite'));
try {
  serviceLock.exec('BEGIN EXCLUSIVE');
} catch {
  throw Error('另一个助手实例正在使用此数据目录');
}
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
const store = new Store(resolve(home, 'assistant.sqlite'));
import { idleSeconds, serviceCapacity, watchModelProgress } from './service-capacity.ts';
const askIdleSeconds=idleSeconds();
const capacity = serviceCapacity(home);
capacity.publish();
setInterval(capacity.publish, 15000).unref();
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
const cleanChatFiles = chatFileCleaner(store.db, home);
void cleanChatFiles();
setInterval(() => { void cleanChatFiles(); }, 60_000).unref();
// end
const center = new Center(
  process.env.KF_CENTER_ORIGIN || 'https://localhost',
  process.env.KF_CENTER_CA,
  process.env.KF_CENTER_CERT_SHA256,
);
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
const legacySettings = modelSettings();
const runModels = new WeakMap<ModelRun, NonNullable<ReturnType<typeof modelSettings>>>();
import {bindModel,listModels,type BoundModel} from './model-connection.ts';
// end
const active = new Map<string, AbortController>(),
  grants = new Map<string, ModelRun>();
// modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
const browserRequests = new Map<
  string,
  { owner: string; ticket: string; receive: (sample: { browser?: unknown; editor?: unknown } | null) => void }
>();
function askRuntimeBrowser(owner: string, id: string, tab: string, context: Context, signal: AbortSignal) {
  if (signal.aborted) return null;
  return new Promise<{ browser?: unknown; editor?: unknown } | null>((resolve) => {
    const ticket = randomBytes(16).toString('hex');
    const done = (sample: { browser?: unknown; editor?: unknown } | null) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      browserRequests.delete(id);
      resolve(sample);
    };
    const abort = () => done(null);
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    const timer = setTimeout(abort, context.kind === 'smart-client' ? 14000 : 9000);
    // end
    signal.addEventListener('abort', abort, { once: true });
    browserRequests.set(id, { owner, ticket, receive: done });
    store.event(id, {
      type: 'observe-screen',
      ticket,
      tab,
      projectId: context.projectId,
      page: context.object,
      control: context.control,
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      ...(context.kind === 'smart-client' && { kind: context.kind }),
      // end
    });
  });
}
// end
let privateBase = '';
const bearer = (request: any) => /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
function json(response: any, value: unknown, status = 200) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}
async function body(request: any, limit = 24000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, '输入过长');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    throw new HttpError(400, 'JSON 格式错误');
  }
}
// modified by jinlong.feng at 2026-11-22 KF计算脚本运行回读
// modified by jinlong.feng at 2026-11-22 KF报表数据集运行核对
// modified by jinlong.feng at 2026-11-22 KF三维部件绑定回读
const sceneJournal = new SceneJournal(store, center);
// end
const reportJournal = new ReportJournal(store, center);
// end
// modified by jinlong.feng at 2026-11-23 KF计算连接双端回执
import {ConnectionJournal} from './connection-receipts.ts';
// modified by jinlong.feng at 2026-11-23 KF计算词典同步回读
// modified by jinlong.feng at 2026-11-23 KF计算脚本依赖回读
import { dictionaryReport } from './dictionary.ts';
import {dependencyKind,dependencyReport} from './dependency.ts';
// end
const connectionJournal = new ConnectionJournal(store,center);
// end
const calcJournal = new CalcJournal(store, center);
// end
// end
// modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
async function calculateFromEvidence(
  tool: 'inspect_calculation_io' | 'compile_calculation_formula',
  token: string,
  owner: string,
  chat: string,
  context: Context,
  args: unknown,
  question = '',
  previousQuestions: string[] = [],
) {
  if (!supportedTool(tool, context.kind)) throw new HttpError(400, '请从计算工程或客户端打开');
  const linked =
    formulaScope(args).scope === 'lastCalculationReceipt'
      ? await calcJournal.recentCalculation(owner, chat, accessChecker(token))
      : undefined;
  const entry = linked?.entry ?? context;
  const inventory = await formulaInventory(center, token, entry, question, previousQuestions);
  const dependencies = [...inventory.dependencies, ...(linked?.dependencies ?? [])];
  const report =
    tool === 'inspect_calculation_io'
      ? { lines: inventory.lines, summary: inventory.summary }
      : compileFormula(entry, inventory, formulaQuery(args));
  if (
    !(await accessChecker(token)({
      context: JSON.stringify(context),
      dependencies: JSON.stringify(dependencies),
    }))
  )
    throw new HttpError(403, '关联工程权限已变更');
  return { ...report, dependencies };
}
// end
function accessChecker(token: string) {
  // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
  const memo = new Map<string, Promise<boolean>>();
  const instances = new Map<string, ReturnType<Center['runtimeAccess']>>();
  return async (row: any) => {
    const contexts: (Context & { runtimeApp?: string; runtimeNode?: string })[] = [
      JSON.parse(row.context),
      ...JSON.parse(row.dependencies ?? '[]'),
    ];
    for (const context of contexts) {
      const key = context.kind + ':' + context.projectId;
      if (!memo.has(key)) memo.set(key, center.allowed(token, context));
      if (!(await memo.get(key))) return false;
      if (context.runtimeApp) {
        if (!instances.has(key)) instances.set(key, center.runtimeAccess(token, context));
        const allowed = await instances.get(key)!;
        if (!allowed.some((app) => app.appId === context.runtimeApp && app.nodeId === context.runtimeNode))
          return false;
      }
    }
    // end
    return true;
  };
}
// modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
function replySource(row: Record<string, unknown>) {
  const source: AnswerSource = row.answer_source
    ? JSON.parse(String(row.answer_source))
    : { kind: row.status !== 'done' ? 'system' : row.intent === 'ask' ? 'legacy' : 'local' };
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  // modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
  // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const {clientInventory:_clientInventory,workset:_workset,engineeringRead:_engineeringRead,dialogueNote:_note,queryState:_queryState,collectionFact:_collectionFact,
  // end
  // end
// end

// end
    finalChecks:_finalChecks,deliveryReview:_deliveryReview,continuity:_continuity,planningHistory:_planningHistory,parts:_parts,trace:_trace,contextTurns:_turns,question:_question,projectId:_project,object:_object,evidenceId:_evidence,...publicSource}=source;
  // end
  // end
// end

  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  return { ...publicSource, ...(row.model_selection && {modelSelection:JSON.parse(row.model_selection)}), label: sourceTitle(source) };
  // end
}
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
function questionTitle(question: string) {
  const chars = Array.from(question.trim().replace(/\s+/gu, ' '));
  return chars.length > 24 ? chars.slice(0, 24).join('') + '…' : chars.join('');
}
// end
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import { pendingByChat, searchHistory } from './history-search.ts';
// end
// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
import { chatReviews, readableReview, saveReviewState, startReviewedTurn } from './review-state.ts';
// end
async function history(owner: string, token: string, id: string) {
  const chat = store.chat(owner, id),
    canRead = accessChecker(token);
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
  // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
  const activities = new Map<string, Map<string, any>>();
  const completedAt = new Map<string, number>();
  const records = store.db.prepare(
    "SELECT e.run,e.data FROM events e JOIN runs r ON r.id=e.run WHERE r.chat=? AND json_extract(e.data,'$.type') IN ('activity','end') ORDER BY e.seq",
  ).all(id);
  for (const record of records) {
    const key = String(record.run);
    const event = JSON.parse(String(record.data));
    if (event.type === 'end') {
      if (Number.isFinite(event.completedAt)) completedAt.set(key, event.completedAt);
      continue;
    }
    if (!activities.has(key)) activities.set(key, new Map());
    activities.get(key)!.set(event.step, event);
  }
  // end
  // end
  // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
  const reviews = chatReviews(store, id);
  // end
  const turns = await Promise.all(
    store.histories(id).map(
      async (row) =>
        (await canRead(row))
          ? {
              id: row.id,
              // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
              ...(reviews.has(String(row.id)) ? {reviewState: reviews.get(String(row.id))} : {}),
              // end
              question: row.question,
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
              activities:[...(activities.get(String(row.id))?.values()??[])],
// end
              context: JSON.parse(String(row.context)),
              status: row.status,
              answer: row.answer,
              // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
              source: replySource(row),
              // end
              evidence: row.evidence ? JSON.parse(String(row.evidence)) : null,
              created: row.created,
              // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
              completedAt: completedAt.get(String(row.id)),
              // end
            }
          : // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            {
              id: row.id,
              status: 'hidden',
              answer: '关联工程不可见',
              source: { kind: 'system', label: 'KF 权限提示' },
            },
      // end
    ),
  );
  const proposals = await Promise.all(
    store.items(String(chat.plan)).map(async (row) =>
      (await canRead(row))
        ? {
            id: row.id,
            run: row.run,
            body: row.body,
            base: row.base,
            status: row.status,
            version: row.version,
          }
        : { id: row.id, status: 'hidden', version: row.version },
    ),
  );
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
  const description=planDescription(store,owner,String(chat.plan));
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  const hasGoal=Boolean(await focusedPlanTask(store,center,owner,token,String(chat.plan),id));
// end
  // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
  const source = store.db.prepare('SELECT run FROM automatic_chat_titles WHERE chat=?').get(id);
  const first = source && turns.find(turn => turn.id === source.run);
  const title = first?.question ? questionTitle(String(first.question)) : chat.title;
  return { id, plan:chat.plan, title, revision:chat.revision, turns, proposals, hasGoal, description, serverNow: Date.now() };
// end
  // end
// end

// end
}
// modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
import { describeScene } from './scene-observation.ts';
function describe(e: Evidence) {
  const fields = e.facts.map((f) => f.label + '：' + f.value);
  return [e.title + '的已保存配置', ...fields, ...e.gaps, describeScene(e.sceneView)]
    .filter(Boolean)
    .join('\n');
}
// end
function summary(e: Evidence) {
  if (!e.facts.length) return '';
  return (
    '已核对 ' +
    e.title +
    ' 的已保存配置。' +
    e.facts
      .map((f) => f.label + '：' + f.value)
      .join('；')
      .slice(0, 1200)
  );
}
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
import {selectedHost, explainSelection} from './selected-script.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
import {trackActivity, turnProgress, type Track} from './query-activity.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF方案级业务总览
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
import {decisionDiagnostics,reviewGate} from './review-constraints.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
// modified by jinlong.feng at 2026-11-24 KF脚本引用角色与确认生成
// modified by jinlong.feng at 2026-11-24 KF确认引用与脚本写回
// modified by jinlong.feng at 2026-11-24 KF脚本确认前事实复核
// modified by jinlong.feng at 2026-11-24 KF工程变量实名交付
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
import {dictionaryNames} from './script-authoring.ts';
import {resolveScriptVariables,verifyVariableReturn,probeValues,type ScriptVariable} from './script-variables.ts';
// end

import {projectText} from './reference-names.ts';
// end
import {reviewNameDiagnostics,recheckClarification,confirmedScriptScope,isScriptConfirmation,scriptMode,isAmendment,amendmentDiagnostics,missingReviewRefs,priorScope,selectTarget,connectEnvironment,approvedBindings,confirmed,checkpointEvidence,readReview,reviewText,type Checkpoint} from './solution-script.ts';
// end
// end
// end
// end
// end
// end
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
import {handoff} from './plan-handoff.ts';
// modified by jinlong.feng at 2026-11-25 方案操作一次交付
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import {applyGoal, commitGoal, focusedPlanTask, goalAnswer, goalView, shortRuleReply, type Goal} from './plan-goal.ts';
// end
// end
// end
import {rememberMonitor} from './handoff-receipts.ts';
import {entryProject, labels} from './handoff-catalog.ts';
import {deliveredBodies} from './handoff-scripts.ts';
// end
import { solutionOverview } from './solution-overview.ts';
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
async function readTaskView(owner:string,token:string,plan:string,chat:string,ctx:Context,goal:Goal) {
  if (entryProject(ctx)) {
    const board=await handoff(center,store,owner,token,plan,{context:ctx,action:'status',chatId:chat},accessChecker(token),goal);
    if (board.taskView) return board.taskView;
  }
  return goalView(center,token,goal,ctx);
}
async function readSolutionOverview(owner:string,token:string,chat:string,ctx:Context,track?:Track,prepare=false){
// end
  const plan = String(store.chat(owner,chat).plan);
  if (entryProject(ctx) && store.db.prepare('SELECT 1 FROM plan_handoffs WHERE plan=?').get(plan)) {
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    const board = await handoff(center,store,owner,token,plan,{context:ctx,action:'status',chatId:chat},accessChecker(token));
// end
    const evidence:Evidence = {scope:'solution',id:randomUUID(),at:new Date().toISOString(),layer:'saved',title:'个人方案接手总览',
      facts:[],references:[],gaps:[]};
    if (!board.flow) {
      const answer = '当前工程尚未加入本方案。请在「接手与续接」核对归属。';
      return {answer,evidence,flow:{projects:[] as Context[],uses:[] as {sourceId:string;point:string;direction:string}[]},dependencies:[ctx],
        summary:{status:'outside',localReference:'[[inspect_solution_overview]]'}};
    }
    const lines = [...board.members!.map(m=>labels[m.kind]+' · '+m.name+' · 归属已确认'),
      ...board.steps!.map(step=>step.title+' · '+step.status+' · '+step.detail),board.next!,'实时订阅待实测'];
    evidence.handoffKey = board.bridgeKey;
    evidence.facts = lines.map(value=>({label:'方案核对',value}));
    const dependencies = prepare ? board.flow.projects.filter(p=>p.kind!=='alarm') : [...board.flow.projects,...board.steps!.flatMap(s=>s.dependencies)];
    if (!prepare) {
      const membership=[...board.members!,...board.extras!].map(m=>({name:m.name,context:{kind:m.kind,projectId:m.projectId,object:'',dirty:false}}));
      const original=await solutionOverview(center,token,store,owner,chat,ctx,accessChecker(token),track,membership);
      lines.unshift(original.answer,'### 接手进度');
      dependencies.push(...original.dependencies);
    }
    if (!await accessChecker(token)({context:JSON.stringify(ctx),dependencies:JSON.stringify(dependencies)}))
      throw new HttpError(403,'方案关联权限发生变化。');
    return {answer:lines.join('\n'),evidence,flow:board.flow,dependencies,summary:{status:'inspected',localReference:'[[inspect_solution_overview]]'}};
  }
// end
  const report=await solutionOverview(center,token,store,owner,chat,ctx,accessChecker(token),track);
  if(!await accessChecker(token)({context:JSON.stringify(ctx),dependencies:JSON.stringify(report.dependencies)}))
    throw new HttpError(403,'方案关联工程权限发生变化。');
  return report;
}
// end
import {projectOverview} from './project-overview.ts';
// modified by jinlong.feng at 2026-12-01 二维选区属性问答
// modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
// modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
import {editorUsage,usageFollowup} from './editor-usage.ts';
// end
import {editorStyleGuide, styleContinuation} from './editor-style-guide.ts';
// end
import {asksPropertyList, parsePropertyPanel, propertyAnswer, type PropertyPanel} from './editor-properties.ts';
// end
async function readProjectOverview(owner:string,token:string,chat:string,ctx:Context,track?:Track){
  store.chat(owner,chat);
  await center.require(token,ctx);
  const permitted=accessChecker(token);
  const report=await projectOverview(ctx,
    (route,params)=>center.call(token,route,{...params,projectId:ctx.projectId}),
    hashes=>calcJournal.overviewReceipts(owner,chat,ctx.projectId,hashes,permitted),track);
  if(!await permitted({context:JSON.stringify(ctx),dependencies:JSON.stringify(report.dependencies)}))throw new HttpError(403,'工程或运行回执权限发生变化。');
  return report;
}
// end
async function execute(
  owner: string,
  token: string,
  chat: string,
  id: string,
  question: string,
  context: Context,
  intent: string,
  controller: AbortController,
  // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
  browserTab?: string,
  scriptDraft?: string,
  // modified by jinlong.feng at 2026-12-01 二维选区属性问答
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  propertyPanel?: PropertyPanel,
  // end
// end
  // end
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  bound?: BoundModel | null,
  query?: ReturnType<typeof clientRead>,
  // end
) {
  const settings = bound?.settings || null;
  // end
  const capability = randomBytes(32).toString('hex');
  // modified by jinlong.feng at 2026-12-07 开发助手长对话中断修复
  const signal = controller.signal;
  // end
  let evidence: Evidence | null = null;
  // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
  let attemptedModel: ModelRun | undefined;
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
  let pendingDelivery:TurnDecision|undefined;
// end

  // modified by jinlong.feng at 2026-11-24 KF业务公式独立执行
  const sampleDiagnostics=new Map<string,string[]>();
// modified by jinlong.feng at 2026-11-24 KF故障样本可达性
  let formulaFailure='';
  const faultNotices=new Set<string>();
// end
  // end
  // end
  try {
    store.event(id, { type: 'status', message: '正在核对本轮入口' });
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    if (intent === 'lookup' && context.kind === 'smart-client') {
      const track = trackActivity(event => { if (!signal.aborted) store.event(id, event); });
      const result = await track('追踪智能客户端已保存绑定', () => traceSmartClient(center, token, context));
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify(result.dependencies), id);
      if (await center.identity(token) !== owner || !await accessChecker(token)(store.run(owner, id)))
        throw new HttpError(403, '工程或实例权限已变化');
      signal.throwIfAborted();
      store.finish(id, 'done', result.lines.join('\n'), null, undefined, undefined,
        {kind:'local', question, projectId:context.projectId, answerEntry:context.kind, tools:['trace_refs'], basis:['trace_refs']});
      return;
    }
    // end
    // modified by jinlong.feng at 2026-12-01 二维选区属性问答
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
    if (intent === 'ask' && context.kind === 'page' && query?.kind !== 'native-upgrade') {
// end
      const selectedName = propertyPanel?.name ?? context.buttonName;
      const selectedType = propertyPanel?.type ?? (context.buttonName ? 'ElementUI_Button' : undefined);
      // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
      let list = asksPropertyList(question, selectedName, selectedType, propertyPanel?.prototypeName);
      // end
      if (!list && selectedName && question.trim() === selectedName) {
        const prior = store.histories(chat).filter(row => row.id !== id).at(-1);
        if (prior && await accessChecker(token)(prior)) {
          const previousContext: Context = JSON.parse(String(prior.context));
          list = previousContext.kind === 'page' && previousContext.projectId === context.projectId &&
            previousContext.object === context.object && (!previousContext.control || previousContext.control === context.control) &&
            // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
            asksPropertyList(String(prior.question), selectedName, selectedType, propertyPanel?.prototypeName);
            // end
        }
      }
      // modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
      let previousStyle: AnswerSource['editorStyle'];
      // modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
      let previousFields:string[]=[];
      if (!list && propertyPanel && (styleContinuation(question) || usageFollowup(question))) {
      // end
        const prior=store.histories(chat).filter(row=>row.id!==id).at(-1);
        if (prior?.status==='done' && prior.answer_source && await accessChecker(token)(prior)) {
          const previous: Context=JSON.parse(String(prior.context));
          if (previous.kind==='page' && previous.projectId===context.projectId &&
              previous.object===context.object && previous.control===context.control) {
            // modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
            const source=JSON.parse(String(prior.answer_source)) as AnswerSource | null;
            previousStyle=source?.editorStyle;
            previousFields=source?.editorFields ?? [];
            // end
          }
        }
      }
      const style=list ? undefined : editorStyleGuide(question,propertyPanel,previousStyle);
      // modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
      const usage=list || style ? undefined : await editorUsage(question,propertyPanel,settings ?
        async (instruction,input)=>{
          try { return await planningJson(settings,signal,instruction,input); }
          catch { signal.throwIfAborted(); return undefined; }
        } : undefined,previousFields,[context.projectId,context.object]);
      if (list || style || usage) {
      // end
        if (await center.identity(token) !== owner || !await accessChecker(token)(store.run(owner,id)))
          throw new HttpError(403,'工程权限已变更');
        signal.throwIfAborted();
        // modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
        const tools=usage ? ['guide_editor_config'] : style ? ['guide_editor_style'] : propertyPanel ? ['read_editor_properties'] : [];
        const source: AnswerSource = {kind:'local', question, projectId:context.projectId, answerEntry:'page',
          tools, basis:tools.length ? tools : ['user'], ...(style && {editorStyle:style.topic}), ...(usage && {editorFields:usage.fields})};
        store.finish(id, 'done', usage?.answer ?? style?.answer ?? propertyAnswer(context, propertyPanel), null, undefined, undefined, source);
        // end
        return;
      }
      // end
    }
    // end
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    if (query) {
      const track = trackActivity(event => { if (!signal.aborted) store.event(id,event); });
      const dependencies: (Context & {runtimeApp?:string;runtimeNode?:string})[] = [];
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      const tool = query.kind==='guide' ? 'lookup_reference' : query.kind==='runtime' ? 'read_runtime' :
        query.kind==='native-binding' ? 'inspect_control_binding' : 'trace_refs';
// end
      const source: AnswerSource = {kind:'local',question,projectId:context.projectId,answerEntry:context.kind,
        tools:[tool],basis:[tool]};
      let lines:string[];
      if (query.kind==='guide') {
        lines=query.lines;
        source.guide=query.module==='page' ? {module:'page'} : {module:'smart-client',sections:query.sections};
        source.delivery='concept';
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
      } else if (query.kind === 'script-execution') {
        const report = await track('核对计算脚本执行与写回返回码', () => scriptExecution(center, token, context, question));
        lines = report.lines;
        dependencies.push(...report.dependencies);
        source.tools = source.basis = ['read_runtime'];
        source.delivery = 'runtime';
      } else if (query.kind === 'native-upgrade') {
        const report = await track('核对原生工程改造范围', () =>
          nativeUpgrade(center, token, context, dependency => { dependencies.push(dependency); }, question));
        lines = report.lines;
        evidence = report.evidence;
        source.tools = source.basis = report.tools;
        source.delivery = 'saved-config';
      } else if (query.kind === 'native-binding') {
// end
        const record = (dependency: Context) => { dependencies.push(dependency); };
        const binding = await track('核对已保存控件和刷新事件', () =>
          inspectControlBinding(center, token, context, {}, record));
        lines = binding.lines;
        evidence = controlBindingEvidence(binding);
        source.delivery = 'saved-config';
        if (binding.projection.state === 'bound') {
          const graph = await track('按已保存控件追溯上游', () =>
            traceReferences(center, token, context, () => [], false, undefined, record));
          source.tools = source.basis = ['inspect_control_binding', 'trace_refs'];
          lines = [...lines, ...graph.trails.map(item => item.status + ' · ' + item.path), ...graph.gaps];
        }
      } else if (query.kind==='inventory') {
// end
        const report = await track('核对工程变量及引用位置',()=>projectVariableReport(center,token,context,
          query.unreferenced,{page:query.page}));
        if (query.revision && query.revision!==report.revision)
          throw new HttpError(409,'上次查询后工程版本已变化，请重新查询全工程变量。');
        source.delivery='variables';
        source.clientInventory={revision:report.revision,unreferenced:query.unreferenced,page:query.page};
        lines=report.lines;
      } else if (query.kind==='trace') {
        const trace = await track('核对已保存脚本与点的读写关系',()=>traceSmartClient(center,token,context,{question}));
        dependencies.push(...trace.dependencies);
        source.delivery='saved-config';
        lines=trace.lines;
      } else {
        const sample = browserTab ? await askRuntimeBrowser(owner,id,browserTab,context,signal) : null;
        signal.throwIfAborted();
        const result = await track('核对运行数据和计算回执',()=>inspectSmartClientRuntime(center,token,context,
          appTarget(question),sample?.browser,{question}));
        source.delivery='runtime';
        dependencies.push(...result.calculationDependencies,...result.dependencies.map(item=>({...context,
          runtimeApp:item.appId,runtimeNode:item.nodeId})));
        lines=[qualityExplanation,...result.lines];
      }
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify(dependencies),id);
      if (await center.identity(token)!==owner || !await accessChecker(token)(store.run(owner,id)))
        throw new HttpError(403,'工程或实例权限已变化。');
      signal.throwIfAborted();
      // modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      store.finish(id,'done',lines.join('\n'),evidence,undefined,undefined,source);
      // end
      return;
    }
    // end
    if (intent !== 'ask' || !settings) {
      if (intent === 'ask' && !settings) {
        store.finish(
          id,
          'unavailable',
          '当前未配置云端模型。可点击“核对已保存配置”读取当前对象，或整理为待确认方案。',
          null,
        );
        return;
      }
      // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
      const track = trackActivity(event => { if (!signal.aborted) store.event(id, event); });
      evidence = await track('读取已保存配置', () => center.evidence(token, context));
      // end
      signal.throwIfAborted();
      let relation = '';
      if (evidence?.references.length && ['page', 'period'].includes(context.kind)) {
        const other = context.kind === 'page' ? 'period' : 'page';
        const canRead = accessChecker(token);
        const previous = store
          .histories(chat)
          .reverse()
          .find(
            (row) => row.status === 'done' && row.evidence && JSON.parse(String(row.context)).kind === other,
          );
        if (previous && (await canRead(previous))) {
          const prior = JSON.parse(String(previous.evidence)) as Evidence;
          relation = compareInputs(evidence, prior);
          if (relation) {
            store.db
              .prepare('UPDATE runs SET dependencies=? WHERE id=?')
              .run(
                JSON.stringify([
                  JSON.parse(String(previous.context)),
                  ...JSON.parse(String(previous.dependencies)),
                ]),
                id,
              );
          }
        }
      }
      const suggested =
        evidence && intent === 'propose' ? [summary(evidence), relation].filter(Boolean).join('\n') : '';
      const answer = evidence
        ? intent === 'propose'
          ? suggested
            ? '已根据本次读回整理一项待确认差异。'
            : '材料不足，无法生成可确认的条目。'
          : [describe(evidence), relation].filter(Boolean).join('\n')
        : '请先打开客户端页面或周期脚本，再核对已保存配置。';
      if ((await center.identity(token)) !== owner || !(await accessChecker(token)(store.run(owner, id))))
        throw new HttpError(403, '工程权限已变更');
      signal.throwIfAborted();
      store.finish(id, 'done', answer, evidence, suggested || undefined);
      return;
    }
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    const chatRecord = store.chat(owner, chat);
    const baseWorkspace=workspaceVersions(store,owner,String(chatRecord.plan));
// end
    const canRead = accessChecker(token);
    // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
    // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
    const earlierTurns = store.histories(chat).filter(row => row.id !== id);
    const precedingTurn = earlierTurns.at(-1);
    const finished = earlierTurns.filter(row => row.status === 'done');
    // end
    const recent = finished.slice(-6);
    // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
    const selectionEvidence = (value: Evidence | null) =>
      Boolean(value && !value.variableInventory && value.scope !== 'calculation-dictionary');
    // end
    const matchesSelection = (row: (typeof recent)[number]) =>
      // modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
      row.evidence &&
      sameSelection(JSON.parse(String(row.context)), context) &&
      // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
      selectionEvidence(JSON.parse(String(row.evidence)));
      // end
    // end
    const earlierSelection =
      !recent.some(matchesSelection) && finished.slice(0, -6).findLast(matchesSelection);
    const previous = earlierSelection ? [earlierSelection, ...recent] : recent;
    // end
    // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成

    // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
    const previousCalculationReplies: string[] = [];
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
    let priorRequestSample:{value:unknown;response:unknown}|undefined;
    let priorRequestBody: string | undefined;
// end
// end
    // end
    // end
    const priorMessages: { role: string; content: string }[] = [];
// modified by jinlong.feng at 2026-11-24 KF工程变量实名交付
    const priorSolution=priorScope(store,owner,chat);
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
    const namesTarget = ['calculation','period','request'].includes(context.kind)
      ? context.projectId : priorSolution?.checkpoint?.target;
// end
    // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
    let dictionaryRows:Record<string,any>[]=[];
    const names = namesTarget ? await dictionaryNames(center,token,namesTarget,rows=>{dictionaryRows=rows;}) : new Map<string,string>();
// end

    const modelText = projectText(names);
    const literalNames = new Map([...names].map(([name,ref]) => [ref,name]));
    const restoreGoalText = (value: string) => value.replace(/@(?:variable|source|point|function):[a-z0-9]+/g, ref => literalNames.get(ref) ?? ref);
    // end
    // end

    // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
    let knownSelection = false;
    // end
    // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
    const historicalFacts: ToolText = {};
    // end
    let predecessor: Evidence | undefined;
    const dependencies = new Map<string, Context>();
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
    const savedMemory: MemoryItem[] = [];
    let lastClarification: string | undefined;
    let precedingUserMessage: string | undefined;
    if (precedingTurn && await canRead(precedingTurn)) {
      precedingUserMessage = String(precedingTurn.question).slice(0,2000);
      for (const dep of [JSON.parse(String(precedingTurn.context)), ...JSON.parse(String(precedingTurn.dependencies))]) {
        dependencies.set(dep.runtimeApp ? 'app:' + dep.runtimeApp : dep.kind + ':' + dep.projectId, dep);
      }
    }
    for (const row of memoryRows(store.db, chat)) {
      if (!await canRead(row)) continue;
      savedMemory.push(row);
      for (const dep of [JSON.parse(row.context), ...JSON.parse(row.dependencies)]) {
        dependencies.set(dep.runtimeApp ? 'app:' + dep.runtimeApp : dep.kind + ':' + dep.projectId, dep);
      }
    }
// end
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
    const technicalHistory: {question:string;answer:string}[]=[];
// end
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
    const collectionCatalog = new Map<string,CollectionFact>();
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    const dialogueGroups = new Map<string,DialogueGroup>();
    const dialogueHistory:DialogueTurn[] = [];
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const workspaceHistory=new Set<DialogueTurn>();
// end

    function dialogueEvidence(source:AnswerSource|null,evidence:Evidence|null,words:string,fresh:boolean,key:string) {
      if (!source) return;
      const question=modelText(words);
      const fact=source.collectionFact;
      if (fact && fact.projectId===context.projectId) {
        const fields:DialogueGroup['fields']={'对象名称':fact.point};
        for (const [field,value] of Object.entries(fact.fields)) if (value!==undefined && Object.hasOwn(fieldLabels,field))
          fields[fieldLabels[field as keyof typeof fieldLabels]]=value;
        dialogueGroups.set(fact.ref,{key:fact.ref,question,fields,at:fact.at,fresh,
          kind:fact.runtimeApp?'observation':'saved',tool:fact.runtimeApp?'read_point_value':'inspect_collection_setup'});
      }
      if(source.queryState && !fact){
        dialogueGroups.set(key,{key,question,fresh,kind:'receipt',tool:source.queryState.tool,
          fields:{'查询状态':source.queryState.status},status:source.queryState.status,at:source.queryState.at});
      }
      // Existing tool projections already limit what can leave the host. Copy named numeric results
      // from their public summaries, keeping actual values behind local references.
      if(evidence && !fact){
        const fields:DialogueGroup['fields']={};
        const visit=(value:unknown,path:string[],depth:number)=>{
          if(typeof value==='number' && Number.isFinite(value))fields[path.join('.')]=value;
          else if(depth<4 && value && typeof value==='object' && !Array.isArray(value))
            for(const [name,nested] of Object.entries(value))visit(nested,[...path,name],depth+1);
        };
        for(const [name,section] of Object.entries(projection(evidence)))if(section && typeof section==='object' && !Array.isArray(section))visit(section,[name],0);
        if(Object.keys(fields).length)dialogueGroups.set(evidence.id,{key:evidence.id,question,fields,
          at:evidence.at,fresh,kind:'saved',tool:source.tools?.[0]??'project_evidence'});
      }
      if(source.dialogueNote && Object.keys(source.dialogueNote.derived).length)
        dialogueGroups.set(key+':derived',{key:key+':derived',question,kind:'derived',tool:'dialogue_calculation',fields:source.dialogueNote.derived});
    }
// end

// end
    const turnHistory: PriorTurn[] = [];
// end
    let inaccessible = false;
// end
    for (const row of previous) {
      if (!(await canRead(row))) {
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
        technicalHistory.length=0;
// end
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
        collectionCatalog.clear();
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
        dialogueGroups.clear();
        dialogueHistory.length=0;
// end

// end
        turnHistory.length = 0;
// end
        inaccessible = true;
// end
        continue;
      }
      // modified by jinlong.feng at 2026-11-21 KF采样与报警事件联查
      for (const ctx of [JSON.parse(String(row.context)), ...JSON.parse(String(row.dependencies))])
        dependencies.set(ctx.runtimeApp ? 'app:' + ctx.runtimeApp : ctx.kind + ':' + ctx.projectId, ctx);
      // end
      // Keep local descriptions and raw fields out of external messages.
      const evidence = row.evidence ? JSON.parse(String(row.evidence)) : null;
      // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
      // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
      const priorContext = JSON.parse(String(row.context));
      // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成

      // end
      if (evidence && priorContext.projectId === context.projectId) {
        const stamp = '上次读回的已保存配置（' + evidence.at + '）\n';
        // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
        // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
        // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
        // modified by jinlong.feng at 2026-11-22 KF报警规则回读
        if (evidence.alarmRule) {
          if (context.kind === 'alarm' && sameSelection(priorContext, context)) {
            historicalFacts['history:inspect_alarm_rule'] =
              stamp + evidence.facts.map((fact: { value: string }) => fact.value).join('\n');
          }
        } else if (evidence.controlBinding && sameSelection(priorContext, context)) {
          // end
          historicalFacts['history:inspect_control_binding'] =
            stamp + evidence.facts.map((fact: { value: string }) => fact.value).join('\n');
        } else if (
          evidence.collectionSetup &&
          context.kind === 'collection' &&
          priorContext.kind === 'collection'
        ) {
          // end
          historicalFacts['history:inspect_collection_setup'] =
            stamp + evidence.facts.map((fact: { value: string }) => fact.value).join('\n');
        } else if (evidence.pointLookup && sameSelection(priorContext, context)) {
          // end
          const slot =
            evidence.pointLookup.tool === 'find_objects' ? 'history:find_objects' : 'history:trace_refs';
          historicalFacts[slot] =
            stamp + evidence.facts.map((fact: { value: string }) => fact.value).join('\n');
        } else if (evidence.variableInventory && ['client', 'page', 'scene', 'report'].includes(context.kind))
          // end
          historicalFacts['history:read_client_variables'] = stamp + variableInventoryAnswer(evidence);
        // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
        else if (evidence.scope === 'calculation-dictionary' && ['calculation','request','period'].includes(context.kind))
          historicalFacts['history:inspect_calc_config'] = stamp + String(row.answer);
        else if (selectionEvidence(evidence) && sameSelection(priorContext, context))
        // end
          historicalFacts['history:read_object'] =
            stamp + evidenceGuide(evidence, undefined, JSON.stringify({ sections: ['facts'] }));
      }
      // end
      if (row === earlierSelection) {
        knownSelection = true;
        priorMessages.push({
          role: 'system',
          content: '此选区较早的历史核对记录：' + JSON.stringify(projection(evidence)),
        });
        continue;
      }
      // end
      if (
        // modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
        evidence &&
        // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
        // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
        selectionEvidence(evidence) &&
        // end
        !evidence.pointLookup &&
        // end
        // end
        ((context.kind === 'page' && JSON.parse(String(row.context)).kind === 'period') ||
          (context.kind === 'period' && JSON.parse(String(row.context)).kind === 'page'))
      )
        predecessor = evidence;
      // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
      // modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
      // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
      const matches = selectionEvidence(evidence) && sameSelection(JSON.parse(String(row.context)), context);
      // end
      // end
      const given = row.guidance ? parseGuidance(JSON.parse(String(row.guidance))) : null;
      // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
      const priorSource: AnswerSource | null = row.answer_source
        ? JSON.parse(String(row.answer_source))
        : null;
      // end
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
      if(recent.includes(row) && priorContext.projectId===context.projectId && priorContext.kind===context.kind) {
        const previousReply=priorSource?.dialogueNote?.summary ?? (priorSource?.kind==='model-text' &&
          priorSource.basis?.every(b=>['user','history','task_memory'].includes(b)) ?
          deliveryProfile({answer:String(row.answer??''),source:priorSource},String(row.question)).wording.join(' ').slice(0,600) : undefined);
        dialogueHistory.push({question:modelText(String(row.question)),...(previousReply && {previousReply:modelText(previousReply)})});
        const sources=priorSource?.parts??[priorSource];
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        if(sources.some(s=>s?.workspaceAction))workspaceHistory.add(dialogueHistory[dialogueHistory.length-1]);
// end
        sources.forEach((source,index)=>{
          if(source && (source.projectId??priorContext.projectId)===context.projectId)
            dialogueEvidence(source,(!source.evidenceId || source.evidenceId===evidence?.id) && sources.length===1 ? evidence :
              source.evidenceId===evidence?.id ? evidence : null,source.question??String(row.question),false,row.id+':'+index);
        });
        if(priorSource?.parts && priorSource.dialogueNote)dialogueEvidence(priorSource,null,String(row.question),false,String(row.id));
      }
// end
      if (recent.includes(row)) for (const source of priorSource?.parts ?? [priorSource]) {
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
        if (source && source.kind!=='system' && (!source.workspaceAction || ['node-example','client-contract','host-clarify'].includes(source.workspaceAction)) && !['plan-design','plan-guide'].includes(source.delivery??''))
          // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
          technicalHistory.push({question:source.question??String(row.question),answer:(priorSource?.parts?.length || source.engineeringRead ? source.continuity??'' : String(row.answer??'')).slice(0,5000)});
          // end
        // end
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
        const fact = source?.collectionFact;
        if (fact && context.kind === 'collection' && fact.projectId === context.projectId) {
          collectionCatalog.set(fact.ref, fact);
        }
// end
        turnHistory.push({planningContext:source?.planningContext,workspaceAction:source?.workspaceAction,object:source?.object,delivery:source?.delivery,question:source?.question??String(row.question),entry:source?.answerEntry??priorContext.kind,projectId:source?.projectId??priorContext.projectId,
          // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
          ...(priorSource?.parts?.length && {parentQuestion:String(row.question)}),
          // end
          // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
          guide:source?.guide,
          // end
// end
// end
          // modified by jinlong.feng at 2026-11-26 方案分支续问复核
          basis:source?.basis??[],continuity:source?.continuity,receipt:source?.receipt,planningHistory:source?.planningHistory});
          // end
      }
// end

// end
      if (row === precedingTurn && priorSource?.pendingClarification) lastClarification = priorSource.continuity;
// end
      // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
      if (priorContext.projectId === context.projectId && priorSource?.basis?.includes('check_script_drafts')) {
        priorRequestBody = deliveredRequestBody(String(row.answer));
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        priorRequestSample=priorRequestBody?priorSource?.variableSamples?.[0]:undefined;
// end
        if (priorRequestBody) previousCalculationReplies.push('本工程已在本段对话交付请求式计算脚本草稿。');
      }
      if (priorSource?.continuity && priorContext.projectId === context.projectId)
// end
        previousCalculationReplies.push(priorSource.continuity);
      // end
// end
      if (evidence && matches) knownSelection = true;
      priorMessages.push(
        { role: 'user', content: String(row.question).slice(0, 2000) },
        {
          role: 'assistant',
          content: JSON.stringify({
            ...(evidence ? { historicalEvidence: projection(evidence), sameSelection: matches } : {}),
            ...(given ? { previousGuidance: given } : {}),
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            ...(priorSource?.basis ? { previousBasis: priorSource.basis } : {}),
            ...(priorSource?.continuity ? { previousReply: priorSource.continuity } : {}),
            // end
          }),
        },
      );
      // end
    }
    // New chats can recover confirmed plan membership through anonymous evidence references.
    for (const item of store
      .items(String(chatRecord.plan))
      .filter((p) => p.status === 'confirmed')
      .slice(-8)) {
      if (!(await canRead(item))) continue;
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
      if (!item.has_chat) continue;
      const prior = store.db.prepare(`SELECT r.evidence,r.dependencies,r.context FROM runs r
        JOIN visible_chats c ON c.id=r.chat WHERE r.id=? AND c.plan=?`).get(item.run, chatRecord.plan);
      if (!prior?.evidence) continue;
// end
      // modified by jinlong.feng at 2026-11-21 KF采样与报警事件联查
      for (const ctx of [JSON.parse(String(prior.context)), ...JSON.parse(String(prior.dependencies))])
        dependencies.set(ctx.runtimeApp ? 'app:' + ctx.runtimeApp : ctx.kind + ':' + ctx.projectId, ctx);
      // end
      priorMessages.push({
        role: 'system',
        content: '本人已确认的方案依据 ' + JSON.stringify(projection(JSON.parse(String(prior.evidence)))),
      });
    }
    store.db
      .prepare('UPDATE runs SET dependencies=? WHERE id=?')
      .run(JSON.stringify([...dependencies.values()]), id);
    // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
    // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
    if (!await accessChecker(token)(store.run(owner,id))) throw new HttpError(403,'关联工程权限已变更');
    // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
    // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
    const planId = String(chatRecord.plan);
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
    const description=planDescription(store,owner,planId);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    const localFocus=store.db.prepare('SELECT task FROM chat_task_focus WHERE chat=? AND plan=?').get(chat,planId);
    const currentTask=localFocus ? await focusedPlanTask(store,center,owner,token,planId,chat) : undefined;
    const seen=Number(store.db.prepare('SELECT version FROM plan_draft_views WHERE chat=?').get(chat)?.version??0);
    const lastSource=precedingTurn && await canRead(precedingTurn) && JSON.parse(String(precedingTurn.answer_source || '{}'));
    const shownDraft=!!(lastSource?.parts??[lastSource]).some((item:any)=>item?.kind!=='system' && item?.tools?.some((tool:string)=>['read_plan_draft','save_plan_draft'].includes(tool)));
    // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
    const workspaceHints={entry:context.guideModule ?? context.kind,seen,shownDraft,hasDraft:seen>0,hasBackground:baseWorkspace.notes>0 || !!description.text};
    // end
// end
// end
    const visibleGoal=currentTask?.goal;
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    const readRoutes=evidenceRoutes(context.kind).filter(route=>supportedTool(route.tool,context.kind));
    const toolCatalog=[...new Set(readRoutes.map(route=>route.tool))].map(name=>({name,purpose:queryTools[name]}));
    let requestedRead:TurnDecision|undefined;
    // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
    const available = availableDatasets(context);
    let previousWork: Workset | undefined;
    // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
    for (const row of earlierTurns.slice(-6).reverse()) {
      if (!sameWorkScope(JSON.parse(String(row.context)),context) || !await canRead(row)) break;
      const previousSource = JSON.parse(String(row.answer_source || '{}')) as AnswerSource | null;
      const savedWork = previousSource?.workset ?? (row.engineering_read && JSON.parse(String(row.engineering_read)));
      if (!savedWork) continue;
      previousWork = savedWork;
      // end
      for (const dep of JSON.parse(String(row.dependencies || '[]')))
        dependencies.set(dep.runtimeApp ? 'app:' + dep.runtimeApp : dep.kind + ':' + dep.projectId,dep);
      break;
    }
    const engineeringCatalog = {entry: context.kind, hasSelection: Boolean(context.control || context.kind === 'alarm' && context.object),
      datasets: Object.fromEntries(available.map(key => [key,columnCatalog(key)])),
      // modified by jinlong.feng at 2026-11-30 工程清单范围续用
      previous: previousWork ? {dataset:previousWork.dataset, origin:previousWork.origin, count:previousWork.kept.length,
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        inventoryCount:previousWork.rows.length,pending:previousWork.pending,
        // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
        previousCalculation:previousWork.calculation?.plan,
        // end
        matches:matchingWords(previousWork,modelText(question))} : null,
        // end
      // end
      runtime:'该工程的可见发布资源、版本、目标节点、实例部署、进程与运行画面',verify: supportedTool('read_runtime',context.kind)};
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    let workRequest:Record<string,any>|undefined;
// end

    async function continueDialogue(){
    // end
      requestedRead=undefined;
      return composeDialogue(modelText(question),dialogueHistory,[...dialogueGroups.values()],
        // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
        (instruction,input)=>planningJson(settings!,signal,instruction,input),{onlyLookup:!dialogueHistory.length && !dialogueGroups.size,
          tools:toolCatalog,select(tool,key,literal){
        // end
          const matches=readRoutes.filter(route=>route.tool===tool);
          if(matches.length!==1)return;
          const point=literal ? restoreGoalText(literal) : key ? collectionCatalog.get(key)?.point : undefined;
          requestedRead={kind:matches[0].delivery,turns:[],point};
        }}).catch(error=>{
          signal.throwIfAborted();
          if(error instanceof HttpError && [401,403].includes(error.status))throw error;
          return undefined;
        });
    }
    async function finishDialogue(result:NonNullable<Awaited<ReturnType<typeof continueDialogue>>>,source:AnswerSource,evidence:Evidence|null){
      signal.throwIfAborted();
      if ((await center.identity(token))!==owner || !await accessChecker(token)(store.run(owner,id)))throw new HttpError(403,'本轮使用的资料权限已变化。');
      source.dialogueNote=result.note;
      source.question=question;
      source.projectId=context.projectId;
      source.answerEntry=context.kind;
      source.basis=[...new Set([...(source.basis??[]),...result.basis,'user'])];
      source.finalChecks=result.goals.map(quote=>({quote,format:'answer',status:'delivered'}));
      store.finish(id,'done',restoreGoalText(result.answer),evidence,undefined,undefined,source);
    }
    // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
    if (!context.dirty && (toolCatalog.length || dialogueHistory.length || engineeringCatalog.verify)) {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
      const engineeringHistory=dialogueHistory.filter(turn=>!workspaceHistory.has(turn));
// end
      if (engineeringCatalog.verify) {
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        const route = await planningJson(settings,signal,routeInstruction+requirementInstruction+(previousWork?.pending ? pendingReadInstruction : ''),{question:modelText(question),
          // end
          history:engineeringHistory.slice(-4),engineering:engineeringCatalog}).catch(()=>null);
        signal.throwIfAborted();
        // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
        if (route?.mode === 'read') {
          // The runtime verifier cannot run a grouped object-list calculation.
          const listCalculation=route.action==='list' && (route.aggregate===true || route.compute===true && previousWork?.calculation);
          if (listCalculation && !available.includes(route.dataset)) {
            const onlyDataset=previousWork?.dataset ?? (available.length===1 ? available[0] : undefined);
            if (onlyDataset) route.dataset=onlyDataset;
          }
          if (listCalculation && route.from==='previous' && !previousWork && available.includes(route.dataset))
            route.from=engineeringCatalog.hasSelection && ['controls','alarms'].includes(route.dataset) ? 'selected' : 'saved';
          workRequest=route;
        }
        // end
      }
      const result=workRequest ? undefined : await continueDialogue();
      if (workRequest) {
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        if(workRequest.dataset==='alarms' && workRequest.from==='previous' && ['locate','list'].includes(workRequest.action)){
          const reuse=await planningJson(settings,signal,'用户是否要求直接使用上轮表格（例如只改筛选、排版或对比），而非查询工程保存状态？返回 {"usePreviousRows":true或false}。指代同一对象仍须读回当前保存配置。',{question:modelText(question)}).catch(()=>null);
          if(reuse?.usePreviousRows!==true){
            const names=previousWork?.rows.filter(row=>row.name && question.includes(row.name))??[];
            if(names.length || !previousWork)workRequest.from='saved';
            else workRequest.refreshReferences=true;
          }
        }
        const freshAlarm=workRequest.dataset==='alarms' && ['saved','selected'].includes(workRequest.from) && ['list','locate'].includes(workRequest.action);
        const queryHistory=freshAlarm ? [] : engineeringHistory;
        const retainedWork=freshAlarm ? undefined : previousWork;
        if(freshAlarm)dependencies.clear();
        const earlierQuestions=[...new Set([...(retainedWork?.pending?.questions??[]),...queryHistory.map(t=>t.question)])];
// end

        const words = [question,...earlierQuestions.map(restoreGoalText)].join('\n');
        const readTools = new Set<string>();
        const progress:ReadProgress = {question:modelText(question), async save(snapshot,tools) {
          signal.throwIfAborted();
          const deps = [...dependencies.values()];
          if ((await center.identity(token)) !== owner || !await accessChecker(token)({context:JSON.stringify(context),dependencies:JSON.stringify(deps)}))
            throw new HttpError(403,'本轮查询所需的权限已变化。');
          signal.throwIfAborted();
          store.saveEngineeringRead(id,snapshot,deps);
          for (const tool of tools) readTools.add(tool);
        }};
        // end
        // modified by jinlong.feng at 2026-11-30 工程清单范围续用
        let correction = '', previousAttempt = '';
        // end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        let partialAnswer='',partialChecks:NonNullable<AnswerSource['finalChecks']>=[];
        const currentQuestion=modelText(question);
        // A fresh saved read uses the current project and refs the query actually inspects.
        // Previously accumulated refs remain required whenever the planner used history to interpret a follow-up.
        if(!dialogueHistory.length && !previousWork && workRequest.from==='saved' && workRequest.action==='list')dependencies.clear();
        if(workRequest.action==='list' || workRequest.dataset==='runtime' && available.length){
          const parsed=await planningJson(settings,signal,requirementInstruction+
            '独立检查本轮是否要求对工程对象清单进行筛选或计算，包括同时核对 App 的情况。仅查实例时 listDataset=null、checks=[]。'+
            '返回 {listDataset:"目录键或null",checks:[...],aggregate:true或false,targetApp?:{app,node?},alsoRuntime?:boolean}。只拆交付，不选行。单查 App 也逐字提取点名的对象及节点。字段名使用目录键。', 
            {question:currentQuestion,history:queryHistory.slice(-4),engineering:freshAlarm?{...engineeringCatalog,previous:null}:engineeringCatalog}).catch(()=>undefined);
          const listDataset=available.includes(parsed?.listDataset)?parsed.listDataset:available.length===1?available[0]:undefined;
          if(workRequest.dataset==='runtime' && parsed?.checks?.length && !listDataset){
            workRequest.unresolvedList=requirements(parsed.checks,currentQuestion);
          }
          if(workRequest.dataset==='runtime' && parsed?.checks?.length && listDataset){
            workRequest.dataset=listDataset;
            workRequest.action='list';
            workRequest.from=parsed.from==='previous'?'previous':'saved';
            workRequest.alsoRuntime=true;
          }
          workRequest.targetApp??=parsed?.targetApp;
          if(workRequest.action==='list'){
            const semanticConditions:unknown[]=[];
            if(parsed?.aggregate || workRequest.aggregate){
              const constraints=await planningJson(settings,signal,'仅识别用户要求的筛选条件和分组，不做运算。返回 {"filters":[{"quote":"条件原文","bound":"min|max|gt|lt","value":数值,"group":"只限某组时的组名"}],"groupQuote":"要求逐组选择的原话或空串"}。下限 min、上限 max 与挑最短或最长是独立动作。没有数值的筛选仅填 quote。逐字摘录，不用其他回答项。',{question:currentQuestion}).catch(()=>null);
              if(Array.isArray(constraints?.filters))for(const condition of constraints.filters)semanticConditions.push({...condition,kind:'filter'});
              if(constraints?.groupQuote)semanticConditions.push({kind:'group',quote:constraints.groupQuote});
            }
            const combined=[...requirements(workRequest.checks,currentQuestion),...requirements(parsed?.checks,currentQuestion),...requirements(semanticConditions,currentQuestion)];
            const unique=new Map(combined.filter(c=>c.kind!=='other').map(c=>[JSON.stringify(c),c]));
            workRequest.checks=unique.size?[...unique.values()]:(combined.length?combined:[{kind:workRequest.compute || workRequest.aggregate?'other':'rows',quote:currentQuestion}]);
            if(parsed?.aggregate || combined.some(c=>!['rows','filter','other'].includes(c.kind)))workRequest.aggregate=true;
            workRequest.alsoRuntime||=parsed?.alsoRuntime===true;
          }
        }
// end
        for (let attempt = 0; attempt < 2 && workRequest; attempt++) {
          try {
            const localRequest = JSON.parse(JSON.stringify(workRequest), (key, value) =>
              key === 'value' && typeof value === 'string' ? restoreGoalText(value) : value);
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
            localRequest.currentQuestion=question;
// end
            const work = await engineeringQuery(center, token, context, localRequest, retainedWork, words,
              dep => dependencies.set(dep.runtimeApp ? 'app:' + dep.runtimeApp : dep.kind + ':' + dep.projectId, dep),
              async target => browserTab ? await askRuntimeBrowser(owner,id,browserTab,target,signal) : null,
              async metadata => {
                // modified by jinlong.feng at 2026-11-30 工程清单范围续用
                const rowDelivery = (metadata as {rowDelivery?:boolean}).rowDelivery && correction !== '请使用本机计算格式处理本轮条件';
                // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
                const compute = (metadata as {compute?:boolean}).compute || correction === '请使用本机计算格式处理本轮条件';
                // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
                const instruction = (metadata as {aggregate?:boolean}).aggregate ? calculationInstruction :
                  rowDelivery ? rowInstruction : compute ? tablePlanInstruction : workInstruction;
                // end
                const plan = await planningJson(settings,signal,instruction+(previousWork?.pending ? pendingReadInstruction : ''),
                  {question:modelText(question),history:queryHistory.slice(-4),
                    metadata:JSON.parse(modelText(JSON.stringify(metadata))),correction,
                    ...(correction && {previousAttempt})}).catch(error=>{
                    if (error instanceof HttpError && error.status === 502) throw Error('模型暂时未完成清单整理');
                    throw error;
                  });
                // end
                previousAttempt = JSON.stringify(plan ?? null).slice(0,1500);
                // end
                return JSON.parse(JSON.stringify(plan), (key,value)=>key==='value' && typeof value==='string' ? restoreGoalText(value) : value);
              // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
              },[modelText(question),...earlierQuestions].join('\n'),progress);
              // end
            // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
            const checks=requirements(localRequest.checks,currentQuestion);
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
            if(work.state?.dataset==='alarms' && work.state.kept.length && (localRequest.action==='list' || localRequest.action==='locate' && work.state.kept.length===1)){
              const points=work.state.kept.map(index=>work.state!.rows[index].name);
              const ws=selectBackground(await visibleWorkspace(store,owner,planId,chat,accessChecker(token)),{question,alarm:true,points});
              if(ws.notes.length){
                for(const dep of ws.dependencies)dependencies.set(JSON.stringify(dep),dep);
                const prefix=await ruleRequirements(ws,question,points,settings,signal,modelText);
                const hasRead=work.tools.includes('inspect_alarm_rule') || readTools.has('inspect_alarm_rule');
                work.answer=(hasRead?prefix:prefix.replace('KF 本轮回读','KF 上次回读'))+work.answer;
                work.tools.push('read_plan_background');work.basis.push('read_plan_background');
              }
            }
// end
            partialAnswer=work.answer;
            partialChecks=itemResults(checks,work.outline);
            for(const tool of work.tools)readTools.add(tool);
            const additionalRuntime=localRequest.action==='list' && !!(localRequest.targetApp || localRequest.alsoRuntime);
            if(additionalRuntime){
              const instance=await engineeringQuery(center,token,context,{dataset:'runtime',action:'verify',targetApp:localRequest.targetApp},undefined,
                question,dep=>dependencies.set(JSON.stringify(dep),dep),async()=>null);
              work.answer+='\n\n'+instance.answer;partialAnswer=work.answer;
              work.tools.push(...instance.tools);work.basis.push(...instance.basis);
              for(const tool of instance.tools)readTools.add(tool);
              partialChecks.push({quote:localRequest.targetApp?.app||'工程实例',format:'runtime',status:instance.verified?'delivered':'missing'});
            }
// end
            const reviewOutline=additionalRuntime ? {...work.outline,runtime:partialChecks.filter(c=>c.format==='runtime')} : work.outline;
            let finalChecks:AnswerSource['finalChecks']=(work.outline || checks.length && additionalRuntime) ? await reviewEngineeringAnswer(modelText(question),
              requirements(localRequest.checks,modelText(question)),JSON.parse(modelText(JSON.stringify(reviewOutline??{}))),
              queryHistory.slice(-4),(instruction,input)=>planningJson(settings,signal,instruction,input)) : undefined;
            // end
            store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
            if ((await center.identity(token)) !== owner || !await accessChecker(token)(store.run(owner,id)))
              throw new HttpError(403,'工程或实例权限已变化。');
            signal.throwIfAborted();
            const solePoint = work.state?.dataset === 'points' && work.state.kept.length === 1 ?
              work.state.rows[work.state.kept[0]] : undefined;
            const linkedPoint: CollectionFact | undefined = solePoint && work.state ? {
              ref: 'p_' + randomUUID().replaceAll('-','').slice(0,12), projectId: context.projectId,
              point: solePoint.name, at: work.state.at, fields: {device: solePoint.device,
                registerAddress: solePoint.address, unit: solePoint.unit}
            } : undefined;
            // modified by jinlong.feng at 2026-12-01 对象核对与交付验收
            if(localRequest.unresolvedList?.length){
              work.answer+='\n\n清单部分待核对。当前入口未能唯一确定所问清单，请指出工程及清单类型。';
              finalChecks=[...(finalChecks??[]),...itemResults(localRequest.unresolvedList,{})];
            }
            if(additionalRuntime)finalChecks?.push(...partialChecks.filter(c=>c.format==='runtime'));
            const incomplete=finalChecks?.some(c=>c.status==='missing');
            store.finish(id,incomplete?'partial':'done',work.answer,null,undefined,undefined,{kind:'model-facts',model:settings.model,
              // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
              tools:[...new Set([...readTools,...work.tools])],basis:work.basis,projectId:context.projectId,answerEntry:context.kind,question,
              // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
              workset:work.state,engineeringRead:true,collectionFact:linkedPoint,finalChecks});
              // end
              // end
            return;
          } catch (error) {
            signal.throwIfAborted();
            if (error instanceof HttpError) throw error;
            // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
            correction = error instanceof Error ? error.message.slice(0,320) : '请核对筛选和表格字段';
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
            if(correction.startsWith('交付未齐：') && !partialChecks.some(c=>c.status==='missing')){
              partialChecks.push({quote:correction.slice(5),format:'other',status:'missing'});
            }
            if (attempt) break;
// end

            // end
            // Once an authorized query is selected, repair its field plan using the validation
            // feedback. Reclassifying the entire request here could discard the actual read.
          }
        }
        if ((await center.identity(token)) !== owner || !await accessChecker(token)(store.run(owner,id)))
          throw new HttpError(403,'工程或实例权限已变化。');
        signal.throwIfAborted();
        // modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
        const retained = progress.current;
        const answer = retained ? (retained.pending?.stage === 'filtered' ?
          '已保留符合条件的 '+retained.kept.length+' 项，本轮表格还没排好。' :
          '已保留查到的 '+retained.rows.length+' 项工程记录，本轮筛选和表格还没完成。')+
          '可以直接改条件或接着问，不用重述前面的要求。' : '这轮没有取得可续用的工程结果。';
        // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
        const outstanding=correction.startsWith('交付未齐：') ? '\n待核对的部分：'+restoreGoalText(correction.slice(5)) : '';
        // end
        // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
        const delivery=outstanding && retained ? '已保留工程清单。'+outstanding : answer;
        store.finish(id,'partial',partialAnswer ? partialAnswer+'\n\n部分完成。'+(outstanding || '交付尚未全部核实。') : delivery,null,undefined,undefined,{kind:'system',model:settings.model,finalChecks:partialChecks,
        // end
          tools:[...readTools],basis:retained ? [datasets[retained.dataset].tool] : [],engineeringRead:true});
        // end
        return;
      }
    // end
      if(result && dialogueHistory.length){
        const targets=new Set(result.groups.map(key=>collectionCatalog.get(key)?.point).filter(Boolean));
        await finishDialogue(result,{kind:'model-facts',model:settings.model,tools:[],
          object:targets.size===1 ? [...targets][0] : undefined},null);
        return;
      }
    }
// end
// end
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    const initialRead=requestedRead;
    const classifiedOutputs=initialRead ? [] : await requestedOutputs(settings,signal,modelText(question),
// end

// end
// end
      // modified by jinlong.feng at 2026-11-26 方案分支续问复核
      turnHistory.map(turn=>({question:modelText(turn.question),parentQuestion:turn.parentQuestion && modelText(turn.parentQuestion),guide:turn.guide,
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
        ...(turn.delivery === 'plan-design' && {delivery:turn.delivery,previousReply:turn.continuity && modelText(planningExcerpt(turn.continuity,700))})})),workspaceHints).catch(error=>{
// end
      // end
        signal.throwIfAborted();
        store.event(id,{type:'status',message:'交付清单未单独核实，正在按原话核对本轮任务。'});
        return [];
      });
    // end
// end

// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    // modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const sharedOutputs=classifiedOutputs.filter(output=>output.workspace)
      .sort((a,b)=>Number(['draft','revise'].includes(a.workspace!.action))-Number(['draft','revise'].includes(b.workspace!.action)));
// end

    const outputs=classifiedOutputs.filter(output=>!output.workspace);
    const ordinaryQuestion=sharedOutputs.length ? outputs.map(output=>restoreGoalText(output.quote)).join('，') : question;
    let workspace:Workspace|undefined;
    const loadWorkspace=async()=>{
      workspace??=await visibleWorkspace(store,owner,planId,chat,accessChecker(token));
      return workspace;
    };
    // modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const implementationBackground=outputs.some(o=>o.implementation) ? selectBackground(await loadWorkspace(),{question:ordinaryQuestion}) : undefined;
// end

    if (implementationBackground) {
      for (const dep of implementationBackground.dependencies) dependencies.set(JSON.stringify(dep),dep);
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
    }
    const onlyShared=sharedOutputs.length>0 && !outputs.length;
    const standalone=outputs.length===1 && outputs[0].scriptDelivery;
    const neutral={delivery:{kind:'concept',turns:[]},changes:[],relevant:[]} as Awaited<ReturnType<typeof extractMemory>>;
    const {delivery, planTask, memoryDeferred, changes:memoryChanges, relevant, replyScope:classifiedScope, businessQuestion, requestName, draftTargets, localMemoryDraft, localDraftHosts} =
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
      initialRead ? {...neutral,delivery:initialRead} : onlyShared || standalone ? neutral : await extractMemory(
// end

// end
// end
// end
// end
// end
// end
    // end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      settings, signal, ordinaryQuestion, savedMemory, lastClarification, precedingUserMessage, modelText,
// end
      ['calculation', 'period', 'request'].includes(context.kind),
      // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
      previousCalculationReplies,
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      outputs.some(output=>output.implementation) && visibleGoal && [!turnHistory.length && '新会话，仅在明确续做或问下一步时引用此任务；当前提问优先',
// end
        visibleGoal.title, visibleGoal.lastStage && '上次指引 '+visibleGoal.lastStage].filter(Boolean).join('。'),
// end
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
      // modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
      restoreGoalText,{entry:context.guideModule ?? context.kind,history:turnHistory,outputs,description:implementationBackground && formatBackground(implementationBackground),
      // end
// end
      // end
        selection: {menu:context.calcMenu, hasEditor:!!context.editor, hasObject:!!(context.object || context.cell || context.control || context.sceneView?.item)}},
// end
// end

// end
// end
      // end
    );
    // end
    signal.throwIfAborted();
    if ((await center.identity(token)) !== owner || !await accessChecker(token)(store.run(owner,id))) throw new HttpError(403,'记忆来源工程权限已变更');
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
    if (memoryDeferred || !store.remember(id, memoryChanges))
      store.event(id, {type:'status', message:'本轮参数已用于回答，尚未记入对话。'});
// end
// end
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
    if (!delivery) throw new HttpError(502,'本轮意图未通过校验，请重试。');
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    type PartResult={answer:string; source:AnswerSource; evidence:Evidence|null; guidance?:ReturnType<typeof parseGuidance>; commit?:()=>void};
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
    async function answerPart(delivery:TurnDecision,question:string,context:Context,upstream?:Receipt):Promise<PartResult> {
    // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    const advice = (delivery.kind === 'concept' || delivery.kind === 'focused') && delivery.usesSelection === false && !delivery.project;
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    const planning = delivery.kind === 'plan-design';
    const selectedTurns=relevantTurns(delivery,turnHistory,context.kind==='alarm' && !advice && !planning ? context.projectId : undefined)
      .filter(turn=>planning || advice || ['custom-alarm','alarm-events','solution-overview','script','focused'].includes(delivery.kind) || turn.projectId===context.projectId);
    const priorRequirements = planningHistory(delivery, selectedTurns);
    // end
// end
    const selectedQuestions=selectedTurns.map(turn=>turn.question);
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    const legacyHistory=delivery.kind==='focused' && !advice && (delivery.usesSelection !== false || selectedTurns.length > 0);
// end
    let evidence:Evidence|null=null;
// end

// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
    const previousObjects=new Set(selectedTurns.filter(turn=>turn.delivery===delivery.kind && turn.projectId===context.projectId && turn.object).map(turn=>turn.object));
    const queriedObject=['calc-trigger','collection-point'].includes(delivery.kind) && previousObjects.size===1 ? [...previousObjects][0] : undefined;
    const point=referencedPoint(delivery,selectedTurns) ?? queriedObject;
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const relatedBackground=delivery.kind==='alarm-rule' ? selectBackground(await loadWorkspace(),{question,points:point?[point]:[],alarm:true})
      : planning || delivery.kind==='solution-overview' ? await loadWorkspace() : undefined;
    if (relatedBackground) {
      for (const dep of relatedBackground.dependencies) dependencies.set(JSON.stringify(dep),dep);
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
    }
// end

// end

// end
    const alarmTask=delivery.kind==='custom-alarm' ? [...selectedTurns.map(t=>t.question),question] : undefined;
    const calcEntry=['calculation','period','request'].includes(context.kind);
    const replyScope=delivery.kind==='variables' && calcEntry ? 'variables'
      : delivery.kind==='script' && calcEntry ? (['resume-script','uptime-window'].includes(classifiedScope ?? '') ? classifiedScope : 'script')
     // modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
 : !advice && ['concept','saved-config','focused'].includes(delivery.kind) && ['request-call','request-whitelist','focused'].includes(classifiedScope ?? '') ? classifiedScope
// end
// end

      : delivery.kind==='project-overview' || delivery.kind==='solution-overview' ? delivery.kind : undefined;
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
    let turnReceipt:Receipt|undefined;
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
    let setupGuide:ReturnType<typeof sourceSetupReference>|undefined;
// end
// end

// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
    if (delivery.kind==='plan-description' && delivery.description) {
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      return {answer:'要更新手填的整体用途，可以在「方案清单 → 编辑说明」中保存。明确采用的业务决定也可以单独记入共享背景。',evidence:null,source:{kind:'local',tools:[],basis:['user']}};
// end
    }
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    if (context.kind==='alarm' && ['plan-progress','project-overview','alarm-rule'].includes(delivery.kind) && !point && !context.object) {
      const choice=await planningJson(settings!,signal,
        '区分本轮想核对的对象。只返回 {"target":"选择一个"}，可用 alarm-project（当前或指定报警工程做到哪里、保存的词典与直接引用）、all-rules（查看整个工程所有保存规则）、one-rule（指定或指代单个词条）、plan（个人方案或任务进度）。所有配置与当前用户权限重新核对。',{question:modelText(question),entry:context.kind,prior:selectedQuestions.map(modelText)});
      if (choice.target==='alarm-project' || choice.target==='all-rules') {
        const report=await savedAlarmProject(center,token,context,undefined,choice.target==='alarm-project');
        for (const ctx of report.dependencies) dependencies.set(JSON.stringify(ctx),ctx);
        store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        const ws=selectBackground(await loadWorkspace(),{question,alarm:true,points:report.points});
        for(const dep of ws.dependencies)dependencies.set(JSON.stringify(dep),dep);
        store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
// end
        const prefix=await ruleRequirements(ws,question,report.points,settings!,signal,modelText);
        if (prefix) {
          for (const dep of ws.dependencies) dependencies.set(JSON.stringify(dep),dep);
          store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
        }
        return {answer:prefix+report.answer,evidence:null,source:{kind:'local',tools:['inspect_alarm_rule',...(choice.target==='alarm-project'?['read_saved_connections']:[])],basis:['inspect_alarm_rule']}};
      }
    }
    if (delivery.kind==='plan-progress') {
// end
// end

      const inspectProgress=trackActivity(event=>{if (!signal.aborted) store.event(id,event);});
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      const reports=await inspectProgress('核对方案内各项任务及其进度',async()=>{
        const result=[];
        const tasks=await readableTasks(store,center,owner,token,planId);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
        for (const {goal} of tasks) result.push({goal,view:await readTaskView(owner,token,planId,chat,context,goal)});
// end
        return result;
      });
// end

// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
      const records=store.db.prepare(`SELECT r.context,r.dependencies,r.answer_source FROM runs r JOIN visible_chats c ON c.id=r.chat
        WHERE c.plan=? AND r.status='done' AND (json_extract(r.answer_source,'$.receipt') IS NOT NULL
        OR json_extract(r.answer_source,'$.parts') IS NOT NULL) ORDER BY r.rowid DESC`).all(planId);
// end
// end

      const receipts=new Map<string,Receipt>();
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      for (const {view} of reports) for (const dep of view.dependencies) dependencies.set(JSON.stringify(dep),dep);
// end

      for (const row of records) {
        if (!await canRead(row)) continue;
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
        const source:AnswerSource=JSON.parse(String(row.answer_source));
        for (const item of [...(source.parts??[source])].reverse()) {
        const receipt=item.receipt;
        if (!receipt) continue;
// end

// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
        const category=['app-events','app-query'].includes(receipt.kind) ? 'app-query' : ['events','no-events'].includes(receipt.kind) ? 'event-query' : receipt.kind;
        // modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
        const key=JSON.stringify([receipt.projectId,receipt.point,category,receipt.app,receipt.provider]);
// end

// end
        if (receipts.has(key)) continue;
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
        receipts.set(key,receipt);
        }
// end

        for (const dep of [JSON.parse(String(row.context)),...JSON.parse(String(row.dependencies))]) dependencies.set(JSON.stringify(dep),dep);

      }
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
      if ((await center.identity(token))!==owner || !await canRead(store.run(owner,id))) throw new HttpError(403,'方案进度来源权限已变化');
      signal.throwIfAborted();
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      const sections=reports.map(({goal,view})=>progressAnswer(goal,view,[]));
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      const observations=[...receipts.values()].reverse();
      // Keep each status with its own task when both the point and the authorized project identify it.
      for (const [index,{goal,view}] of reports.entries()) {
        const matches=(receipt:Receipt,entry:typeof view)=>receipt.kind!=='source-guide' && !!receipt.point &&
          receipt.point===entry.point && entry.dependencies.some(dep=>dep.projectId===receipt.projectId);
        const own=observations.filter(r=>matches(r,view) && reports.filter(other=>matches(r,other.view)).length===1);
        if (own.length) {
          sections[index]=progressAnswer(goal,view,own);
          for (const r of own) observations.splice(observations.indexOf(r),1);
        }
      }
// end

      if (observations.length || !sections.length) sections.push(progressAnswer(undefined,undefined,observations));
      if (description.text) sections.unshift('**方案说明** '+description.text);
      return {answer:sections.join('\n\n'),evidence:null,
// end

        source:{kind:'model-facts',model:settings!.model,delivery:delivery.kind,tools:['plan_progress'],basis:['plan_progress']}};
// end

    }
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
    if (delivery.kind==='plan-guide' && planTask) {
      const tasks=planTask.action==='continue' && (delivery.taskReference || !currentTask)
        ? await readableTasks(store,center,owner,token,planId) : [];
      let task=currentTask;
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
      let choicesToShow=tasks;
      if (planTask.action==='continue' && (delivery.taskReference || !currentTask)) {
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
        const matches=delivery.taskReference ? await matchingPlanTasks(tasks,question,delivery.taskReference,settings!,signal,modelText) : tasks;
// end
        task=matches.length===1 ? matches[0] : undefined;
        if (matches.length) choicesToShow=matches;
      }
// end
      if (planTask.action==='continue' && !task) {
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
        const choices=choicesToShow.map(t=>t.goal.title).join('、');
// end
        return {answer:choices ? '想继续哪项任务？当前可核对：'+choices : '想接着做哪项工作？请告诉我任务名称。',
          evidence:null,source:{kind:'local',tools:[],basis:['user']}};
      }
      const taskId=planTask.action==='start' ? randomUUID() : task!.id;
      const visibleGoal=planTask.action==='continue' ? task?.goal : undefined;
// end

// end

// end
      const selected = store.db.prepare('SELECT members,extras FROM plan_handoffs WHERE plan=?').get(planId);
      const members = selected ? [...JSON.parse(String(selected.members)), ...JSON.parse(String(selected.extras))] : [];
// modified by jinlong.feng at 2026-11-25 方案操作一次交付
      if (shortRuleReply(question) && visibleGoal) {
        let promptId = visibleGoal.pendingRuleRun;
        if (promptId === undefined && visibleGoal.lastRule && precedingUserMessage &&
            String(precedingTurn?.answer).includes('是否符合现场要求。确认后')) {
          // Older saved goals recorded the rule fingerprint, but not which conversation asked about it.
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
          promptId = store.db.prepare(`SELECT r.id FROM runs r JOIN visible_chats c ON c.id=r.chat
            WHERE c.plan=? AND r.status='done' AND json_extract(r.answer_source,'$.tools[0]')='plan_solution'
            ORDER BY r.rowid DESC LIMIT 1`).get(planId)?.id as string | undefined;
// end
        }
        planTask.acceptRule = Boolean(precedingUserMessage && promptId && precedingTurn?.id === promptId);
      }
      const goal = applyGoal(planTask,visibleGoal,context,members);
// end
      const inspectGoal = trackActivity(event=>{if (!signal.aborted) store.event(id,event);});
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      const report = await inspectGoal('核对方案目标、工程引用和下一步',() => readTaskView(owner,token,planId,chat,context,goal));
// end
      if (report.path) goal.lastPath = report.path;
      goal.lastStage = report.stage;
// modified by jinlong.feng at 2026-11-25 方案操作一次交付
      goal.lastRule = report.ruleKey;
      goal.pendingRuleRun = report.ruleKey && !report.guide.savedRule?.accepted ? id : '';
// end
      for (const dep of report.dependencies) dependencies.set(dep.kind+':'+dep.projectId,dep);
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
      signal.throwIfAborted();
      if ((await center.identity(token)) !== owner || !await accessChecker(token)(store.run(owner,id))) throw new HttpError(403,'方案目标引用的权限已变化');
// modified by jinlong.feng at 2026-11-25 方案操作一次交付
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
      return {answer:goalAnswer(report,goal,planTask.format),evidence:null,source:{kind:'model-facts',model:settings!.model,
        delivery:delivery.kind,basis:['plan_solution'],tools:['plan_solution']},commit:()=>commitGoal(store,planId,planTask.action==='start' ? 0 : task!.version,goal,taskId,chat)};
// end

    }
// end
    const taskMemory = publicMemory(relevant);
    // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
    const knownUptime = uptimeDecision(relevant);
    // end
// end
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    const facts: ToolText = {};
    let verifiedDiagnostic = false;
// end
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
    if (taskMemory.length) facts.task_memory = ['本段对话当前的业务要求', ...taskMemory.map(item => item.topic + ' · ' + item.quote)].join('\n');
// end

    // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
    let inventory: Evidence | null = null;
    // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    let queryState:AnswerSource['queryState'];
// end
    let collectionFact: CollectionFact | undefined;
// end
    let setupEvidence: Evidence | null = null;
    // end
    let pointEvidence: Evidence | null = null;
    // end
    // end
    // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
    // modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
    const evaluateReview=reviewGate();
    // end
    const qualityCases = new Map<string, ReturnType<typeof import('./quality-probe.ts').qualityInputs>>();
    // end
// modified by jinlong.feng at 2026-11-24 KF确认口径执行校验
    const businessPlans = new Map<string,Awaited<ReturnType<typeof planBusinessProbe>>>();
    const businessReceipts: {host:string;digest:string;cases:number;failed:number}[] = [];
// end
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
    let lastRejectedDrafts: string | undefined;
    let proposedMemoryContinuity = '';
// end
    const runtimeLookups = new Map<string, ReturnType<typeof runtimeReference>>();
    const publicArguments: NonNullable<ModelRun['publicArguments']> = {};
    // end
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
    const track=trackActivity(event=>{if(!signal.aborted)store.event(id,event);});
    // end
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
// modified by jinlong.feng at 2026-11-24 KF脚本确认前事实复核

    let clarificationRechecked = false;
// end
// modified by jinlong.feng at 2026-11-24 KF确认引用与脚本写回
    let bridge:{env:Awaited<ReturnType<typeof scriptEnvironment>>;scope:ReturnType<typeof connectEnvironment>;flow:Awaited<ReturnType<typeof solutionOverview>>['flow'];target:Context;checkpoint:Checkpoint;confirmed:boolean;approved?:ReturnType<typeof confirmedScriptScope>}|undefined;
// end
    function retain(ctx:Context){dependencies.set(JSON.stringify(ctx),ctx);}
    function saveDependencies(){
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
    }
    // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
    async function displayConnection(symbol?: string): Promise<ExampleOptions | undefined> {
      const family = exampleFamily(symbol);
      if (!family || !['concept','focused'].includes(delivery.kind)) return;
      const providers = mentionedDatabases(question);
      const provider = providers.length ? (providers.length === 1 ? providers[0] : undefined) :
        // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
        (upstream?.kind==='source-guide' ? upstream.provider : undefined) ??
          selectedTurns.findLast(turn => turn.receipt?.kind === 'source-guide')?.receipt?.provider;
        // end
      const options = await connectionForExample(center, token, context, family, delivery.connection,
        provider && connectionFamily(provider) === family ? provider : undefined);
      if (options.dependency) { retain(options.dependency); saveDependencies(); }
      return options;
    }
    // end
// end
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
    let scriptVariables:ScriptVariable[]=[];
    const usedScriptVariables=new Set<string>();
    let variableIssue='';
    let returnChecks:Awaited<ReturnType<typeof verifyVariableReturn>>|undefined;
    const run: ModelRun = {
// end

      // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
      replyScope,
      // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
      delivery:delivery.kind, localMemoryDraft:delivery.kind==='script' && localMemoryDraft,
      localDraftHosts:delivery.kind==='script' ? localDraftHosts : [],
// end
      ...((replyScope === 'resume-script' || (delivery.kind==='script' && localMemoryDraft)) && {requiredTool: 'inspect_script_environment' as const}),
// end
      draftTargets,
      // end
      // end
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
// modified by jinlong.feng at 2026-11-24 KF脚本引用角色与确认生成
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      ...(delivery.kind==='script' && selectedTurns.some(t=>t.basis.some(key=>
        ['inspect_solution_overview','prepare_solution_script','review_solution_script'].includes(key) ||
        key==='check_script_drafts' && priorSolution?.immediate)) && priorSolution && {
        solutionState:priorSolution.checkpoint?.phase ?? 'overview',
        ...(priorSolution.immediate && priorSolution.checkpoint?.phase==='review' && isScriptConfirmation(question) && {requiredTool:'prepare_solution_script' as const}),
      }),
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
      referenceOnly:advice,
      ...(advice && {standaloneScript:delivery.scriptDelivery}),
      expectedResult:outputs.find(output=>output.quote===modelText(question))?.result,
// end
      // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
      ...(delivery.systemRoadmap && {systemRoadmap:true, requiredTool:'plan_solution' as const}),
      // modified by jinlong.feng at 2026-11-26 方案分支续问复核
      ...(priorRequirements && {planContinuation:true, requiredTool:'plan_solution' as const}),
      // end
      // end
// end
// end
// end
// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
      ...(delivery.kind==='script' && unspecifiedScriptGoal(question) && !relevant.some(item => !unspecifiedScriptGoal(item.quote)) &&
        (!precedingUserMessage || unspecifiedScriptGoal(precedingUserMessage)) && {requiredTool: 'clarify_script_purpose' as const}),
// end
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
      ...(alarmTask && {requiredTool:'prepare_custom_alarm' as const,localMemoryDraft:false,localDraftHosts:[]}),
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
      inheritedAlarmPoint:Boolean(alarmTask && point),
      track,
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
      progress: turnProgress(event => { if (!signal.aborted) store.event(id, event); }),
// end
// end
// end
// end
      // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
      publicArguments,
      // end
// modified by jinlong.feng at 2026-11-24 KF工程变量实名交付
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      question: modelText(question),
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      // modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
planBackground:relatedBackground && (relatedBackground.notes.length || relatedBackground.description) ? modelText(formatBackground(relatedBackground)) : undefined,
// end
// end
// end

// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
      taskMemory: alarmTask ? [] : taskMemory.map(item => ({...item,topic:modelText(item.topic),quote:modelText(item.quote)})),
// end
// end
// modified by jinlong.feng at 2026-11-24 KF工程变量实名交付
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
      history: alarmTask ? alarmTask.slice(0,-1).map(word=>({role:'user',content:modelText(word)}))
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
        : legacyHistory ? priorMessages.map(message=>({...message,content:modelText(message.content)}))
        // modified by jinlong.feng at 2026-11-26 方案分支续问复核
        : [...(priorRequirements ?? []).filter(word => !selectedQuestions.includes(word)).map(word => ({role:'user',content:modelText(word)})),
           ...selectedTurns.flatMap(turn=>[{role:'user',content:modelText(turn.question)},...(turn.continuity ? [{role:'assistant',content:modelText(turn.continuity)}] : [])])],
        // end
// end

// end
// end
      contextKind: context.kind,
      // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
      menuTitle: context.calcMenu ? readSkill(context.kind, undefined, context.calcMenu).title : undefined,
// end
      calcSection: sectionForMenu(context.calcMenu),
      // end
      // modified by jinlong.feng at 2026-11-20 KF助手连续步骤指导
      // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
      selectedScriptHost:selectedHost(context),
// end
      knownSelection,
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
      historicalSlots: legacyHistory ? Object.keys(historicalFacts) : [],
// end

      // end
      // end
      signal,
      tools: 0,
      // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
      requests: 0,
      observations: {},
      // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
      inspect: async (name, query) => {
        // end
        if ((await center.identity(token)) !== owner) throw new HttpError(403, '身份已变更');
        await center.require(token, context);
        // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
        // modified by jinlong.feng at 2026-11-21 KF方案起步与开发流程指导
        // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
        // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
        // modified by jinlong.feng at 2026-11-22 KF报警规则回读
        // modified by jinlong.feng at 2026-11-22 KF计算脚本运行回读
        // modified by jinlong.feng at 2026-11-22 KF报表数据集运行核对
        // modified by jinlong.feng at 2026-11-22 KF三维部件绑定回读
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
// modified by jinlong.feng at 2026-11-23 KF方案级业务总览
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
        if(name==='prepare_solution_script'){
          if(!priorSolution || !await canRead(priorSolution.anchor) || !await canRead(priorSolution.row)){
            facts[name]='当前对话中没有可读的方案总览。请先从方案内的工程核对数据流。';
            return {status:'unavailable',localReference:'[[prepare_solution_script]]'};
          }
          for(const row of [priorSolution.anchor,priorSolution.row]){
            retain(JSON.parse(String(row.context)));for(const dep of JSON.parse(String(row.dependencies)))retain(dep);
          }
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
          const report=await readSolutionOverview(owner,token,chat,JSON.parse(String(priorSolution.anchor.context)),track,true);
          if (report.evidence.handoffKey || JSON.parse(String(priorSolution.anchor.evidence)).handoffKey) {
            const active = entryProject(context);
            const previousKey = JSON.parse(String(priorSolution.anchor.evidence)).handoffKey;
            if (!report.evidence.handoffKey || previousKey !== report.evidence.handoffKey ||
              !active || !report.flow.projects.some(p=>p.kind===active.kind && p.projectId===active.projectId) || !report.flow.uses.length)
              throw new HttpError(409,'方案入口、读写目标或已保存绑定发生变化，请从方案重新交接给计算助手。');
          }
// end
          for(const dep of report.dependencies)retain(dep);
          saveDependencies();
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
// modified by jinlong.feng at 2026-11-24 KF脚本引用角色与确认生成
          const mode = scriptMode(question, (query as {mode?:string}|undefined)?.mode);
// end
          const changing=isAmendment(question,mode);
          const targetId=selectTarget(report.flow,context,mode==='new'?undefined:priorSolution.checkpoint,changing);
// end
          if(!targetId){
            facts[name]='当前数据流无法唯一定位计算工程。请打开要承载脚本的计算工程，在本段对话继续；助手会核对它保存的数据源。';
            return {status:'choose-target',localReference:'[[prepare_solution_script]]'};
          }
          const target:Context={kind:'calculation',projectId:targetId,object:'',dirty:false};
          await center.require(token,target);retain(target);
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
          const priority = report.evidence.handoffKey ? report.flow.uses : undefined;
          const env=await scriptEnvironment(center,token,target,question,selectedQuestions,priority);
// end
          for(const dep of env.dependencies)retain(dep);
          saveDependencies();
          const scope=connectEnvironment(report.flow,env);
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
          if (priority?.some(u=>!scope.bindings.some(b=>b.kind==='point' && b.observedUse?.includes(u.direction) &&
              env.bindings.get(b.ref)?.name===u.point && (u.direction==='read' ? b.read : b.write))))
            throw new HttpError(409,'方案读写点未在当前工程连接和可读写变量中核实。请核对目标计算工程的数据源与词典后重试。');
          // end
          const checkpoint:Checkpoint={anchor:String(priorSolution.anchor.id),target:targetId,fingerprint:scope.fingerprint,phase:'inspect'};
          const previous=priorSolution.checkpoint;
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
          const same=mode!=='new' && previous?.target===targetId && !!previous.review &&
            (previous.phase==='review' || changing && previous.phase==='delivered');
          if(same && changing) checkpoint.amendment={baseRun:String(priorSolution.row.id),base:previous.review!};
          else if(same && previous.amendment) checkpoint.amendment=previous.amendment;
// end
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
          // The approved review carries the model's decision and its original wording.
          // end
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
          if (!priorSolution.immediate && previous?.review && confirmed(question,previous,checkpoint)) {
            throw new HttpError(409,'上一次需求核对没有完成，请重述最新变更后再确认。');
          }
          const accepted = same && !changing && priorSolution.immediate && confirmed(question,previous,checkpoint);
// end
// end
          if(same)checkpoint.review=previous.review;
// modified by jinlong.feng at 2026-11-24 KF确认引用与脚本写回
          const approved = accepted ? confirmedScriptScope(previous!.review!, env, scope) : undefined;
          bridge={env,scope,target,checkpoint,flow:report.flow,confirmed:accepted,approved};
// end
          facts[name]='已沿本段方案的保存引用核对目标计算工程、可用输入、输出和已有函数。';
          setupEvidence=checkpointEvidence(checkpoint,facts[name]);
// modified by jinlong.feng at 2026-11-24 KF确认引用与脚本写回
// modified by jinlong.feng at 2026-11-24 KF确认口径执行校验
          if (approved) {
            for (const host of previous!.review!.hosts) {
              if ((host==='request' || host==='period') && !businessPlans.has(host)) {
                // modified by jinlong.feng at 2026-11-24 KF业务预期逐项复核
// modified by jinlong.feng at 2026-11-24 KF业务公式独立执行
                if(formulaFailure)throw new HttpError(422,formulaFailure);
                try {
                  businessPlans.set(host,await planBusinessProbe(host,approved.material,settings!,signal,
// modified by jinlong.feng at 2026-11-24 KF故障样本可达性
                    (digest,report)=>store.recordBusinessPrediction(id,host,digest,report), reason=>{
                      faultNotices.add(reason);
                      store.event(id,{type:'status',message:reason});
                    }));
// end
                } catch(error) {
                  if(error instanceof HttpError && [409,422].includes(error.status)) formulaFailure=error.message;
                  throw error;
                }
                // end
                // end
              }
            }
            return {...approved.material, status:'confirmed', localReference:'[[prepare_solution_script]]'};
          }
// end
          return {...env.summary,bindings:scope.bindings,cards:scriptContracts(['global',...env.connectionContracts]),
// end
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
            status:accepted?'confirmed':'needs-review',previousReview:same ? previous.review:undefined,
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
            // modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
            constraints:{instruction:'按本轮原话与 previousReview 解释当前需求。变更时重新判断函数依赖和输出；工程事实由本机核对。'},
            // end
            ...(checkpoint.amendment && {changeInstructions:'这是原任务的新版本。项目引用已重新读取；根据 previousReview 和本轮提问填写 retained、retired、当前 policy。上版确认对新要求无效。'}),
// end
// end
            localReference:'[[prepare_solution_script]]'};
        }
        if(name==='review_solution_script'){
          if(!bridge||bridge.confirmed)throw new HttpError(409,'请先核对本轮方案的计算宿主。');
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
          const priorDecision=bridge.checkpoint.review?.functionDecision;
          const raw=query as {conflictReason?:unknown};
          const conflict=typeof raw?.conflictReason==='string'?raw.conflictReason.trim().slice(0,360):undefined;
          const utterance=modelText(question);
          let review;
          // end
          try {
            review=readReview(query);
            approvedBindings(review,bridge.env,new Set(bridge.scope.bindings.map(b=>b.ref)));
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
            const issues=[...reviewNameDiagnostics(review,new Set(bridge.scope.bindings.map(item => item.ref))),...decisionDiagnostics(review.functionDecision,utterance,priorDecision,review.functions,review.missing),...amendmentDiagnostics(review,bridge.checkpoint.amendment)];
// end
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
            const cited=review.functionDecision?.quote;
            const basis=cited && (utterance.includes(cited)||cited===priorDecision?.quote)?cited:utterance.slice(0,450);
            const decision=evaluateReview(issues,basis,conflict);
            if(decision)return decision;
            // end
          } catch (error) {
            if (!(error instanceof HttpError)) throw error;
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
            return evaluateReview([error.message],utterance.slice(0,450),conflict);
            // end
          }
// end
// modified by jinlong.feng at 2026-11-24 KF脚本确认前事实复核
          const clarification = recheckClarification(review,bridge.scope,clarificationRechecked);
          if (clarification) {
            clarificationRechecked = true;
            return clarification;
          }
          bridge.checkpoint={...bridge.checkpoint,review,phase:'review'};
// end
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
          facts[name]=reviewText(review,bridge.env,bridge.checkpoint.amendment);
// end
          setupEvidence=checkpointEvidence(bridge.checkpoint,facts[name]);
          return {status:review.missing?'clarification':'awaiting-confirmation',localReference:'[[review_solution_script]]'};
        }
// end
        if(name==='inspect_solution_overview'){
          const result=await readSolutionOverview(owner,token,chat,context,track);
          for(const dep of result.dependencies)dependencies.set(JSON.stringify(dep),dep);
          store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
          setupEvidence=result.evidence;
          facts[name]=result.answer;
          return result.summary;
        }
// end
        if(name==='inspect_project_overview'){
          const r=await readProjectOverview(owner,token,chat,context,track);
          for(const dep of r.dependencies)dependencies.set(JSON.stringify(dep),dep);
          store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
          setupEvidence=r.evidence;
          facts[name]=r.answer;
          return r.summary;
        }
// end
        if (name==='explain_selected_script') {
          const report=await explainSelection(context,(route,params)=>center.call(token,route,{...params,projectId:context.projectId}),scriptDraft);
          evidence=report.evidence;
          facts[name]=report.answer;
          return report.summary;
        }
// end
        if (name === 'inspect_scene_binding') {
          const report = await sceneJournal.read(owner, token, chat, context, accessChecker(token));
          for (const dep of report.dependencies) dependencies.set(JSON.stringify(dep), dep);
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          facts[name] = report.lines.join('\n');
          return { ...report.summary, localReference: '[[inspect_scene_binding]]' };
        }
        // end
        if (name === 'inspect_report_dataset') {
          const report = await reportJournal.read(owner, token, chat, context, accessChecker(token));
          for (const dep of report.dependencies) dependencies.set(JSON.stringify(dep), dep);
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          facts[name] = report.lines.join('\n');
          return { ...report.summary, localReference: '[[inspect_report_dataset]]' };
        }
        // end
        if (name === 'inspect_calc_results') {
          const report = await calcJournal.report(owner, token, chat, context, accessChecker(token));
          for (const dependency of report.dependencies) {
            dependencies.set('app:' + dependency.runtimeApp, dependency);
          }
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          if (report.current) {
            const hasReceipt = report.projection.periods + report.projection.requests > 0;
            setupEvidence = {
              ...report.current,
              gaps: report.current.gaps.filter(
                (gap) => !hasReceipt || gap !== '尚无目标 App 的部署和运行读数。',
              ),
            };
          }
          facts[name] = report.lines.join('\n');
          return { ...report.projection, localReference: '[[inspect_calc_results]]' };
        }
        // end
// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
        if (name === 'clarify_script_purpose') {
          const {choices} = scriptPurposeQuery(query);
          facts.clarify_script_purpose = scriptPurposeQuestion(choices);
          return {choices,localReference:'[[clarify_script_purpose]]'};
        }
        if (name === 'prepare_custom_alarm') {
          const args = customAlarmQuery(query);
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
          // The saved-item lookup belongs to a configuration query. A new draft may use the same point name.
          if (delivery.kind==='custom-alarm') args.item='';
// end
          const priorAlarms = new Map<string, Context>();
          const visibleTurns = [];
          for (const row of earlierTurns.slice(-6)) {
            if (!await canRead(row)) continue;
            const scopes: Context[] = [JSON.parse(String(row.context)), ...JSON.parse(String(row.dependencies))];
            const alarms = scopes.filter(ctx => ctx.kind === 'alarm');
            for (const alarm of alarms) priorAlarms.set(alarm.projectId, alarm);
            visibleTurns.push({alarms, question: String(row.question)});
          }
          const target = alarmScriptTarget(context,priorAlarms,args.scope);
          const alarmWords = visibleTurns.filter(turn => turn.alarms.some(ctx => ctx.projectId === target?.projectId))
            .map(turn => turn.question);
          if (target) {
            await center.require(token,target);
            retain(target);
            saveDependencies();
          }
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
          // Where a different entry hosts the chat, replay only words authorized for the resolved alarm target.
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
          const words = alarmTask ? alarmTask.filter((word,index)=>index===alarmTask.length-1 || alarmWords.includes(word)) : [...alarmWords,question];
          const scopedTurns=delivery.turns.map(i=>turnHistory[i-1]).filter(t=>t.receipt?.projectId===target?.projectId && t.receipt);
          const inherited=referencedPoint(delivery,scopedTurns);
          if (inherited && target) {
            words.unshift(inherited);
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
            if (!args.points.length || (args.points.length===1 && args.points[0]==='KF_PREVIOUS_POINT')) args.points=[inherited];
            args.expression=args.expression.replace(/\$Alarm\.KF_PREVIOUS_POINT\b/g,()=>'$Alarm.'+inherited);
// end
          }
          const result = await customAlarmScript(center,token,target,args,words);
          if (target && (result.status==='draft' || result.status==='saved'))
            turnReceipt={kind:result.status,projectId:target.projectId,point:args.points.length===1 ? args.points[0] : undefined};
// end
          facts.prepare_custom_alarm = result.text;
          return {status:result.status,localReference:'[[prepare_custom_alarm]]'};
        }
// end
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
        if (name==='read_point_value' || name==='read_source_binding' || name==='read_source_subscription' ||
            (name==='inspect_calc_config' && delivery.kind==='calc-trigger')) {
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
          const monitor = (query ?? {}) as MonitorQuery;
          const reference = monitor.pointRef && collectionCatalog.get(monitor.pointRef);
          const explicitPoint = monitor.pointRef ? (reference && reference.projectId === context.projectId ? reference.point : undefined) : monitor.tag;
          const result=name==='read_point_value' ? await monitoredValue(center,store,token,planId,context,explicitPoint,question,canRead,monitor.app)
// end

// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
            : name==='inspect_calc_config' ? await savedTrigger(center,token,context,point,delivery.answerField,question) 
// end
            : await sourceStatus(center,store,connectionJournal,token,owner,planId,context,name==='read_source_subscription',canRead);
          result.dependencies.forEach(retain);
          saveDependencies();
          facts[name]=result.text;
          turnReceipt=result.receipt;
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
          if ('status' in result) {
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
            queryState={tool:name,status:String(result.status),at:new Date().toISOString()};
// end

            if (result.sample && explicitPoint) {
              const sample = result.sample;
              collectionFact = {ref:'p_'+randomUUID().replaceAll('-','').slice(0,12),point:explicitPoint,
                projectId:context.projectId,at:sample.at,runtimeApp:sample.appId,runtimeNode:sample.nodeId,fields:sample.fields};
              collectionCatalog.set(collectionFact.ref,collectionFact);
            }
            return {status:result.status,available:result.status==='observed',
              queried:result.status==='queried_empty' || result.status==='observed',localReference:'[['+name+']]',
              ...(result.sample && collectionFact && publicFact(collectionFact))};
          }
// end
          return {available:Boolean(result.receipt),localReference:'[['+name+']]'};
        }
        if (name === 'inspect_alarm_rule') {
// end

          const report = await ruleReport(
            owner,
            token,
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
            point && delivery.kind==='alarm-rule' && context.kind==='alarm' ? {...context,object:'',group:undefined} : context,
            query && 'tag' in query ? {tag:query.tag} : {},
            delivery.kind==='alarm-rule' ? undefined : chat,
// end

          );
          for (const dep of report.dependencies)
            dependencies.set(dep.runtimeApp ? 'app:' + dep.runtimeApp : dep.kind + ':' + dep.projectId, dep);
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          setupEvidence = {
            id: randomUUID(),
            at: report.at,
            layer: 'saved',
            title: '报警规则',
            source: 'alarm/tags · 词条与报警窗关联',
            references: [],
            facts: report.savedLines.map((value) => ({ label: '规则', value })),
            gaps: [],
            alarmRule: report.projection,
          };
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
          facts[name]=(delivery.kind==='alarm-rule' ? report.savedLines : report.lines).join('\n');
          turnReceipt={kind:'configuration',projectId:report.rule.projectId,point:report.rule.name};
          return {...report.projection,localReference:'[[inspect_alarm_rule]]'};
// end

        }
        // end
        if (name === 'inspect_control_binding') {
          const result = await inspectControlBinding(
            center,
            token,
            context,
            query && 'variable' in query ? query : {},
            (ctx) => {
              dependencies.set(ctx.kind + ':' + ctx.projectId, ctx);
            },
          );
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
          setupEvidence = controlBindingEvidence(result);
// end
          facts[name] = result.lines.join('\n');
          return result.projection;
        }
        // end
        // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
        // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
        // modified by jinlong.feng at 2026-11-23 KF计算脚本生成与用电量验算
        // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
        if (name === 'clarify_calculation_contract') {
          const report = clarifyFormula(query);
          facts[name] = report.lines.join('\n');
          // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
          if (replyScope === 'uptime-window' && report.summary.missing.includes('uptimeWindow')) {
            const host = [question, ...taskMemory.map(item => item.quote)]
              .map(text => text.match(/周期性?脚本|请求式(?:计算)?脚本|数据(?:变化|改变)脚本|条件事件脚本|系统脚本|自定义函数/)?.[0]).find(Boolean);
            if (host) facts[name] = '你要写的' + host + '，' + facts[name];
          }
          // end
          return { ...report.summary, localReference: '[[clarify_calculation_contract]]' };
        }
        if (name === 'inspect_calculation_io' || name === 'compile_calculation_formula') {
          const report = await calculateFromEvidence(
            name,
            token,
            owner,
            chat,
            context,
            query,
            question,
            selectedQuestions,
          );
          for (const dep of report.dependencies) dependencies.set(JSON.stringify(dep), dep);
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          facts[name] = report.lines.join('\n');
          return { ...report.summary, localReference: '[[' + name + ']]' };
        }
        // end
        if (name === 'prepare_calculation') {
          const { method, bindings, scope } = generationQuery(query);
          const linked =
            scope === 'lastCalculationReceipt'
              ? await calcJournal.recentCalculation(owner, chat, accessChecker(token))
              : undefined;
          for (const dep of linked?.dependencies ?? []) dependencies.set(JSON.stringify(dep), dep);
          const report = await prepareCalculation(center, token, linked?.entry ?? context, method, bindings);
          for (const dep of report.dependencies) dependencies.set(JSON.stringify(dep), dep);
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          facts[name] = report.lines.join('\n');
          return { ...report.summary, localReference: '[[prepare_calculation]]' };
        }
        // end
        // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
        if(name==='inspect_script_environment'||name==='check_script_drafts'){
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
          const priority = priorSolution && JSON.parse(String(priorSolution.anchor.evidence)).handoffKey ? bridge?.flow.uses : undefined;
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
          const env=run.standaloneScript ? {
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
            bindings:new Map(scriptVariables.map(v=>[v.ref,{kind:'variable' as const,name:v.name,onDictionaryUse:()=>usedScriptVariables.add(v.ref)}])),
            occupiedNames:new Set(dictionaryRows.map(r=>r.name)),sourceIds:new Map(),fieldTypes:new Map(),
// end

            dependencies:[],lines:[],connectionContracts:[],summary:{bindings:[],pointMentions:[],previousPointMentions:[],hosts:{},registered:{},bindingSyntax:''}
          } : await scriptEnvironment(center,token,bridge?.target??context,question,selectedQuestions,priority);
// end
          // end
          if(bridge){
            const scope=connectEnvironment(bridge.flow,env),review=bridge.checkpoint.review;
            if(!bridge.confirmed||!review||scope.fingerprint!==bridge.checkpoint.fingerprint)throw new HttpError(409,'引用或业务口径尚待重新确认。');
// modified by jinlong.feng at 2026-11-24 KF确认引用与脚本写回
            if (!bridge.approved) throw new HttpError(409,'本轮缺少已确认的工程引用。');
            env.bindings = bridge.approved.bindings;
// end
          }
// end

          for (const dep of env.dependencies)dependencies.set(JSON.stringify(dep),dep);
          store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
          if (run.localMemoryDraft && !bridge) {
            const referenceText=[run.question,...run.history.map(m=>m.content),...(run.taskMemory??[]).map(m=>m.quote)];
            const requested=new Set(referenceText.flatMap(text=>text.match(/@variable:[a-z0-9]+/g)??[]));
            for (const target of run.draftTargets??[]) requested.add(target);
            env.summary.bindings=env.summary.bindings.filter(binding=>binding.kind!=='variable' || binding.offset!==undefined || requested.has(binding.ref));
            const visibleRefs=new Set(env.summary.bindings.map(binding=>binding.ref));
            for (const [ref,binding] of env.bindings) if (binding.kind==='variable' && !visibleRefs.has(ref)) env.bindings.delete(ref);
          }
          if(name==='inspect_script_environment'){
            const inputs = authorQuery(query);
// end

            publicArguments[name] = inputs;
            // modified by jinlong.feng at 2026-11-23 KF计算工具计额与写入契约
            const cards = scriptContracts([...new Set(['global', ...env.connectionContracts, ...inputs.symbols])]);
            // end
            // modified by jinlong.feng at 2026-11-24 KF计算函数目录补全
            // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
            facts[name]=[...env.lines.map(line => line.replace(/^@(?:source|point|variable|function):[a-z0-9]+ → /, '')),
              ...cards.map(c=>[c.signature, c.usage, c.result, c.verification && '运行结果待在计算 App 验证']
                .filter(Boolean).join(' · '))].join('\n');
            // end
            // end
            return {...env.summary,cards,localReference:'[[inspect_script_environment]]'};
          }
          // modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
          let drafts;
          // modified by jinlong.feng at 2026-11-23 KF自定义函数生成与调用验收
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
          let draftBindings;
          let memoryVariables: MemoryVariable[] = [];
          let memoryPlan: ReturnType<typeof bindMemoryPlan>;
// end
          try {
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
            ({drafts, memoryVariables = []} = draftQuery(query));
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
            if (run.standaloneScript) {
              checkDraftHosts(drafts,[run.standaloneScript.host]);
              if (drafts.some(draft=>draft.qualitySamples)) throw new HttpError(400,'现场点质量样本须在对应工程中核对。');
            } else if (!bridge && localDraftHosts.length) checkDraftHosts(drafts, localDraftHosts);
// end
// end
            if (bridge && memoryVariables.length)
              throw new HttpError(400, '本轮方案已确认输入输出，请使用确认的工程引用；新增写入目标需重新核对。');
// end
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
            if(bridge){
              const expected=bridge.checkpoint.review!.hosts;
              if(drafts.length!==expected.length||drafts.some(d=>!expected.includes(d.host)))throw new HttpError(400,'请按已确认的宿主提交完整正文：'+expected.join('、'));
            }
// end
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
            const functions = bindDraftFunctions(drafts, env.bindings, env.occupiedNames);
            memoryPlan = bindMemoryPlan(memoryVariables, functions, env.occupiedNames);
            draftBindings = memoryPlan.bindings;
// end
          }
          // end
          catch (error) {
            if (!(error instanceof HttpError)) throw error;
            const diagnostics = [{errors:[error.message], warnings:[], functions:[]}];
            delete facts[name];
            return {status:'revise', diagnostics, instruction:'请按工具 schema 修正 drafts 和 qualitySamples 的字段，再提交完整脚本。'};
          }
          // end
          // modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
          const results = [];
          for (const draft of drafts) {
            // modified by jinlong.feng at 2026-11-23 KF数据变化脚本生成与触发验收
            // modified by jinlong.feng at 2026-11-23 KF条件事件脚本生成与验收
            // modified by jinlong.feng at 2026-11-23 KF自定义函数生成与调用验收
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
            const result = checkSubmission(draft, draftBindings, memoryVariables.length > 0 || !!run.localMemoryDraft || !!run.standaloneScript);
// end
            // end
            // end
            // end
            if (draft.qualitySamples) qualityCases.set(draft.host,draft.qualitySamples);
            const samples = qualityCases.get(draft.host);
            if (samples) result.errors.push(...qualityBindingErrors(samples,env.bindings));
            if (!result.errors.length && samples) {
// modified by jinlong.feng at 2026-11-24 KF周期点样本与入口脱敏
              const qualityBindings=bridge?.approved?.bindings ?? env.bindings;
              result.errors.push(...await qualityProbe(result.code!,samples,qualityBindings,qualityBindings));
              // end
              if (!result.errors.length) result.warnings.push('合成周期已覆盖各必需点坏质量停写和恢复续写；实际目标仍须现场回读。');
            }
            results.push(result);
          }
          // end
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
          if (memoryPlan.unused.size)
            results[0].errors.push('部分拟建变量未被脚本或触发条件使用。删除多余变量，按列表顺序用 global["@variable:new1"] 等引用。');
          if (bridge && results.every(result=>!result.errors.length)) {
// end
            const review=bridge.checkpoint.review!;
// modified by jinlong.feng at 2026-11-23 KF计算需求变更
            const mismatch=missingReviewRefs(drafts,review,!!bridge.checkpoint.amendment);
// end
            for(const ref of mismatch) {
// modified by jinlong.feng at 2026-11-24 KF确认引用与脚本写回
              const entry = bridge.approved?.material.bindings.find(item => item.ref === ref);
              const use = entry?.access.length ? entry.access.join('；') : '核对或移除未经确认的操作 '+ref;
// end
              results[0].errors.push('核对工程角色：'+use+'。');
            }
          }
// end
// modified by jinlong.feng at 2026-11-24 KF确认口径执行校验
          if (bridge?.approved && results.every(r=>!r.errors.length)) {
            for (const result of results) {
              const plan=businessPlans.get(result.host);
              if (!plan) {
                if (result.host==='request'||result.host==='period') result.errors.push('本轮尚无独立业务样本，无法交付。');
                continue;
              }
              const failures=await runBusinessProbe(plan,result.code!,bridge.approved.material.bindings,bridge.approved.bindings);
              businessReceipts.push({host:result.host,digest:plan.digest,cases:plan.samples.length,failed:failures.length});
              const safeText=projectText(new Map([...bridge.approved.bindings].map(([ref,b])=>[b.name,ref])));
// modified by jinlong.feng at 2026-11-24 KF业务公式独立执行
              if(failures.length){
                const diagnostics=failures.slice(0,4).map(safeText);
                sampleDiagnostics.set(result.host,diagnostics);
                result.errors.push(...diagnostics);
              }else if(sampleDiagnostics.has(result.host)){
                result.warnings.push('模型已根据以下差异修订，本次复验通过。\n'+sampleDiagnostics.get(result.host)!.join('\n'));
              }
              // end
// modified by jinlong.feng at 2026-11-24 KF故障样本可达性
              if (!failures.length) {
                for(const reason of faultNotices)result.warnings.push(reason.replace('正在重新选择可触发该写入的样本。','已改用经无故障写入验证的样本。'));
                result.warnings.push('已执行 '+plan.samples.length+' 个已确认口径的合成样本，逐次核对回包和写入。');
              }
// end
            }
          }
// end
          const diagnostics=results.map(({host,errors,warnings,functions})=>({host,errors,warnings,functions}));
          const rejected=results.some(r=>r.errors.length);
          if(rejected){
            delete facts[name];
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
            const submitted = JSON.stringify({drafts, memoryVariables});
// end
            const unchanged = submitted === lastRejectedDrafts;
            lastRejectedDrafts = submitted;
            // modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
            const excerpts = results.map((result, i) => {
              const lines = drafts[i].code.split('\n');
              return {host: result.host, issues: result.errors.map(message => {
// modified by jinlong.feng at 2026-11-23 KF系统事件脚本生成与生命周期验收
                const phase = /^(应用程序启动时|应用程序关闭时) L(\d+)/.exec(message);
                if (phase) {
                  const body = phase[1] === '应用程序关闭时' ? drafts[i].shutdown : drafts[i].code;
                  const line = Number(phase[2]);
                  return {message, line, expression: body?.split('\n')[line - 1]?.trim().slice(0, 240)};
                }
                const line = Number(/^L(\d+)/.exec(message)?.[1]);
// end
                return {message, ...(line && {line, expression: lines[line - 1]?.trim().slice(0, 240)})};
              })};
            });
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
            return {status:'revise',unchanged,diagnostics,drafts,excerpts,...(memoryVariables.length && {memoryVariables}),
// end
              instruction: (unchanged ? '提交的正文逐字相同。' : '') +
                '逐项修改 issues 指向的实参或声明；核对改后行，再提交修改后的完整正文。若无匹配权限，向用户说明缺少的资料。'};
            // end
          }
          // modified by jinlong.feng at 2026-11-23 KF数据变化脚本生成与触发验收
          // modified by jinlong.feng at 2026-11-23 KF条件事件脚本生成与验收
          // modified by jinlong.feng at 2026-11-23 KF自定义函数生成与调用验收
          const definition=drafts.find(d=>d.host==='customFunction')?.definition;
// modified by jinlong.feng at 2026-11-23 KF系统事件脚本生成与生命周期验收
          facts[name] = [...(definition?['新增自定义函数 · 名称及函数名：'+definition.functionName+' · 生效：是','有序形参：'+(definition.parameters.join(', ')||'无')]:[]),...results.flatMap(r => r.eventAnswer ? [r.eventAnswer,...r.warnings] : [
// end
          // end
          // end
            ...(r.expression ? ['数据变化脚本 · 数据项：' + r.expression + ' · 生效：是'] : []),
            // modified by jinlong.feng at 2026-11-24 KF确认口径执行校验
            // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
            '脚本 → ' + scriptMenuNames[r.host] + (businessPlans.has(r.host) ? '（业务样本已通过）' : '（已通过静态检查）'),
            ...drafts.filter(d => d.host === r.host && d.periodSetting).map(d => periodSetting(d.host, d.periodSetting)!),
// end
            // end
// end
            // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
            '```js\n' + r.code + '\n```', ...r.warnings,
            // end
          // modified by jinlong.feng at 2026-11-23 KF自定义函数生成与调用验收
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
          ])].join('\n');
          if (memoryVariables.length) {
            proposedMemoryContinuity = '上次建议在数据词典新建 ' + memoryVariables.map(v => v.name + '（' + v.purpose + '）').join('、') + '。是否已建以本轮回读为准。';
            facts[name] = memorySetup(memoryVariables, memoryPlan.reused) + '\n' + facts[name] +
              '\n\n脚本已通过静态检查。KF 保存回读、目标 App 运行验证均待完成。';
          }
// end
          // end
          // end
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
          if (bridge) setupEvidence=checkpointEvidence({...bridge.checkpoint,deliveredBodies:deliveredBodies(results),
            ...(businessReceipts.length>0 && {businessReceipts,businessSuites:[...businessPlans.values()]}),phase:'delivered'},'按本段确认口径生成，工程正文仍需由开发人员保存。');
// end
// end
          return {status:'checked',executed:businessReceipts.length>0,...(businessReceipts.length>0 && {execution:'synthetic',businessReceipts}),diagnostics,localReference:'[[check_script_drafts]]'};
        }
        if (name === 'lookup_calc_runtime') {
        // end
          // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
          const inputs = readRuntimeQuery(query ?? {});
          publicArguments[name] = inputs;
          const key = JSON.stringify([inputs.family ?? '', inputs.symbol ?? '']);
          // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
          const display = await displayConnection(inputs.symbol);
          const reference = runtimeLookups.get(key) ?? runtimeReference(context.kind, inputs, display);
          // end
          runtimeLookups.set(key, reference);
          const { lines: localLines, ...summary } = reference;
          facts[name] = runtimeLookups.size === 1 ? localLines.join('\n') : [...runtimeLookups.values()].flatMap(item => item.lines).join('\n');
          const prior = [...runtimeLookups].filter(([k]) => k !== key).map(([k, item]) => {
            const [family, symbol] = JSON.parse(k);
            return { family, symbol, state: item.state, signature: item.signature, usage: item.usage,
              // modified by jinlong.feng at 2026-11-24 KF计算函数目录补全
              result: item.result, effect: item.effect, verification: item.verification,
              // end
              // modified by jinlong.feng at 2026-11-23 KF计算工具计额与写入契约
              cards: item.cards,
              // end
             };
          });
          // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
          return { ...(display?.connection ? runtimeReference(context.kind, inputs, {}) : summary),
            ...inputs, prior, localReference: '[[lookup_calc_runtime]]' };
          // end
          // end
        }
        // end
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        if (name === 'inspect_calc_config') {
          if (run.standaloneScript?.variables?.length && calcEntry) {
            try {
              scriptVariables=resolveScriptVariables(context.projectId,dictionaryRows,run.standaloneScript.variables.map(restoreGoalText));
            } catch(error) {variableIssue=error instanceof Error?error.message:'尚未确认工程变量。';}
            return {variables:scriptVariables.map(({ref,type})=>({ref,type})),resolved:!variableIssue};
          }
// end

          if (replyScope === 'request-call' || replyScope === 'request-whitelist') {
            const report = await requestGuide(center, token, context, replyScope, priorRequestBody, requestName);
            for (const dependency of report.dependencies) retain(dependency);
            saveDependencies();
            facts[name] = report.answer;
            return {section:'APIs', topic:replyScope, localReference:'[[inspect_calc_config]]'};
          }
// end
          // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
          if (replyScope === 'variables') {
            const list = await projectVariableList((route, params) => center.call(token, route, {...params, projectId: context.projectId}));
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
            setupEvidence = list.evidence;
            turnReceipt={kind:'variables',projectId:context.projectId,count:list.count,point:list.count===1 ? list.evidence.facts[0].label : undefined};
// end
            facts[name] = list.answer;
            return {section: 'globalVars', total: list.count, localReference: '[[inspect_calc_config]]'};
          }
          // end
// modified by jinlong.feng at 2026-11-23 KF计算工程数据源选择
// modified by jinlong.feng at 2026-11-23 KF计算连接双端回执
          const options=readCalcQuery(query ?? {});
// modified by jinlong.feng at 2026-11-23 KF计算词典同步回读
// modified by jinlong.feng at 2026-11-23 KF计算脚本依赖回读
          const selectedKind=options.section??sectionForMenu(context.calcMenu);
          if(dependencyKind(selectedKind) && !options.sourceChoices && !options.connectionReceipt){
            const r=await dependencyReport(center,store,owner,token,chat,context,selectedKind,options.exactName,options.member,accessChecker(token));
            for(const dep of r.dependencies)dependencies.set(JSON.stringify(dep),dep);
            store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
            facts[name]=r.lines.join('\n');
            return {...r.summary,section:selectedKind,guidance:r.lines[0],localReference:'[[inspect_calc_config]]'};
          }
          if(context.kind==='calculation' && context.calcMenu==='calculate-global-variable' && context.object && !options.exactName && !options.sourceChoices && !options.connectionReceipt && (!options.section || options.section==='globalVars')){
// end
            const r=await dictionaryReport(center,store,owner,token,chat,context,accessChecker(token));
            for(const dep of r.dependencies) dependencies.set(JSON.stringify(dep),dep);
            store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
            facts[name]=r.lines.join('\n');
            return {...r.summary,localReference:'[[inspect_calc_config]]'};
          }
          if(options.connectionReceipt) {
// end
            const report=await connectionJournal.report(owner,token,chat,context,options.exactName,accessChecker(token));
            for(const dep of report.dependencies) dependencies.set(JSON.stringify(dep),dep);
            store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
            facts[name]=report.lines.join('\n');
            return {...report.summary,localReference:'[[inspect_calc_config]]'};
          }
          setupEvidence = await center.calcConfiguration(token, context, options, dep => {
// end
            dependencies.set(dep.kind + ':' + dep.projectId, dep);
          });
          store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]), id);
// end
          facts[name] = evidenceGuide(setupEvidence, undefined, JSON.stringify({ sections: ['facts'] }));
          return {
            ...setupEvidence.calcConfig,
            evidenceId: setupEvidence.id,
            layer: 'saved',
            localReference: '[[inspect_calc_config]]',
          };
        }
        // end
        if (name === 'inspect_collection_setup') {
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
          const request = query && 'view' in query ? query : readSetupQuery({});
          const {pointRef,...options} = request;
          if (pointRef) {
            const found = collectionCatalog.get(pointRef);
            if (!found || found.projectId !== context.projectId) {
              facts[name]='本段没有该点的有效引用，请提供完整点名。';
              return {status:'missing_target',localReference:'[[inspect_collection_setup]]'};
            }
            options.tag = found.point;
            options.device ??= found.fields.device;
          }
          const result = await inspectCollectionSetup(center,token,context,options);
          if (result.point && Object.keys(result.fields).length) {
            const existing = [...collectionCatalog.values()].find(fact => fact.projectId === context.projectId &&
              fact.point === result.point && fact.fields.device === result.fields.device);
            collectionFact = {ref:existing?.ref ?? 'p_'+randomUUID().replaceAll('-','').slice(0,12),
              projectId:context.projectId,point:result.point,at:result.at,fields:result.fields};
            collectionCatalog.set(collectionFact.ref,collectionFact);
          }
// end

          // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
          const {view,status,guidance,runtimeVerified}=result.projection;
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
          if (result.point) turnReceipt={kind:'configuration',projectId:context.projectId,point:result.point};
// end

// end

          setupEvidence = {
            id: randomUUID(),
            at: result.at,
            layer: 'saved',
            title: '设备与点配置',
            source: result.source,
            references: [],
            facts: result.lines.slice(0, -1).map((value) => ({ label: '核对', value })),
            gaps: [],
            collectionSetup: { view, status, guidance, runtimeVerified },
          };
          // end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
          const requested=delivery.kind==='collection-point' ? delivery.answerField : undefined;
          const value=requested && result.values[requested as keyof typeof result.values];
          facts[name] = value ?? (requested ? result.message : undefined) ?? result.lines.join('\n');
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
          return {...result.projection,localReference:'[[inspect_collection_setup]]',...(result.point && Object.keys(result.fields).length && collectionFact && publicFact(collectionFact))};
// end
// end
        }
        // end
        if (name === 'plan_solution') {
          const selected = query && 'goals' in query ? query : readStartQuery({});
          // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
          // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
          const trackProject = (ctx:Context) => { dependencies.set(ctx.kind + ':' + ctx.projectId, ctx); };
          // modified by jinlong.feng at 2026-11-26 方案分支续问复核
          const result = delivery.systemRoadmap || priorRequirements
            ? await startSolution(center, token, context, selected, trackProject, delivery.systemRoadmap ? true : 'continuation')
            : await planFromEntry(center, token, context, selected, trackProject);
          // end
          // end
          // end
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          facts[name] = result.lines.join('\n');
          return result.projection;
        }
        if (query && 'objectType' in query) {
          // end
          const result = await inspectClientPoints(center, token, context, query, (ctx) => {
            dependencies.set(ctx.kind + ':' + ctx.projectId, ctx);
          });
          store.db
            .prepare('UPDATE runs SET dependencies=? WHERE id=?')
            .run(JSON.stringify([...dependencies.values()]), id);
          pointEvidence = {
            id: result.id,
            at: result.sources.at(-1)!.at,
            layer: 'saved',
            title: '采集点、连接与映射',
            source: result.sources.map((item) => item.source).join(' / '),
            references: [],
            facts: result.lines.slice(1).map((value) => ({ label: '核对', value })),
            gaps: [],
            pointLookup: {
              tool: name === 'trace_refs' ? name : 'find_objects',
              status: result.status,
              limited: result.limited,
              states: result.paths.map((p) => p.state),
              runtimeVerified: false,
            },
          };
          facts[name] = result.lines.join('\n');
          return pointProjection(result);
        }
        switch (name) {
          // end
          // modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
          case 'read_client_variables':
            inventory = await center.clientVariables(token, context);
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
            facts.read_client_variables = variableInventoryAnswer(inventory);
            if (delivery.kind==='variables' && inventory.variableInventory)
              turnReceipt={kind:'variables',projectId:context.projectId,count:inventory.variableInventory.total};
// end
            // end
            return projection(inventory);
          // end
          case 'get_context':
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            facts.get_context =
              '当前入口 · ' +
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
              // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
              readSkill(context.guideModule ?? context.kind, undefined, context.calcMenu).title +
              // end
// end

              (context.projectId ? '，工程标识 ' + context.projectId : '') +
              (context.object ? '，当前对象 ' + context.object : '') +
              (context.control ? '，单选控件 ' + context.control : '');
            // modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
            if (context.sceneView) facts.get_context += '\n' + describeScene(context.sceneView);
            // end
            return {
              kind: context.kind,
              // end
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
              ...(context.calcMenu && {section: sectionForMenu(context.calcMenu), menu: run.menuTitle}),
// end
              hasObject: !!context.object,
              editSnapshot: !!context.editor,
              selectedCell: !!context.cell,
              // modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
              selectedControl: !!context.control,
              ...(context.sceneView
                ? { sceneEditor: true, hasSingleSelection: context.sceneView.selected === 1 }
                : {}),
              // end
            };
          // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
          case 'lookup_reference': {
            // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
            if (delivery.kind==='source-setup') {
              const earlier=selectedTurns.map(t=>t.receipt?.kind==='source-guide' && t.receipt.provider ? t.receipt.provider : t.question);
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
              const guides=selectedTurns.flatMap(turn=>turn.receipt?.kind==='source-guide' ? [turn.receipt] : []);
              const guide=sourceSetupReference(question,earlier,delivery.sourceFields,guides,delivery.sourceEdit,delivery.answerField);
// end
              setupGuide=guide;
// end
              facts.lookup_reference=guide.text;
              return {title:'数据源管理 · 新建数据源工程',steps:[guide.text]};
            }
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
            // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
            // modified by jinlong.feng at 2026-11-26 接口问答按项取证
            const inquiry=delivery.guide?.inquiry;
            const display = !inquiry || inquiry.aspect==='demo' ? await displayConnection(delivery.guide?.symbol) : undefined;
            // end
            // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
            const menus=delivery.guide?.sections??[];
            const menuAlreadyCovered=menus.length>0 && replies.some(reply=>reply.source.guide?.sections?.some(section=>menus.includes(section)));
            const exampleFirst=!!delivery.guide?.symbol && (menuAlreadyCovered || delivery.exampleRequested===true &&
              selectedTurns.some(turn=>turn.guide?.symbol===delivery.guide?.symbol));
            // modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
            // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
            const reference = delivery.guide ? topicGuide(delivery.guide, display, exampleFirst) :
              readSkill(context.guideModule ?? context.kind, undefined, context.calcMenu);
            const guide = delivery.kind === 'concept' && !run.standaloneScript
              ? engineeringGuide(reference, delivery.guide, context.kind, question) : reference;
            // A single public diagnostic has already been resolved by the planner.
            // Keep its checks intact when composing a generic guide would lose evidence.
            verifiedDiagnostic = advice && context.kind === 'general' && guide !== reference &&
              outputs.length === 1 && !delivery.exampleRequested && !delivery.systemRoadmap &&
              !run.planContinuation && !delivery.guide?.symbol;
// end
            // end
            if (run.standaloneScript) {
              const host=run.standaloneScript.host;
              const cards=scriptContracts([host==='request' ? 'endResponse' : host,'global']);
              guide.steps=[...guide.steps,...cards.map(card=>[card.signature,card.usage].filter(Boolean).join('。'))];
              if (host==='request') guide.steps.push('运行计算 App 所在节点及 App 端口，POST /请求式脚本名称，普通账号走 Bearer 鉴权，JSON 请求体 RequestType 为 normal，每次用新的 RequestID，业务入参在 InParam，响应为序列化后的 OutParam。');
              if (host==='period') guide.steps.push('在周期性脚本属性选择固定周期并启用。发布或更新测试计算 App 后，通过目标实例核对同一变量在多个周期的值和观测时间。');
            }
// end
            // end
            // end
// end
// end

            // end

            // modified by jinlong.feng at 2026-11-26 接口问答按项取证
            facts.lookup_reference = [guide.title, ...guide.steps].join(inquiry?'\n\n':'\n');
            // end
            // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
            if (display?.connection) return {title:guide.title, localReference:'[[lookup_reference]]',
              guidance:'使用本轮取得的完整连接配置与脚本示例。'};
            // end
            return guide;
          }
          // end
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
          case 'find_objects': {
            if (delivery.kind==='variables' && context.kind==='alarm') {
              await center.require(token,context);
              const tags=await center.call(token,'/alarm/allTags',{guid:context.projectId});
              if (!Array.isArray(tags) || tags.some(row=>typeof row?.Name!=='string')) throw new HttpError(502,'报警词典清单未能完整回读。');
              const names:string[]=tags.map(row=>row.Name);
              facts.find_objects=names.length ? '报警数据词典共 '+names.length+' 个变量。\n\n'+names.map(n=>'- '+n).join('\n') : '当前报警工程的数据词典为空。';
              turnReceipt={kind:'variables',projectId:context.projectId,count:names.length,point:names.length===1 ? names[0] : undefined};
              return {total:names.length,localReference:'[[find_objects]]'};
            }
// end
            const items = await center.findObjects(token, context);
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            facts.find_objects = items.map((item) => item.name).join('、') || '当前范围未找到对象。';
            // end
            return {
              scope: 'current project',
              candidates: items.map((item, index) => ({
                ref: index + 1,
                kind: item.kind,
              })),
              limit: 12,
            };
          }
          case 'validate_candidate': {
            const type = context.kind === 'period' ? 'periods' : 'APIs';
            const listing = await center.call(token, '/calculation/projectJsonData', {
              projectId: context.projectId,
              type,
              groupId: '-1',
            });
            if (!Array.isArray(listing) || listing.filter((row) => row.GUID === context.object).length !== 1)
              throw missing();
            const obj = await center.call(token, '/calculation/scriptData', {
              type,
              projectId: context.projectId,
              scriptId: context.object,
            });
            const checked = await checkCandidate(center, token, context, obj.context);
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            facts.validate_candidate = [
              '已保存脚本 · 静态检查',
              ...(checked.issues.length ? checked.issues : ['已支持的检查项通过。']),
              '脚本执行结果需在目标实例验证。',
            ].join('\n');
            // end
            return { scope: 'static only', problems: checked.issues.length, executed: false };
          }
          case 'trace_refs': {
            // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
            if (context.kind === 'smart-client') {
              // modified by jinlong.feng at 2026-12-12 开发助手上线准备
              if (delivery.kind === 'variables') {
                const report = await projectVariableReport(center,token,context,
                  /未使用|没(?:有)?用到|未引用|没(?:有)?引用|未被使用|闲置/.test(question));
                facts.trace_refs = report.lines.join('\n');
                return {layer:'saved', variableCount:report.total, hasGaps:report.partial || report.hasMore,
                  localReference:'[[trace_refs]]'};
              }
              const result = await traceSmartClient(center, token, context, {question});
              // end
              for (const dependency of result.dependencies) dependencies.set(JSON.stringify(dependency), dependency);
              saveDependencies();
              facts.trace_refs = result.lines.join('\n');
              return {layer:'saved', resolvedBindings:result.bindings.length, hasGaps:result.gaps.length > 0,
                localReference:'[[trace_refs]]'};
            }
            // end
            const graph = await traceReferences(
              center,
              token,
              context,
              () => [],
              false,
              undefined,
              (dependency) => {
                dependencies.set(dependency.kind + ':' + dependency.projectId, dependency);
              },
            );
            store.db
              .prepare('UPDATE runs SET dependencies=? WHERE id=?')
              .run(JSON.stringify([...dependencies.values()]), id);
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            facts.trace_refs = [
              '已保存引用 · 证据 ' + graph.id,
              ...graph.trails.map((row) => row.path + '（' + row.status + '）'),
              ...graph.gaps,
            ].join('\n');
            // end
            return {
              id: graph.id,
              layer: graph.layer,
              resolvedPaths: graph.trails.length,
              hasGaps: !!graph.gaps.length,
            };
          }
          // modified by jinlong.feng at 2026-11-21 KF采样与报警事件联查
// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
          case 'read_alarm_events': {
            const saved=store.db.prepare('SELECT members,extras,focus FROM plan_handoffs WHERE plan=?').get(planId);
            const focus=saved ? JSON.parse(String(saved.focus)) : {};
            const members=saved ? [...JSON.parse(String(saved.members)), ...JSON.parse(String(saved.extras))] : [];
            const previous=selectedTurns.filter(t=>t.entry==='alarm').map(t=>t.projectId);
            const planAlarms=[...members,...(visibleGoal?.anchors??[]),...(visibleGoal?.origins??[])].filter(m=>m.kind==='alarm').map(m=>m.projectId);
            const projects=new Set<string>(context.kind==='alarm' ? [context.projectId] : previous.length ? previous : planAlarms);
            if (projects.size!==1) {
              facts[name]='请打开要查询的报警工程，或在方案中指定目标报警工程。';
              return {available:false};
            }
            const [projectId]=projects;
            const target:Context=context.kind==='alarm' ? context : {kind:'alarm',projectId,dirty:false,object:''};
            await center.require(token,target);
            retain(target);saveDependencies();
            const available=await center.runtimeAccess(token,target);
            const named=available.filter(a=>question.includes(a.name));
            const choice=named.length===1 ? named[0].appId : focus.app?.projectId===projectId ? focus.app.appId : undefined;
            const offset=process.env.KF_AGENT_SOURCE_UTC_OFFSET??'';
            try {
              const report=await readAppEvents(center,token,target,point,choice,signal,offset);
              for (const dependency of report.dependencies) retain(dependency);
              saveDependencies();
              if ((await center.identity(token))!==owner || !await canRead(store.run(owner,id))) throw new HttpError(403,'事件来源权限已变更。');
              const observed=eventJournal(store.db,owner,report);
              facts[name]=eventAnswer(report,offset,observed);
              turnReceipt={kind:observed.length ? 'app-events' : 'app-query',projectId,point:report.tag.name,app:report.target.name,
                count:observed.length,recovered:observed.some(r=>Boolean(r.recovery))};
              return {available:observed.length>0,localReference:'[[read_alarm_events]]'};
            } catch (error) {
              if (!(error instanceof HttpError) || error.status!==409) throw error;
              facts[name]=error.message;
              return {available:false,localReference:'[[read_alarm_events]]'};
            }
          }
          case 'read_alarm_samples': {
// end
            store.chat(owner, chat);
            const record = store.db.prepare('SELECT * FROM alarm_captures WHERE chat=?').get(chat);
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
            const batch=record && await accessChecker(token)(record) ? JSON.parse(String(record.batch)) as AlarmBatch : undefined;
            const alarmProject=context.kind==='alarm' ? context.projectId : selectedTurns.findLast(t=>t.entry==='alarm')?.projectId;
            const alarmDependencies:Context[]=batch ? JSON.parse(String(record!.dependencies)).filter((dep:Context)=>dep.kind==='alarm') : [];
            const matchesProject=!alarmProject || (batch?.ruleSnapshot ? batch.ruleSnapshot.projectId===alarmProject : alarmDependencies.some(dep=>dep.projectId===alarmProject));
            if (!batch || (point && batch.tag!==point) || !matchesProject) {
// end
              facts[name] =
                '本段对话暂无当前账号可读取的现场联查。可在二维编辑器单选实时报警窗，打开工程工具，选择“联查采样与报警”。';
              return { available: false };
            }
            for (const dep of JSON.parse(String(record.dependencies)))
              dependencies.set('app:' + dep.runtimeApp, dep);
            store.db
              .prepare('UPDATE runs SET dependencies=? WHERE id=?')
              .run(JSON.stringify([...dependencies.values()]), id);
            facts[name] = alarmLines(String(record.id), batch).join('\n');
            return {
              available: true,
              layer: 'paired collection monitor and visible alarm window',
              count: batch.samples.length,
              phases: [...new Set(batch.samples.map((s) => s.phase))],
              scope: 'most recent observation in this conversation; actual fields in local reference',
            };
          }
          // end
          case 'read_runtime': {
            // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
            if (context.kind === 'smart-client') {
              const sample = browserTab ? await askRuntimeBrowser(owner, id, browserTab, context, signal) : null;
              signal.throwIfAborted();
              // modified by jinlong.feng at 2026-12-12 开发助手上线准备
              const result = await inspectSmartClientRuntime(center, token, context, appTarget(question), sample?.browser, {question});
              // end
              // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
              for (const dependency of result.calculationDependencies)
                dependencies.set(JSON.stringify(dependency), dependency);
              // end
              for (const {appId, nodeId} of result.dependencies) {
                const dependency = {...context, runtimeApp:appId, runtimeNode:nodeId};
                dependencies.set(JSON.stringify(dependency), dependency);
              }
              saveDependencies();
              facts.read_runtime = result.lines.join('\n');
              return {published:Boolean(result.published), instances:result.apps.length,
                runtimeObservation:Boolean(result.observed), businessObservation:Boolean(result.observed?.business),
                localReference:'[[read_runtime]]'};
            }
            // end
            // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
            const sample =
              browserTab && context.kind === 'page' && context.control
                ? await askRuntimeBrowser(owner, id, browserTab, context, signal)
                : null;
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
            const selector=appTarget(question,undefined);
            const runtime = await center.runtime(token, context, sample?.browser, sample?.editor,selector);
// end

            run.runtime = runtime;
            if (runtime.apps.length) {
              for (const app of runtime.apps) {
                dependencies.set(
                  'app:' + app.appId,
                  Object.assign({ ...context }, { runtimeApp: app.appId, runtimeNode: app.nodeId }),
                );
              }
              store.db
                .prepare('UPDATE runs SET dependencies=? WHERE id=?')
                .run(JSON.stringify([...dependencies.values()]), id);
            }
            facts.read_runtime = runtime.targetIssue ?? [
              '只读运行核对 · ' + runtime.at + ' · 证据 ' + runtime.id,
              // modified by jinlong.feng at 2026-11-30 工程对象续问与验证
              'Center 发布目录 · ' + (runtime.publications.join('、') ||
                (runtime.publishedResourceVisible ? '已见该工程发布资源，未取得版本号' : '无可核实版本')),
              // end
              // modified by jinlong.feng at 2026-11-23 KF发布与运行页面版本核对
              ...runtime.apps.map(
                (app) =>
                  app.name +
                  ' · ' +
                  app.deployed +
                  ' · ' +
                  app.process +
                  (app.configuredVersion ? ' · App 配置的工程版本 ' + app.configuredVersion : ''),
              ),
              // end
              ...(runtime.screen?.lines || []),
              ...runtime.gaps,
            ].join('\n');
            return {
              observedAt: runtime.at,
              layer: runtime.screen?.sampleAt ? 'browser observed control' : 'node process',
              instances: runtime.apps.map((app) => ({ deployed: app.deployed, process: app.process })),
              businessObservation: !!runtime.screen?.sampleAt,
              // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
              // modified by jinlong.feng at 2026-11-23 KF发布与运行页面版本核对
              ...(runtime.screen && {
                controlComparison: runtime.screen.status,
                bindingCycle: runtime.screen.bindingCycle,
                installedFieldObserved: runtime.screen.installed != null,
                pageComparison: runtime.screen.pageComparison,
                artifactDigestVerified: false,
              }),
              // end
              // end
            };
            // end
          }
          case 'read_object':
            evidence = await run.read();
            // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
            if (evidence)
              facts.read_object = evidenceGuide(
                evidence,
                predecessor,
                JSON.stringify({ sections: ['facts', 'comparison'] }),
              );
            // end
            return projection(evidence);
        }
      },
      // end
      read: async () => {
        await center.identity(token);
        evidence = await center.evidence(token, context);
        if (evidence && !signal.aborted)
          store.event(id, {
            type: 'delta',
            text: '已读到当前对象的已保存配置。\n证据 ' + evidence.id + '\n',
          });
        return evidence;
      },
    };
    // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
    attemptedModel = run;
    // end
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    runModels.set(run,settings);
    grants.set(capability, run);
    // end
    // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
    const invokeModel = (native: string|null) => runOpenCode({
    // end
      // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
      entryKind: context.kind,
      // end
      home,
      chat,
      // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
      native,
      // end
      endpoint: privateBase + '/internal',
      capability,
      signal,
      onSession: (native) =>
        store.db.prepare('UPDATE chats SET native=?,native_home=? WHERE id=?').run(native, home, chat),
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
    }).catch(error=>{
      if (!signal.aborted && error instanceof HttpError && error.status===502 && run.lastRelayError) throw run.lastRelayError;
      throw error;
    });
// end

    // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
    // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
    let answer: string;
    const clarificationDraft = JSON.stringify({kind: 'clarify_goal', question: businessQuestion});
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    const main=primaryTool(delivery.kind,context.kind);
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
    if (advice && run.standaloneScript) {
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
      const spec=run.standaloneScript;
      if (spec.variables?.length) {
        if (!calcEntry) return {answer:'请在目标计算工程打开助手，以便按当前账号权限核对 '+spec.variables.map(restoreGoalText).join('、')+'。',evidence:null,source:{kind:'local',tools:[],basis:['user']}};
        await invokeQueryTool(run,'inspect_calc_config',{section:'globalVars'});
        if (variableIssue) return {answer:variableIssue,evidence:null,source:{kind:'local',tools:['inspect_calc_config'],basis:['inspect_calc_config']}};
      }
// end

      await invokeQueryTool(run,'lookup_reference',{});
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
      const materials={question:run.question,history:run.history,requirements:spec.items,host:spec.host,source:facts.lookup_reference,
        savedVariables:scriptVariables.map(({ref,type})=>({ref,type,...(spec.http && {testValue:probeValues(type)[0]}),syntax:'global['+JSON.stringify(ref)+']'}))};
// end

      const schema={...draftSchema,required:['drafts',...(spec.http ? ['call'] : [])],
        properties:{...draftSchema.properties,notes:{type:'string'},...(spec.http && {call:{type:'object',required:['name','input','expected'],
          properties:{name:{type:'string'},input:{type:'object',description:'直接传给脚本 InParam 的业务对象。传输层的 RequestType、RequestID、InParam 外包装由服务生成。'},expected:{type:'object',description:'脚本输出的 OutParam 对象，不能含额外响应包装。'},dynamic:{type:'boolean'}}}})}};
      const diagnostics:string[][]=[];
      const result=await completeScriptDelivery(spec,async feedback=>{
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
        if (feedback) run.progress?.revision('第 ' + run.draftVersion + ' 版退回重写', feedback.issues);
        run.draftVersion = (run.draftVersion ?? 0) + 1;
// end

// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        if (!feedback && spec.bodyOnly && spec.returnField && scriptVariables.length===1) {
          const field=spec.returnField;
          const access=/^[A-Za-z_$][\w$]*$/.test(field)?'.'+field:'['+JSON.stringify(field)+']';
          const code='OutParam'+access+' = global['+JSON.stringify(scriptVariables[0].ref)+'];\nendResponse(RequestID);';
          return JSON.stringify({drafts:[{host:'request',code}]});
        }
        // end
        run.exampleMessages=[
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
          {role:'system',content:'savedVariables 是本轮 KF 回读的指定工程变量，必须用提供的 global 访问式，不能新建同名变量或代入初值。'+
// end
            '为 KF 开发人员提供独立可测试示例。只输出 JSON 对象。按用户的全部要求交付。整个答复遵守 schema，包括 drafts 及要求时的 call。面向开发人员的操作或验证在正文校验完成后另行撰写。'+
            '用户未指定业务时选择满足演示目的的最简可观察操作，只用它真正需要的变量。不要增加与业务无关的报警、计数或工程配置。需要新建内存变量时提供有意义的名称、类型、初值及用途，在 code 中按列表次序用 global["@variable:new1"] 访问；示例不冒充工程内已存在的变量。周期示例填写 periodSetting，并直接执行计算。内存数字本身就是数值。例如三变量依次是两个输入和一个输出时，直接用 global[\"@variable:new3\"]=global[\"@variable:new1\"]-global[\"@variable:new2\"]（运算符按用户任务）。不要访问 .value，不要把新变量的显示名称提前写入 code。请求式编辑器中只填函数体，KF 注入 InParam 对象（直接读取其属性）、OutParam 和 RequestID，只给 OutParam 的字段赋值，最后 endResponse(RequestID)。示例的请求与回包本身已经可观测，无业务需要无需附加变量。'+
            'http 为 true 时提供 call:{name,input,expected}，input 与 expected 是与实际代码一致的 JSON 对象，服务会生成 POST 请求与预期响应。示例优先用可复算的确定性输入输出。只有用户要求时间等非确定性响应时设 call.dynamic:true 并说明变化字段。notes 不再重复请求。测试步骤写清在哪个测试 App 观察什么和判据。不得声称已保存或已实测。若有 correction，逐条按报错修改，保留已正确的项。'},
          {role:'user',content:JSON.stringify({...materials,http:spec.http,schema,correction:feedback})}];
        if (feedback) diagnostics.push(feedback.issues);
        return invokeModel(null);
      },async packet=>{
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        usedScriptVariables.clear();
// end
        const observation=await invokeQueryTool(run,'check_script_drafts',{drafts:packet.drafts,...(packet.memoryVariables && {memoryVariables:packet.memoryVariables})}) as
          {status:string;diagnostics?:{errors:string[]}[]};
        // modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        if (observation.status==='checked' && scriptVariables.length) {
          if (scriptVariables.some(v=>!usedScriptVariables.has(v.ref))) return {body:'',errors:['必须通过本轮回读的引用访问每个指定变量，不能用初值或新建同名变量替代。']};
          if (spec.returnField && scriptVariables.length===1) {
            const displayed=deliveredRequestBody(facts.check_script_drafts??'');
            if (!displayed) return {body:'',errors:['未取得可执行的请求式正文。']};
            try {returnChecks=await verifyVariableReturn(displayed,scriptVariables[0],spec.returnField);}
            catch(error) {return {body:'',errors:[String(error)]};}
          }
        }

// end
        if (observation.status==='checked' && spec.host==='customFunction' && /[0-9]/u.test(question)) {
          const draft=packet.drafts[0],parameters=draft.definition?.parameters;
          const sample=await planningJson(settings!,signal,'提取本轮明确要求代入此函数的实参，按 parameters 顺序填写，只输出 {"cases":[[数值,...]]}；数字边界、业务系数等不是用户要求计算的例子。没有需要求结果的实参则返回空数组。',{question,parameters});
          if (Array.isArray(sample.cases) && sample.cases.length && Array.isArray(parameters)) {
            const displayed=facts.check_script_drafts?.match(/`{3}(?:js|javascript)\s*\n([\s\S]*?)\n`{3}/iu)?.[1];
            if (!displayed) return {body:'',errors:['缺少样例对应的最终展示正文。']};
            try {
              const output=await calculateFunctionCases(displayed,parameters,sample.cases);
              return {body:facts.check_script_drafts+'\n\n**按本轮入参在隔离环境执行**\n'+output,errors:[]};
            } catch {return {body:'',errors:['给出的函数正文不能使用本轮样例参数得到标量结果，请修订。']};}
          }
        }
        // end
        return {body:facts.check_script_drafts??'',errors:observation.status==='checked' && facts.check_script_drafts ? [] :
          observation.diagnostics?.flatMap(item=>item.errors)??['未取得通过静态检查的正文。']};
      },async (candidate,allowNotesRepair)=>{
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        if (spec.bodyOnly && spec.returnField && returnChecks)
          return {bodyMatches:true,covered:spec.items.map(()=>true),issues:[]};

// end
        // modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
        const verdict = await track('复核第 ' + run.draftVersion + ' 版脚本的交付内容', () =>
          planningJson(settings!, signal, exampleReviewInstruction, {...materials,answer:candidate,allowNotesRepair}));
// end
        return verdict??{};
      },async (body,call,issues)=>{
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
        if (issues?.length) run.progress?.revision('第 ' + run.draftVersion + ' 版仅修订说明', issues);
// end

        const result=await planningJson(settings!,signal,
          '你正在完成 KF 用户要求的配套操作。checkedBody 和 call 是将要原样展示给用户的已核对成品。围绕这份真实正文写简明中文，最多一小段或几个必要步骤，仅返回 {"notes":"..."}。'+
          '如果成品本身已经覆盖问题，可以返回空 notes。使用成品里看得见的变量名、间隔和菜单；不要增加代码或复述整个 HTTP 报文，不要提工具字段、原始草稿或占位绑定。'+
          '若要求验证，说明保存、启用并发布到测试计算 App 后，从哪里观察、连续观察什么、用什么结果判定。已有隔离执行回包与目标 App 实测要区分。只写本题需要的操作，删除会引入歧义的额外试验。'+
          '若有 issues，逐条解决它们再返回给用户。',{...materials,checkedBody:body,call,issues});
        return typeof result?.notes==='string' ? result.notes.trim().slice(0,10000) : '';
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
      },spec.http?scriptVariables.map(v=>({...v,initial:probeValues(v.type)[0]})):[]);
// end
      return {answer:result.answer,evidence:null,source:{kind:result.complete?'model-facts':'system',model:settings!.model,
        // modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
        tools:Object.keys(run.observations),basis:['user',...Object.keys(run.observations)],check:returnChecks?'verified-reference':'model-review',
        ...(returnChecks && {variableSamples:returnChecks}),

// end

        deliveryReview:{items:spec.items,host:spec.host,complete:result.complete,corrections:diagnostics},continuity:result.answer.slice(0,1600)}};
    }
    let reviewedInterface=false;
// end
    async function findScriptInterface() {
      if (reviewedInterface) return;
      reviewedInterface=true;
      const history=selectedTurns.map(turn=>modelText(turn.question));
      try { return await lookupAdviceTopic(run.question,history,delivery.guide,settings!,signal); }
      catch { signal.throwIfAborted(); }
    }
    // modified by jinlong.feng at 2026-11-26 接口问答按项取证
    if (advice && !delivery.guide?.inquiry && delivery.exampleRequested && (!delivery.guide?.symbol ||
        runtimeReference('calculation',{symbol:delivery.guide.symbol}).state!=='contract')) {
    // end
      const topic=await findScriptInterface();
      if (topic) delivery.guide={...delivery.guide,...topic,
        sections:[...new Set([...(delivery.guide?.sections??[]),...(topic.sections??[])])]};
    }
    // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    if (delivery.guide && advice) {
      await invokeQueryTool(run,'lookup_reference',{});
      // modified by jinlong.feng at 2026-11-26 接口问答按项取证
      // modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      if ((delivery.guide.inquiry || verifiedDiagnostic) && facts.lookup_reference)
      // end
        return {answer:facts.lookup_reference,evidence:null,source:{kind:'model-facts',model:settings!.model,
          tools:['lookup_reference'],basis:['lookup_reference'],check:'verified-reference',object:delivery.guide.symbol}};
      // end
      answer=await invokeModel(null);
    } else if (main) {
// end
      if (!canUseTool(run,main)) {
        return {answer:'当前入口无法回读所问对象。请打开对应工程，保留本段对话后再核对。',evidence:null,
          source:{kind:'local',delivery:delivery.kind,tools:[],basis:[]}};
      }
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      const args=context.kind==='smart-client' && (main==='trace_refs' || main==='read_runtime') ? {} :
        delivery.kind==='collection-point' ? readSetupQuery({view:'point',...(point && {tag:point})}) :
      // end
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
        delivery.kind==='point-value' && point ? {tag:point} :
        delivery.kind==='alarm-rule' ? readRuleQuery(point ? {tag:point} : {}) : {};
// end

      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      if (delivery.kind==='collection-point' && !point && main==='inspect_collection_setup') {
      // end
        return {answer:'请提供要核对设备和寄存器的完整点名。',evidence:null,source:{kind:'local',tools:[],basis:[]}};
      }
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      await invokeQueryTool(run,main,args);
      if (delivery.kind==='source-setup') {
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
        const setupProvider=setupGuide?.provider;
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
        const fields=setupGuide?.sourceFields;
        const receipt:Receipt|undefined=setupProvider || fields && Object.keys(fields).length ? {
          kind:'source-guide',projectId:context.projectId,provider:setupProvider,sourceFields:fields
        } : undefined;
// end
// end
        return {answer:facts.lookup_reference!,evidence:null,source:{kind:'local',model:settings!.model,tools:[main],basis:[main],
          ...(receipt && {receipt,object:setupProvider}),continuity:setupProvider ? '正在说明 '+setupProvider+' 数据源工程的创建步骤。' : facts.lookup_reference}};
      }
// end

      answer=JSON.stringify({kind:'facts',tools:[main]});
// end
    } else if (replyScope === 'variables' || replyScope === 'request-call' || replyScope === 'request-whitelist') {
// end
      await invokeQueryTool(run, 'inspect_calc_config', {section: replyScope === 'variables' ? 'globalVars' : 'APIs'});
// end
      answer = JSON.stringify({kind: 'facts', tools: ['inspect_calc_config']});
    } else if (replyScope === 'uptime-window' && !run.requiredTool) {
      await invokeQueryTool(run, 'clarify_calculation_contract', {scope:'current', missing:['uptimeWindow']});
      answer = '[[clarify_calculation_contract]]';
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
    } else if (delivery.kind==='script' && !run.requiredTool && clarificationQuestion(clarificationDraft) &&
// end
        !/@(?:variable|source|point|function|unresolved):/.test(businessQuestion!)) {
      answer = clarificationDraft;
    } else {
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
      answer=await invokeModel(legacyHistory && !inaccessible && chatRecord.native_home===home ? chatRecord.native as string|null : null);
// end

    }
    // end
    // A provider can cite a tool before actually emitting its call. Give it one chance
    // to supply real arguments under the existing tool and request budgets.
    let decision;
    try {
      decision = JSON.parse(answer.trim());
    } catch {
      /* natural-language answer */
    }
    if (decision?.kind === 'facts' && Array.isArray(decision.tools)) {
      const missing = decision.tools.find((key: unknown) => isQueryTool(key) && canUseTool(run, key));
      if (missing && run.requests <= 3) {
        run.requiredTool = missing;
        const saved = store.chat(owner, chat);
        answer = await invokeModel(saved.native_home === home ? (saved.native as string | null) : null);
        if (!Object.hasOwn(run.observations, missing))
          throw new HttpError(422, '本轮未取得所引用工具的实际结果，请重试。');
      }
    }
    // end
    signal.throwIfAborted();
    if (!(await accessChecker(token)(store.run(owner, id)))) throw new HttpError(403, '工程权限已变更');
    // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
    // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
    if(bridge){
      const next=bridge.confirmed?'check_script_drafts':'review_solution_script';
      if(!run.observations[next] && canUseTool(run,next) && run.requests<5){
        run.requiredTool=next;
        const saved=store.chat(owner,chat);
        answer=await invokeModel(saved.native_home===home ? saved.native as string|null:null);
      }
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
      const lastReview=run.observations.review_solution_script as {status?:string;reason?:string;diagnostics?:string[]}|undefined;
      if(lastReview?.status==='conflict'||lastReview?.status==='revise')throw new HttpError(422,lastReview.reason||lastReview.diagnostics?.join('；')||'清单未通过工程核对。');
      if(!run.observations[next])throw new HttpError(422,'尚未取得清单或脚本核对结果。');
      // end
// end
    }
// end
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    if (delivery.kind==='script' && !bridge && !facts.check_script_drafts && ['calculation','request','period'].includes(context.kind) &&
// end

        hasUncheckedScript(answer, question, replyScope)) {
      if (!run.observations.inspect_script_environment) await invokeQueryTool(run, 'inspect_script_environment', {});
      run.pendingScriptDraft = answer.slice(0, 32000);
      run.requiredTool = 'check_script_drafts';
      const saved = store.chat(owner, chat);
      answer = await invokeModel(saved.native_home === home ? saved.native as string | null : null);
      if (!run.observations.check_script_drafts) throw new HttpError(422, '本轮脚本尚未提交静态检查，请重试。');
    }
    const rejected=()=> (run.observations.check_script_drafts as {status?:string}|undefined)?.status==='revise';
// end
    if(rejected() && canUseTool(run,'check_script_drafts') && run.requests<7){
      // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
      const diagnostics=(run.observations.check_script_drafts as {diagnostics?:{errors:string[]}[]}).diagnostics;
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
      run.progress?.revision('第 ' + run.draftVersion + ' 版退回重写', diagnostics?.flatMap(item => item.errors) ?? []);
// end
      const missingContract=diagnostics?.some(item=>item.errors.some(error=>
        /未找到声明|本地声明或 KC 登记|脚本入口参数数量|需要接收结果的数组|参需要回调函数/.test(error)));
      if (missingContract && canUseTool(run,'lookup_calc_runtime')) {
        const topic=await findScriptInterface();
        if (topic?.symbol) await invokeQueryTool(run,'lookup_calc_runtime',{symbol:topic.symbol});
      }
      // end
      run.requiredTool='check_script_drafts';
      const saved=store.chat(owner,chat);
      answer=await invokeModel(saved.native_home===home ? saved.native as string|null:null);
    }
    if(rejected())throw new HttpError(422,'JS 候选仍有校验错误：'+(run.observations.check_script_drafts as any).diagnostics.flatMap(d=>d.errors).slice(0,5).join('；'));
    if (!(await accessChecker(token)(store.run(owner,id)))) throw new HttpError(403,'工程权限已变更。');
// modified by jinlong.feng at 2026-11-23 KF意图澄清与续问
    // A model can ask for the goal without reading a project. If it made a factual
    // claim about a script list without any lookup, ground the review in that list.
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
// modified by jinlong.feng at 2026-11-23 KF方案级业务总览
    // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
    let requiredFact: 'get_context' | 'explain_selected_script' | 'inspect_project_overview' | 'inspect_solution_overview' | 'prepare_solution_script' | 'review_solution_script' | 'lookup_reference' | undefined;
    if (facts.lookup_reference && exampleFamily(delivery.guide?.symbol)) requiredFact = 'lookup_reference';
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
    if (outputs.length>1 && advice && facts.lookup_reference && (delivery.guide?.section || delivery.guide?.sections?.length))
      requiredFact='lookup_reference';
    // end
    // end
// end
// end
// end
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    if (legacyHistory && !clarificationQuestion(answer) && Object.keys(run.observations).every
// end
(key => key === 'get_context' || key === 'lookup_reference') && context.kind === 'calculation' && run.calcSection &&
        ['periods','APIs','conditions','functions','systemScripts','dataChanges'].includes(run.calcSection)) {
      const menuEvidence = await center.calcConfiguration(token, context, {}, undefined, question);
      const config = menuEvidence.calcConfig!;
      // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
      // Only expose unsolicited lookup evidence for an actual named-object match.
      // Unrelated list rows otherwise displace a business decision in answer review.
      if (config.exactNameMatches || run.observations.get_context) {
        setupEvidence = menuEvidence;
        const header = '当前菜单 · ' + run.menuTitle;
        facts.get_context = [header, evidenceGuide(menuEvidence, undefined, JSON.stringify({sections:['facts']}))].join('\n');
        run.observations.get_context = {menu: run.menuTitle, section: config.section, saved: config.total,
          exactNameMatches: config.exactNameMatches, layer: 'saved', localReference: '[[get_context]]'};
        if (config.exactNameMatches) requiredFact = 'get_context';
      }
      // end
    }
// end
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
    if (facts.explain_selected_script && !facts.check_script_drafts &&
        Object.keys(run.observations).every(key=>['explain_selected_script','get_context','read_object','inspect_calc_config','lookup_reference'].includes(key))) requiredFact='explain_selected_script';
// end
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
    // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
    if(replyScope === 'project-overview' && facts.inspect_project_overview && !facts.check_script_drafts && !facts.explain_selected_script) requiredFact='inspect_project_overview';
    // end
// end
// modified by jinlong.feng at 2026-11-23 KF方案级业务总览
    // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
    if((!replyScope || replyScope === 'solution-overview') && facts.inspect_solution_overview && !facts.check_script_drafts) requiredFact='inspect_solution_overview';
    // end
// end
// modified by jinlong.feng at 2026-11-23 KF方案计算脚本衔接
    if(facts.review_solution_script)requiredFact='review_solution_script';
    else if(facts.prepare_solution_script&&!facts.check_script_drafts)requiredFact='prepare_solution_script';
// end
    // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
    const resolveReply = (draft: string) => resolveModelAnswer(
      draft,
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
      legacyHistory ? {...historicalFacts,...facts} : facts,
// end

      settings.model,
      Object.keys(run.observations),
      run.history.length>0,
      (draft, options, repair) => reviewModelDraft(run, draft, options, repair, settings),
// modified by jinlong.feng at 2026-11-23 KF计算菜单对话依据
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
      // modified by jinlong.feng at 2026-11-26 方案分支续问复核
      // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
      requiredFact,{kind:delivery.kind,entry:context.kind,referenceOnly:advice,systemRoadmap:delivery.systemRoadmap,
        planContinuation:run.planContinuation,
        ...(advice && delivery.guide?.module === 'smart-client' && {referenceBasis:'lookup_reference'})},
      // end
      // end
      // end
// end
// end

// end

    );
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
    let result = await resolveReply(answer).catch(async error=>{
      if (error instanceof HttpError && error.status===422 && run.referenceOnly &&
          (delivery.exampleRequested || /\x60\x60\x60(?:js|javascript)\b/i.test(answer))) {
        const topic=await findScriptInterface();
        if (topic && topic.symbol!==delivery.guide?.symbol) {
          delivery.guide=topic;
          run.refreshGuide=true;
          try { await invokeQueryTool(run,'lookup_reference',{}); }
          finally { run.refreshGuide=false; }
          requiredFact='lookup_reference';
          answer=await invokeModel(null);
          return resolveReply(answer);
        }
      }
      // end
      // modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      if (error instanceof HttpError && error.status===422 && delivery.kind==='concept' && !delivery.exampleRequested && facts.lookup_reference) {
        const intent=await planningJson(settings!,signal,'依据本轮原话核对这份公开操作指引是否直接回答所问。只问数采设备、寄存器、点表或工程量换算的一般配置顺序时可选。若要已有工程配置、脚本、运行值、其他模块或当前指引无法回答的局部问题，一律为 false。返回 {"covered":true或false}。',{question,guide:readSkill('collection').steps});
        if (intent.covered===true) {
          delivery.guide={module:'collection'};run.refreshGuide=true;
          try {await invokeQueryTool(run,'lookup_reference',{});} finally {run.refreshGuide=false;}
          return {answer:facts.lookup_reference,guidance:undefined,source:{kind:'model-facts' as const,model:settings!.model,tools:Object.keys(run.observations),basis:['lookup_reference'],check:'verified-reference' as const}};
        }
      }
      // end
      const guide=delivery.guide;
      if (!(error instanceof HttpError) || error.status!==422 || !run.referenceOnly || !guide ||
          !facts.lookup_reference || !(guide.section || guide.sections?.length || guide.symbol)) throw error;
      // Return only the public, topic-specific material actually read in this turn.
      return {answer:facts.lookup_reference,guidance:undefined,source:{kind:'model-facts' as const,model:settings!.model,
        tools:Object.keys(run.observations),basis:['lookup_reference'],check:'verified-reference' as const}};
    });
// end
// end
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
    if (advice && delivery.exampleRequested && !/`{3}(?:js|javascript)\b/i.test(result.answer)) {
      const checked=facts.lookup_reference;
      if (checked && /`{3}(?:js|javascript)\b/i.test(checked)) {
        result={answer:checked,guidance:undefined,source:{kind:'model-facts',model:settings!.model,
          tools:Object.keys(run.observations),basis:['lookup_reference'],check:'verified-reference'}};
      } else {
        // modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
result={answer:'这项调用示例尚未通过核对。'+(delivery.guide?.symbol ? '已查到 '+delivery.guide.symbol+' 的接口说明，仍缺少能验证实参和结果用法的示例。' : '还需确定调用的接口和实参约定。'),
          guidance:undefined,source:{kind:'system' as const,model:settings!.model,tools:Object.keys(run.observations),basis:['lookup_reference']}};
// end
      }
    }
    // end
    if (knownUptime && !bridge && (replyScope === 'script' || replyScope === 'resume-script') &&
        asksUptimeWindow(result.answer) && !facts.check_script_drafts) {
      if (!run.observations.inspect_script_environment) await invokeQueryTool(run, 'inspect_script_environment', {});
      run.history.push({role: 'system', content: '刚才的追问重复了客户已确定的计时范围。继续已选业务和已回读的变量；能编写时提交完整脚本。只在必要目标缺失时指出具体缺项。'});
      const saved = store.chat(owner, chat);
      answer = await invokeModel(saved.native_home === home ? saved.native as string | null : null);
      result = await resolveReply(answer);
      if (asksUptimeWindow(result.answer) && !facts.check_script_drafts)
        throw new HttpError(422, '已记住计时口径“' + knownUptime.quote + '”。本轮未取得通过检查的脚本。');
    }
    // end
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    if(queryState) result.source.queryState=queryState;
// end
    if (collectionFact) result.source.collectionFact = collectionFact;
// end
    result.source.delivery=delivery.kind;
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
    if (priorRequirements) result.source.planningHistory = priorRequirements;
    // end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    if (delivery.kind==='alarm-rule' && relatedBackground && turnReceipt?.kind==='configuration') {
      result.answer=(await ruleRequirements(relatedBackground,question,[turnReceipt.point||''],settings!,signal,modelText))+result.answer;
    }
    if (turnReceipt) result.source.receipt=turnReceipt;
// end
    if (result.source.basis?.includes('check_script_drafts') && calcEntry)
      result.source.receipt={kind:'draft',projectId:context.projectId};
    if (proposedMemoryContinuity && result.source.basis?.includes('check_script_drafts'))
// end
      result.source.continuity = proposedMemoryContinuity;
// end
    signal.throwIfAborted();
    if ((await center.identity(token)) !== owner || !(await accessChecker(token)(store.run(owner, id))))
      throw new HttpError(403, '工程权限已变更');
    // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
    // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    result.source.object=point ?? turnReceipt?.point ?? (context.object || undefined);
    return {answer:result.answer,source:result.source,guidance:result.guidance,
      evidence:facts.explain_selected_script ? evidence : (setupEvidence ?? pointEvidence ?? evidence ?? inventory)};
    }
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    const standaloneDecision:TurnDecision|undefined=standalone ? {kind:'concept',usesSelection:false,turns:[],scriptDelivery:standalone,guide:{module:'calculation',
      sections:[({period:'periods',request:'APIs',system:'systemScripts',condition:'conditions',dataChange:'dataChanges',customFunction:'functions'} as const)[standalone.host]]}} : undefined;
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    const parts = onlyShared ? [] : delivery.parts ?? [{question:ordinaryQuestion,decision:standaloneDecision??delivery}];
// end
// end

// end
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
    let replies:PartResult[]=[];
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// end
    const answerRoutes=new Map<PartResult,{target:Context;decision:TurnDecision}>();
// end

    for (const part of parts) {
      attemptedModel=undefined;
      let reply:PartResult;
      let target=context;
      const decision={...part.decision};
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
// modified by jinlong.feng at 2026-11-27 调用续问按本轮交付
      if (priorRequestBody && !decision.project && ['concept','focused','script','saved-config'].includes(decision.kind) &&
          ['calculation','period','request'].includes(context.kind)) {
        await center.require(token,context);
        const callAnswer=await priorCallAnswer(modelText(part.question),turnHistory.slice(-2).map(t=>modelText(t.question)),
          // modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
          priorRequestBody,priorRequestSample,(instruction,input)=>planningJson(settings!,signal,instruction,JSON.parse(modelText(JSON.stringify(input))))).catch(error=>{
            signal.throwIfAborted();
            if(error instanceof HttpError && [401,403].includes(error.status))throw error;
            return undefined;
          });
// end
        if (callAnswer) {
          replies.push({answer:restoreGoalText(callAnswer),evidence:null,source:{kind:'model-text',model:settings!.model,delivery:'concept',projectId:context.projectId,
            question:part.question,basis:['user','history:check_script_drafts'],tools:[]}});
          continue;
        }
      }
      // end
      // end
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
      if (decision.scriptDelivery && ['calculation','period','request'].includes(context.kind)) {
        const q=restoreGoalText(part.question);
        const mentioned=[...new Set([...(q.match(/\$[A-Za-z_][A-Za-z0-9_]*/g)??[]),
          ...(modelText(q).match(/@variable:[a-z0-9]+/g)??[]).map(restoreGoalText),...(decision.scriptDelivery.variables??[]).map(restoreGoalText)])];
        if (mentioned.length) {
          // Bind every path to the same source words, including the ordinary-intent fallback.
          const packet=await planningJson(settings!,signal,'按当前用户原话判断已点名的词典变量。返回 {existing:[候选编号],directReturn:boolean,field:string,extraQuote:string,httpQuote:string}。候选中只选本轮要访问的已存工程变量；要求新建或独立示例的假名不选。只要求单个现值原样回包才令 directReturn 为真，有运算、分支或多字段均为假。field 是响应字段；未指定时沿用用户称呼去掉美元符号。只请求脚本正文则 extraQuote 为空。仅当用户明确要求解释、设置或验收步骤时 extraQuote 填该额外要求的逐字子句，业务逻辑与回包目标本身不是额外交付。httpQuote 仅摘录明确要配套调用的子句，否则空串。',{question:modelText(q),host:decision.scriptDelivery.host,candidates:mentioned.map((v,i)=>({id:i+1,mention:modelText(v)}))});
          if (!Array.isArray(packet.existing)) throw Error('未能核对脚本中点名的工程变量。');
          const variables=mentioned.filter((_,i)=>packet.existing.includes(i+1));
          const http=typeof packet.httpQuote==='string' && !!packet.httpQuote.trim() && modelText(q).includes(packet.httpQuote);
          const field=typeof packet.field==='string' && /^[\p{L}_$][\p{L}\p{N}_$]{0,79}$/u.test(packet.field) && !['constructor','prototype','__proto__'].includes(packet.field)?packet.field:undefined;
          decision.scriptDelivery={...decision.scriptDelivery,variables,bodyOnly:!http && !(typeof packet.extraQuote==='string' && packet.extraQuote.trim() && modelText(q).includes(packet.extraQuote)),http,
            returnField:decision.scriptDelivery.host==='request' && packet.directReturn===true && variables.length===1?field:undefined};
        }
      }
// end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      // Creating a task is a separate, explicit decision from discussing a plan.
      if (decision.kind==='plan-guide' && planTask?.action==='start' && !outputs.some(o=>o.implementation && (!delivery.parts || o.quote===modelText(part.question))))
        decision.kind='plan-design';
      pendingDelivery=decision;
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      if (decision.project) {
        const project=decision.project;
        const matches=await visibleProjects(center,token,project.kind,new Set([project.name]));
        if (matches.length!==1) {
          replies.push({answer:matches.length ? '有多个可见的同名工程，请提供工程标识。' :
            '可见工程中未查到「'+project.name+'」，请核对工程名或标识。',evidence:null,
            source:{kind:'local',question:part.question,delivery:decision.kind,tools:['visibleProjects'],basis:['visibleProjects']}});
          continue;
        }
        const located=matches[0].context;
        if (located.projectId!==context.projectId) target=located;
        await center.require(token,target);
        dependencies.set(JSON.stringify(target),target);
        store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
      } else if ((decision.kind==='concept' || decision.kind==='focused') && decision.usesSelection===false &&
          !(decision.scriptDelivery?.variables?.length && ['calculation','period','request'].includes(context.kind))) {
// end
        target={kind:'general',projectId:'',object:'',dirty:false};
      }
// end
      const prior=part.fromPart && replies[part.fromPart-1]?.source.receipt;
      if (prior && !decision.point && prior.projectId===context.projectId) decision.point=prior.point;
      // Follow an explicit reference to a prior accessible project when the current editor cannot host the query.
      const main=primaryTool(decision.kind,context.kind);
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      if (!decision.project && main && !supportedTool(main,target.kind)) {
// end
        const eligible=relevantTurns(decision,turnHistory).filter(turn=>supportedTool(main,turn.entry));
        const candidates=new Map(eligible.map(turn=>[turn.projectId,turn]));
        if (candidates.size===1) {
          const previous=[...candidates.values()][0];
          target={kind:previous.entry,projectId:previous.projectId,object:'',dirty:false};
          await center.require(token,target);
          dependencies.set(JSON.stringify(target),target);
          store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
        }
      }
      // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
      try {reply=await answerPart(decision,part.question,target,prior || undefined);}
      // end
      catch(error) {
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
        // Authorization and infrastructure errors remain terminal. A rejected deliverable can be repaired at the exit.
        if (!(error instanceof HttpError) || [401,403].includes(error.status) || signal.aborted ||
          (parts.length===1 && ![422,502].includes(error.status) && !primaryTool(part.decision.kind,context.kind))) throw error;
// end
        reply={answer:error.message,evidence:null,source:{kind:'system',tools:Object.keys(attemptedModel?.observations??{}),basis:[]}};
      }
      Object.assign(reply.source,{delivery:decision.kind,question:part.question,projectId:reply.source.receipt?.projectId??target.projectId});
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      reply.source.answerEntry=target.kind;
      if (decision.guide) reply.source.guide=decision.guide;
// end
      reply.source.object ??= decision.point ?? reply.source.receipt?.point;
      reply.source.contextTurns=decision.turns;
      reply.source.trace=attemptedModel?.trace ?? (reply.source.tools??[]).map(tool=>({tool,outcome:'returned'}));
      if (reply.evidence) reply.source.evidenceId=reply.evidence.id;
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
      answerRoutes.set(reply,{target,decision});
// end

      replies.push(reply);
    }
    signal.throwIfAborted();
    if ((await center.identity(token))!==owner || !await canRead(store.run(owner,id))) throw new HttpError(403,'工程或实例权限已变化。');
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    const publications=new Map<PartResult,Prepared>();
    const snapshots=new Map<PartResult,Workspace>();
    let upcomingWorkspace:Workspace|undefined;
// end

    for (const output of sharedOutputs) {
      const requested=output.workspace!;
      const words=restoreGoalText(output.quote);
      const reply:PartResult={answer:'',evidence:null,source:{kind:'local',workspaceAction:requested.action,question:words,tools:[],basis:['user']}};
      try {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        const initial=await loadWorkspace();
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        const availableWorkspace=upcomingWorkspace??initial;
        let ws=availableWorkspace;
        if(requested.action==='read'){
          const scope=await planningJson(settings,signal,'仅根据本轮问题确定背景读取范围。返回 {"whole":true或false,"sections":["goal|conditions|scope|route|acceptance|pending"],"subjects":["所问任务或对象的连续原话"]}。总览、全部决定或整体回顾可读全案；其余只读相关栏目和明确主题。各栏目用独立英文键。',{question:words});
          if(scope.whole!==true){
            const sections=Array.isArray(scope.sections)?scope.sections.filter((v:any)=>['goal','conditions','scope','route','pending','acceptance'].includes(v)):requested.sections;
            const subjects=Array.isArray(scope.subjects)?scope.subjects.filter((v:any)=>typeof v==='string' && v.trim() && words.includes(v)):[];
            ws=selectBackground(ws,{question:words,sections,subjects});
          }
        }
// end

        snapshots.set(reply,ws);
// end
        if (initial.versions.sequence!==baseWorkspace.sequence || initial.versions.description!==baseWorkspace.description)
          throw new HttpError(409,'方案刚被修改，请先重新查看当前版本。');

// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
        const recentFacts=turnHistory.flatMap(t=>t.workspaceAction==='discuss' && t.planningContext?[t.planningContext]:[]);
        // modified by jinlong.feng at 2026-12-01 二维选区属性问答
        const prepared=await prepareWorkspace(requested,words,ws,{settings,signal,center,token,context,recentFacts,propertyPanel,
        // end
          recent:turnHistory.flatMap(t=>t.workspaceAction==='discuss' && t.planningContext?[t.planningContext]:
            t.delivery==='plan-design' || t.delivery==='plan-guide'?[t.question]:[]).slice(-8),technicalHistory,adjacentDraft:shownDraft,projectText:modelText,restore:restoreGoalText});
        // end
        for (const dep of prepared.dependencies) dependencies.set(JSON.stringify(dep),dep);
        reply.answer=prepared.answer || '';
        if (prepared.planningContext!==undefined) reply.source.planningContext=prepared.planningContext;
        if (['discuss','draft','revise','node-example'].includes(requested.action)) Object.assign(reply.source,{kind:'model-text',model:settings.model});
        reply.source.tools=prepared.tools;
        reply.source.basis=prepared.tools;
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        publications.set(reply,prepared);
        if(prepared.operation)upcomingWorkspace=afterDecision(ws,prepared.operation,chat,context,prepared.dependencies);
// end

      } catch (error) {
        signal.throwIfAborted();
        reply.answer='这项方案操作未完成。'+(error instanceof Error ? error.message : '请重试。');
        reply.source.kind='system';
      }
      replies.push(reply);
    }
    if (sharedOutputs.length) {
      store.db.prepare('UPDATE runs SET dependencies=? WHERE id=?').run(JSON.stringify([...dependencies.values()]),id);
      if (!await accessChecker(token)(store.run(owner,id))) throw new HttpError(403,'方案引用权限已变化。');
    }
    if (sharedOutputs.length>0) replies.sort((a,b)=>question.indexOf(a.source.question||'')-question.indexOf(b.source.question||''));
// end
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
    if(!context.dirty && !publications.size && replies.length && replies.every(r=>
      !r.commit && !r.guidance && !r.source.workspaceAction && !r.source.deliveryReview &&
      (!r.source.projectId || r.source.projectId===context.projectId) &&
      (r.source.collectionFact || r.source.queryState || r.source.kind==='system' ||
        (r.evidence && !r.evidence.solutionScript && !r.source.tools?.includes('check_script_drafts'))))) {
      replies.forEach((r,i)=>dialogueEvidence(r.source,r.evidence,r.source.question??question,true,id+':'+i));
      if ([...dialogueGroups.values()].some(g=>g.fresh)){
        const reads=new Set(replies.flatMap(r=>(r.source.tools??[]).map(tool=>tool+'|'+(r.source.object??''))));
        let result=await continueDialogue();
        // Continue within the same authorized turn when a second source is needed. Never replay a write.
        for(let extra=0;!result && requestedRead && extra<2;extra++){
          const next:TurnDecision=requestedRead;
          const tool=primaryTool(next.kind,context.kind);
          const key=tool+'|'+(next.point??'');
          if(!tool || reads.has(key) || !readRoutes.some(route=>route.tool===tool && route.delivery===next.kind))break;
          reads.add(key);
          const added=await answerPart(next,question,context);
          Object.assign(added.source,{question,projectId:context.projectId,answerEntry:context.kind,delivery:next.kind});
          if(added.evidence)added.source.evidenceId=added.evidence.id;
          replies.push(added);
          dialogueEvidence(added.source,added.evidence,question,true,id+':'+replies.length);
          result=await continueDialogue();
        }
        if(result){
          const source:AnswerSource=replies.length===1 ? {...replies[0].source} : {kind:'model-facts',model:settings.model,
            tools:replies.flatMap(r=>r.source.tools??[]),basis:replies.flatMap(r=>r.source.basis??[]),parts:replies.map(r=>r.source)};
          await finishDialogue(result,source,replies.find(r=>r.evidence)?.evidence??null);
          return;
        }
      }
    }
// end

// end
    const projectedQuestion=modelText(question);
    const expected=classifiedOutputs.map(o=>o.quote).filter(q=>projectedQuestion.includes(q));
    const reviewHistory=turnHistory.map((t,i)=>({turn:i+1,question:modelText(t.question),delivery:t.delivery}));
    const reviewPacket=async (words:string,candidates:PartResult[],requirements:string[])=>{
      const input={question:words,hasPreviousRequest:!!priorRequestBody,recent:reviewHistory.slice(-4),expected:requirements,candidates:candidates.map((r,i)=>({
        id:i+1,requested:modelText(r.source.question??question),...deliveryProfile(r,question)
      }))};
      const inspect=async(feedback:string)=>readExitItems(await planningJson(settings!,signal,exitInstruction,{...input,feedback}),words,candidates.length,requirements);
      try{return await inspect('');}catch(error){signal.throwIfAborted();if(error instanceof HttpError)throw error;return inspect('逐项完整覆盖 expected 和用户原话，核对编号。');}
    };
    const missingNotice=(answer:string,words:string):PartResult=>({answer,evidence:null,source:{kind:'system',question:restoreGoalText(words),basis:[],tools:[]}});
    async function repairItem(item:ExitItem,old?:PartResult):Promise<PartResult|undefined>{
      // Never replay a staged mutation or transfer a repair to a different project.
      if(old?.commit || old && publications.has(old))return;
      const words=restoreGoalText(item.quote);
      const original=old && answerRoutes.get(old);
      const target=original?.target.projectId ? original.target : context;
      if(target.projectId)await center.require(token,target);
      if(item.format==='command' && priorRequestBody && target.projectId===context.projectId){
        if(item.previousRequest===true && (item.language==='cmd' || item.language==='powershell')){
          const client=item.language;
          const command=callMaterials(priorRequestBody,priorRequestSample).blocks[client];
          const setup=client==='cmd'?'set "KF_URL=已发布脚本的完整URL"\nset "KF_TOKEN=有效令牌"':
            '$env:KF_URL = "已发布脚本的完整URL"\n$env:KF_TOKEN = "有效令牌"';
          return {answer:'在当前终端设置调用地址和令牌。\n\n```'+client+'\n'+setup+'\n```\n\n每次请求使用新的 RequestID。\n\n'+command,
            evidence:null,source:{kind:'model-facts',delivery:'concept',model:settings!.model,question:words,projectId:target.projectId,tools:[],basis:['user','history:check_script_drafts']}};
        }
        const cmd=await priorCallAnswer(item.quote,reviewHistory.slice(-2).map(t=>t.question),priorRequestBody,priorRequestSample,
          (instruction,input)=>planningJson(settings!,signal,instruction,JSON.parse(modelText(JSON.stringify(input)))));
        if(cmd)return {answer:restoreGoalText(cmd),evidence:null,source:{kind:'model-text',model:settings!.model,delivery:'concept',question:words,
          projectId:target.projectId,tools:[],basis:['user','history:check_script_drafts']}};
      }
      const raw={...item.route,questionRef:'current',turns:item.route?.turns??original?.decision.turns??[]};
      if(!raw.kind || ['plan-description','plan-guide'].includes(raw.kind)||raw.project||raw.parts)return;
      const decision=readTurnDecision(raw,item.quote,turnHistory,restoreGoalText);
      // The original route already resolved any named project. Only the same authorized scope may be used here.
      if(original?.decision.project && !old?.source.projectId)return;
      attemptedModel=undefined;
      const next=await answerPart(decision,words,target,old?.source.receipt);
      Object.assign(next.source,{question:words,delivery:decision.kind,guide:decision.guide,answerEntry:target.kind,
        projectId:next.source.receipt?.projectId??target.projectId,contextTurns:decision.turns});
      // Recheck semantics as well as artifact shape before substituting a general prose answer.
      if(item.format==='answer' && !(await reviewPacket(item.quote,[next],[item.quote])).every(i=>i.matches && i.reply===1))return;
      return next;
    }
    let finalChecks:AnswerSource['finalChecks'];
    try{
      const checklist=await reviewPacket(projectedQuestion,replies,expected);
      const result=await reviewDeliveries(replies,checklist,async(item,old)=>{
        try{return await repairItem(item,old);}
        catch(error){signal.throwIfAborted();if(error instanceof HttpError && [401,403].includes(error.status))throw error;return;}
      },missingNotice);
      replies=result.replies;
      finalChecks=result.checks;
    }catch(error){
      signal.throwIfAborted();
      if(error instanceof HttpError && [401,403].includes(error.status))throw error;
      replies.push(missingNotice('本轮逐项复核暂未完成，以上为已取得的交付。',question));
      finalChecks=[{quote:projectedQuestion,format:'answer',status:'unreviewed'}];
    }
    signal.throwIfAborted();
    if(!await canRead(store.run(owner,id)))throw new HttpError(403,'本轮交付所用的工程权限已变化。');

// end
    const source:AnswerSource=replies.length===1 ? replies[0].source : {kind:'model-facts',model:settings.model,
      parts:replies.map(reply=>reply.source),tools:replies.flatMap(reply=>reply.source.tools??[]),
      basis:replies.flatMap(reply=>reply.source.basis??[]),question,projectId:context.projectId};
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
    source.finalChecks=finalChecks;
// end
    const render=()=>replies.length===1 ? replies[0].answer : replies.map(reply=>'**'+(reply.source.question || question)+'**\n'+reply.answer).join('\n\n');
    const publish=()=>{
      // Each operation retains the actual input snapshot used to prepare it.
      for (const [reply,prepared] of publications) {
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        const snapshot=snapshots.get(reply);
        if(!prepared.operation || !snapshot)continue;
// end

        store.db.exec('SAVEPOINT publish_background');
        try {
          reply.answer=applyWorkspace(store,owner,planId,chat,snapshot,prepared.operation,context,prepared.dependencies,id);
          store.db.exec('RELEASE publish_background');
          // Subsequent operations compare their prepared snapshots to the committed revisions.
        } catch (e) {
          store.db.exec('ROLLBACK TO publish_background; RELEASE publish_background');
          reply.source.kind='system';
          reply.source.basis=['user'];
          reply.source.trace=reply.source.tools?.map(tool=>({tool,outcome:tool.startsWith('save_') || tool.startsWith('confirm_')?'failed':'returned'}));
          reply.answer='方案变更未保存。'+(e instanceof HttpError || (e instanceof Error && !('code' in e)) ? e.message : '存储暂时不可用，可重试。');
        }
      }
      return render();
    };
    store.finish(id,'done',render(),
// end
      replies.find(reply=>reply.evidence)?.evidence??null,undefined,replies.length===1 ? replies[0].guidance??undefined : undefined,source,
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
      ()=>{for (const reply of replies) reply.commit?.();},publications.size ? publish : undefined);
// end
// end

    // end
    // end
    // end
  } catch (error) {
    // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
    if (attemptedModel?.budgetExhausted && error instanceof HttpError && error.status === 502) {
      const completed = Object.values(attemptedModel.observations).filter(Boolean);
      error = new HttpError(429,'本轮模型调用已到上限，已完成 '+completed.length+' 项查询，尚未形成最终答复。');
    }
// end
    const rejectedDraft = attemptedModel?.observations.check_script_drafts as
      { status?: string; unchanged?: boolean; diagnostics?: {errors:string[]}[] } | undefined;
    const draftFailure = !(error instanceof HttpError && [401,403,404].includes(error.status)) &&
      rejectedDraft?.status === 'revise' &&
      (rejectedDraft.unchanged ? '修订稿与上一份被退回的正文相同。' : '候选脚本尚未通过检查。') +
      (rejectedDraft.diagnostics ?? []).flatMap(item=>item.errors).slice(0,4).join('；');
    // end
    store.finish(
      id,
      signal.aborted ? 'interrupted' : 'failed',
// modified by jinlong.feng at 2026-11-24 KF故障样本可达性
      signal.aborted
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
        ? [signal.reason instanceof HttpError && [402,429,504].includes(signal.reason.status) ?
// end
            signal.reason.message : '本轮已中断，可重新提问。', ...faultNotices,
        // end
            formulaFailure || [...sampleDiagnostics.values()].flat().slice(-1)[0] || draftFailure].filter(Boolean).join('\n')
// end
        // modified by jinlong.feng at 2026-11-23 KF通用JS宿主开发
        : (!(error instanceof HttpError && [401,403,404].includes(error.status)) &&
// modified by jinlong.feng at 2026-11-24 KF故障样本可达性
            ([...faultNotices,formulaFailure || [...sampleDiagnostics.values()].flat().slice(0,4).join("\n") || draftFailure].filter(Boolean).join("\n"))) || (error instanceof HttpError ? error.message : '本轮处理失败，请检查助手服务或模型配置。'),
// end
        // end
      null,
      // modified by jinlong.feng at 2026-11-20 KF助手模型统一答复
      undefined,
      undefined,
      {
        kind: 'system',
        ...(pendingDelivery && {delivery:pendingDelivery.kind,projectId:context.projectId,question,object:pendingDelivery.point,contextTurns:pendingDelivery.turns,
          tools:Object.keys(attemptedModel?.observations??{}),trace:attemptedModel?.trace??[],basis:[]}),
        ...(settings && attemptedModel?.requests
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
          ? {model:settings.model,delivery:attemptedModel.delivery,projectId:context.projectId,question,tools:Object.keys(attemptedModel.observations),basis:[]}
// end

          : {}),
      },
      // end
    );
  } finally {
    grants.delete(capability);
    active.delete(id);
  }
}
async function events(req: any, res: any, owner: string, token: string, id: string, after: number) {
  if (!Number.isSafeInteger(after) || after < 0) throw new HttpError(400, '游标无效');
  const row = store.run(owner, id);
  if (!(await accessChecker(token)(row))) throw new HttpError(403, '工程不可见');
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  let checked = Date.now();
  while (!res.destroyed) {
    if (Date.now() - checked > 2500) {
      if ((await center.identity(token)) !== owner || !(await accessChecker(token)(store.run(owner, id))))
        break;
      checked = Date.now();
    }
    const entries = store.updates(id, after);
    for (const e of entries) {
      after = Number(e.seq);
      res.write(JSON.stringify({ seq: after, ...JSON.parse(String(e.data)) }) + '\n');
    }
    if (entries.length === 100) continue;
    if (store.run(owner, id).status !== 'active') break;
    await delay(180);
  }
  res.end();
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost'),
      method = req.method;
    if (url.pathname.startsWith('/internal/')) {
      const grant = grants.get(bearer(req) ?? '');
      if (!grant || grant.signal.aborted || method !== 'POST') throw missing();
      // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
      const tool = url.pathname.slice('/internal/'.length);
      if (isQueryTool(tool)) {
        // modified by jinlong.feng at 2026-11-23 KF计算工具计额与写入契约
        // modified by jinlong.feng at 2026-11-23 KF脚本引用与修订验收
// modified by jinlong.feng at 2026-11-23 KF计算需求确认校验
        const input = await body(req, tool === 'check_script_drafts' ? 180000 : tool==='review_solution_script'?16000:2048);
        const args = ['check_script_drafts','review_solution_script'].includes(tool) ? input : readQueryArguments(tool,input);
// end
        // end
        return json(res, await invokeQueryTool(grant, tool, args));
        // end
      }
      // end
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      const settings = runModels.get(grant);
      if (url.pathname==='/internal/v1/chat/completions' && settings) {
      // end
        grant.lastRelayError=undefined;
        try {return await relay(grant,await body(req,900000),res,settings);}
        catch (error) {
          if (error instanceof HttpError) grant.lastRelayError=error;
          throw error;
        }
      }
// end

      throw missing();
    }
    if (!url.pathname.startsWith('/api/assistant/')) throw missing();
    const [, , , resource, id, action] = url.pathname.split('/');
    if (resource === 'health' && method === 'GET') return json(res, { ok: true });
    const token = bearer(req);
    if (!token) throw new HttpError(401, '请先登录 KF 开发中心');
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    const owner = await center.identity(token);
    if (resource === 'model-import' && method === 'POST') {
      const user = await center.call(token,'/user/userInfo');
      if (!['01','02'].includes(user.userType)) throw new HttpError(403,'需要系统配置管理权限。');
      if (!legacySettings || (process.env.KF_MODEL_TENANT && String(user.tenantId)!==process.env.KF_MODEL_TENANT)) return json(res,{ok:true});
      return json(res,await center.call(token,'/ai-client/model-catalog/import-assistant',{},{
        baseURL:legacySettings.url.replace(/\/chat\/completions$/,''),modelId:legacySettings.model,key:legacySettings.key}));
    }
    // end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
    // modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
    if (resource === 'smart-client' && action === 'edit' && method === 'POST' && url.pathname.split('/').length === 6) {
      const { editSmartClient } = await import('./smart-client-edit.ts');
      // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      const {serveEdit,editRequestByteLimit} = await import('../../ai-client/src/edit-stream.mjs');
      const input = await body(req,editRequestByteLimit);
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
      const projectId = identifier(id);
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      return await serveEdit(req,res,input,[owner,projectId],json,async (onDelta:((text:string)=>void)|undefined,signal:AbortSignal) => {
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
        const finish = capacity.acquire();
        let bound: BoundModel | null = null;
        let completed = false;
        try {
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
          const budget = new AbortController();
          bound = await bindModel(center,token,input.modelSelection,!!input.referenceId,legacySettings,
            reason => budget.abort(reason));
          signal = AbortSignal.any([signal, budget.signal]);
// end
          if (bound?.selection) input.modelSelection = bound.selection;
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
          const result = await editSmartClient(center,token,owner,projectId,input,bound?.settings.model,undefined,onDelta,signal,bound?.settings)
            .catch(error => {
              if (signal.reason instanceof HttpError && [402,429].includes(signal.reason.status)) throw signal.reason;
              throw error;
            });
          signal.throwIfAborted();
// end
          completed = true;
          return {...result,...(bound?.selection && {modelSelection:bound.selection})};
        } finally {
          finish(completed);
          bound?.close();
        }
        // end
      });
      // end
      // end
      // end
    }
    // end
    if (resource === 'workspace' && method === 'GET') {
      const plans = store.workspace(owner);
      const titles = new Map<string,string>();
      const canRead = accessChecker(token);
      await Promise.all(store.titleSources(owner).map(async row => {
        if (await canRead(row)) titles.set(String(row.chat), questionTitle(String(row.question)));
      }));
      // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
      const pending = await pendingByChat(store, owner, canRead);
      for (const plan of plans) for (const chat of plan.chats) {
        const count = pending.get(String(chat.id));
        if (count) chat.pendingReviews = count;
      }
      // end
      for (const plan of plans) for (const chat of plan.chats) chat.title = titles.get(String(chat.id)) ?? chat.title;
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      const catalog = await listModels(center,token,legacySettings).catch(()=>null);
      return json(res, {owner,modelEnabled:!!catalog?.defaultId,plans});
      // end
    }
// end

    if (method === 'POST' && !/^application\/json\b/i.test(req.headers['content-type'] ?? ''))
      throw new HttpError(415, '需要 JSON');
    // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
    // modified by jinlong.feng at 2026-11-21 KF采样与报警事件联查
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    if (resource==='plans' && method==='POST' && action==='background') {
      const input=await body(req,8192);
      const ws=await visibleWorkspace(store,owner,identifier(id),identifier(input.chat),accessChecker(token));
      return json(res,{notes:ws.notes,draft:ws.draft && {version:ws.draft.version,confirmed:ws.draft.confirmed},version:ws.versions.notes});
    }
    if (resource==='plans' && method==='POST' && action==='description') {
// end
      const input=await body(req,8192);
      return json(res,setPlanDescription(store,owner,identifier(id),input.text,input.version));
    }
    if (resource==='plans' && method==='POST' && action==='goal') {
      const input=await body(req,8192);
      const ctx=readContext(input.context);
      const plan=identifier(id);
      store.plan(owner,plan);
      if (!input.chat) return json(res,{active:false});
      const chat=store.chat(owner,identifier(input.chat));
      if (chat.plan!==plan) throw missing();
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
      const task=await focusedPlanTask(store,center,owner,token,plan,String(chat.id));
      if (!task) return json(res,{active:false});
      const report=await readTaskView(owner,token,plan,String(chat.id),ctx,task.goal);
// end
      if (!await accessChecker(token)({context:JSON.stringify(ctx),dependencies:JSON.stringify(report.dependencies)}))
        throw new HttpError(403,'任务引用的权限已变化');
      return json(res,{active:true,title:report.title,point:report.point,next:report.next});
    }
// end
    if (resource==='plans' && method==='POST' && action==='handoff') {
// end
      const input=await body(req,8192);
      if (!['status','discover','confirm','include','focus','ack','bridge'].includes(input.action)) throw new HttpError(400,'未知方案操作');
      return json(res,await handoff(center,store,owner,token,identifier(id),{...input,context:readContext(input.context)},accessChecker(token)));
    }
// end
    if (resource === 'chats' && method === 'POST' && ['alarm-start', 'alarm-finish'].includes(action)) {
      store.chat(owner, identifier(id));
      const input = await body(req, action === 'alarm-start' ? 24000 : 250000);
      for (const [key, s] of alarmSessions) if (Date.now() - s.start > 180000) alarmSessions.delete(key);
      if (action === 'alarm-start') {
        const ctx = readContext(input.context),
          route = await alarmRoute(center, token, ctx, textField(input.tag, 160, '完整采集点名'));
        for (const [key, s] of alarmSessions)
          if (s.owner === owner && s.chat === id) alarmSessions.delete(key);
        const ticket = randomBytes(16).toString('hex');
        alarmSessions.set(ticket, { owner, chat: id, start: Date.now(), route });
        return json(res, { ticket, monitor: route.monitor, targets: alarmTargets(route) });
      }
      const session = alarmSessions.get(input.ticket);
      if (!session || session.chat !== id || session.owner !== owner) throw missing();
      const route = await alarmRoute(center, token, session.route.context, session.route.tag);
      if (JSON.stringify(route) !== JSON.stringify(session.route) || Date.now() - session.start > 180000)
        throw new HttpError(409, '联查已过期或配置发生变化，请重新开始。');
      const batch = correlateAlarm(
        route,
        input.entries,
        session.start,
        Date.now(),
        process.env.KF_AGENT_SOURCE_UTC_OFFSET || '',
      );
      if (alarmSessions.get(input.ticket) !== session) throw new HttpError(409, '联查已结束或被新任务替代。');
      store.db
        .prepare(
          'INSERT OR REPLACE INTO alarm_captures(chat,id,context,dependencies,batch) VALUES(?,?,?,?,?)',
        )
        .run(
          id,
          input.ticket,
          JSON.stringify(route.context),
          JSON.stringify(route.dependencies),
          JSON.stringify(batch),
        );
      alarmSessions.delete(input.ticket);
      return json(res, { id: input.ticket, lines: alarmLines(input.ticket, batch) });
    }
    // end
    if (resource === 'tools' && id === 'monitor_point' && !action && method === 'POST') {
      const input = await body(req);
      // modified by jinlong.feng at 2026-11-24 KF半成品方案接手
      const ctx=readContext(input.context);
      const target=await center.monitorPoint(token,ctx,identifier(input.appId),textField(input.tag,160,'点名'));
      const archive=input.chatId ? rememberMonitor(store,owner,identifier(input.chatId),ctx,target,input.monitorTicket,input.sample) : {};
      return json(res,{...target,...archive});
      // end
    }
    // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
    if (resource === 'tools' && id === 'runtime_targets' && method === 'POST') {
      const input = await body(req);
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      const context = readContext(input.context);
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      if (context.kind === 'smart-client' && input.includeSelection === true) {
        const filter = smartFilter(input.filter);
        let target = input.targetApp ? {app:textField(input.targetApp,180,'目标 App'),
          ...(input.targetNode && {node:textField(input.targetNode,180,'目标节点')})} : undefined;
        if (input.runId) {
          const run = store.run(owner, identifier(input.runId));
          const entry = JSON.parse(String(run.context));
          if (run.status !== 'active' || entry.kind !== context.kind || entry.projectId !== context.projectId ||
              !browserRequests.has(String(input.runId)) || !(await accessChecker(token)(run))) throw missing();
          filter.question = String(run.question);
          target = appTarget(filter.question);
        }
        return json(res, await smartObservationPlan(center,token,context,filter,target));
      }
      return json(res, await (context.kind === 'smart-client' ?
      // end
        smartClientRuntimeTargets(center, token, context) : center.runtimeTargets(token, context)));
      // end
    }
    // end
    if (resource === 'tools' && id === 'script_example' && method === 'POST') {
      // modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
      const input = await body(req);
      const context = readContext(input.context);
      await center.require(token, context);
      return json(res, scriptExample(context.kind, input.purpose));
      // end
    }
    // modified by jinlong.feng at 2026-11-22 KF计算脚本运行回读
    // modified by jinlong.feng at 2026-11-22 KF报表数据集运行核对
    // modified by jinlong.feng at 2026-11-22 KF三维部件绑定回读
    if (resource === 'scene-captures' && method === 'POST' && !action) {
      const input = await body(req, 32768),
        chat = identifier(input.chatId);
      if (id === 'begin')
        return json(
          res,
          await sceneJournal.begin(owner, token, chat, readContext(input.context), input.binding),
        );
      if (id === 'sample')
        return json(
          res,
          await sceneJournal.sample(owner, token, chat, identifier(input.ticket), input.observation),
        );
      throw missing();
    }
    // end
    if (resource === 'report-captures' && method === 'POST' && !action) {
      const input = await body(req, 49152),
        chat = identifier(input.chatId);
      if (id === 'begin')
        return json(res, await reportJournal.begin(owner, token, chat, readContext(input.context)));
      if (id === 'finish')
        return json(
          res,
          await reportJournal.finish(owner, token, chat, identifier(input.ticket), input.observation),
        );
      throw missing();
    }
    // end
// modified by jinlong.feng at 2026-11-23 KF计算连接双端回执
    if(resource==='connection-captures' && method==='POST' && !action) {
      const input=await body(req,32768), chat=identifier(input.chatId);
      if(id==='begin') return json(res, await connectionJournal.begin(owner,token,chat,readContext(input.context),input));
      if(id==='finish') return json(res, await connectionJournal.finish(owner,token,chat,identifier(input.ticket),input.observation));
      throw missing();
    }
    if (resource === 'calc-captures' && method === 'POST' && !action) {
// end
      const input = await body(req, 32768);
      const chat = identifier(input.chatId);
      if (id === 'begin') {
        const appId = input.appId ? identifier(input.appId) : undefined;
// modified by jinlong.feng at 2026-11-23 KF计算词典同步回读
// modified by jinlong.feng at 2026-11-23 KF计算脚本依赖回读
        return json(res, await calcJournal.begin(owner, token, chat, readContext(input.context), appId, typeof input.probe==="string"?input.probe:undefined,input.dependency));
// end
// end
      }
      if (id === 'finish') {
        return json(
          res,
          await calcJournal.finish(owner, token, chat, identifier(input.ticket), input.observation),
        );
      }
      throw missing();
    }
    // end
    if (resource === 'tools' && id === 'validate_candidate' && method === 'POST') {
      const input = await body(req, 270000),
        context = readContext(input.context);
      await center.require(token, context);
      if (!['period', 'request'].includes(context.kind)) throw new HttpError(400, '请从计算脚本编辑器验证');
      return json(res, await checkCandidate(center, token, context, input.code));
    }
    if (resource === 'tools' && !action && method === 'POST' && isQueryTool(id)) {
      const input = await body(req);
      const context = readContext(input.context);
      await center.require(token, context);
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      if (context.kind === 'smart-client' && (id === 'trace_refs' || id === 'read_runtime')) {
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
        const filter = smartFilter(input.filter);
        if (id === 'trace_refs' && (input.scope === 'variables' || input.scope === 'unreferenced'))
          return json(res, await projectVariableReport(center,token,context,input.scope === 'unreferenced',filter));
        if (id === 'trace_refs') return json(res, {lines:(await traceSmartClient(center, token, context,filter)).lines});
        // end
        const target = input.targetApp === undefined ? undefined : {
          app:textField(input.targetApp, 180, 'App 名称或标识'),
          ...(input.targetNode !== undefined && {node:textField(input.targetNode, 180, '节点')}),
        };
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
        const result = await inspectSmartClientRuntime(center, token, context, target, input.browserObservation,filter);
        // end
        return json(res, {lines:result.lines});
      }
      // end
      // modified by jinlong.feng at 2026-11-21 KF客户端采集点核对
      // modified by jinlong.feng at 2026-11-21 KF方案起步与开发流程指导
      // modified by jinlong.feng at 2026-11-22 KF设备与点配置指导
      // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
      // modified by jinlong.feng at 2026-11-22 KF报警规则回读
      // modified by jinlong.feng at 2026-11-22 KF计算脚本运行回读
      // modified by jinlong.feng at 2026-11-22 KF报表数据集运行核对
      // modified by jinlong.feng at 2026-11-22 KF三维部件绑定回读
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
// modified by jinlong.feng at 2026-11-23 KF方案级业务总览
      if(id==='inspect_solution_overview'){
        const result=await readSolutionOverview(owner,token,identifier(input.chatId),context);
        return json(res,{answer:result.answer,evidence:result.evidence,...result.summary});
      }
// end
      if(id==='inspect_project_overview') {
        const r=await readProjectOverview(owner,token,identifier(input.chatId),context);
        return json(res,{answer:r.answer,evidence:r.evidence,...r.summary});
      }
// end
      if (id==='explain_selected_script') {
        const result=await explainSelection(context,(route,params)=>center.call(token,route,{...params,projectId:context.projectId}));
        await center.require(token,context);
        return json(res,{answer:result.answer,evidence:result.evidence,...result.summary});
      }
// end
      if (id === 'inspect_scene_binding') {
        const r = await sceneJournal.read(
          owner,
          token,
          identifier(input.chatId),
          context,
          accessChecker(token),
        );
        if (
          !(await accessChecker(token)({
            context: JSON.stringify(context),
            dependencies: JSON.stringify(r.dependencies),
          }))
        )
          throw new HttpError(403, '关联工程权限已变更。');
        return json(res, { lines: r.lines, choices: r.choices, ...r.summary });
      }
      // end
      if (id === 'inspect_report_dataset') {
        const r = await reportJournal.read(
          owner,
          token,
          identifier(input.chatId),
          context,
          accessChecker(token),
        );
        if (
          !(await accessChecker(token)({
            context: JSON.stringify(context),
            dependencies: JSON.stringify(r.dependencies),
          }))
        )
          throw new HttpError(403, '关联工程权限已变更。');
        return json(res, { lines: r.lines, ...r.summary });
      }
      // end
      if (id === 'inspect_calc_results') {
        const chat = identifier(input.chatId);
        const report = await calcJournal.report(owner, token, chat, context, accessChecker(token));
        const record = {
          context: JSON.stringify(context),
          dependencies: JSON.stringify(report.dependencies),
        };
        if (!(await accessChecker(token)(record))) throw new HttpError(403, '关联工程权限已变更。');
        return json(res, { lines: report.lines, ...report.projection });
      }
      // end
      if (id === 'inspect_alarm_rule') {
        const report = await ruleReport(
          owner,
          token,
          context,
          readRuleQuery(input.query ?? {}),
          input.chatId ? identifier(input.chatId) : undefined,
        );
        return json(res, { lines: report.lines, ...report.projection });
      }
      // end
      if (id === 'inspect_control_binding') {
        const result = await inspectControlBinding(
          center,
          token,
          context,
          readBindingQuery(input.query ?? {}),
        );
        return json(res, { lines: result.lines, state: result.projection.state });
      }
      // end
      // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
      // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
      // modified by jinlong.feng at 2026-11-23 KF计算脚本生成与用电量验算
      // modified by jinlong.feng at 2026-11-23 KF通用计算表达式生成
      if (id === 'clarify_calculation_contract') {
        if (!supportedTool(id, context.kind)) throw new HttpError(400, '请从计算工程或客户端打开');
        return json(res, clarifyFormula(input.query));
      }
      if (id === 'inspect_calculation_io' || id === 'compile_calculation_formula') {
        const chat =
          formulaScope(input.query).scope === 'lastCalculationReceipt' ? identifier(input.chatId) : '';
        const { dependencies, ...report } = await calculateFromEvidence(
          id,
          token,
          owner,
          chat,
          context,
          input.query,
        );
        return json(res, report);
      }
      // end
      if (id === 'prepare_calculation') {
        if (!supportedTool(id, context.kind)) throw new HttpError(400, '请从计算工程或客户端打开');
        const { method, bindings, scope } = generationQuery(input.query);
        const linked =
          scope === 'lastCalculationReceipt'
            ? await calcJournal.recentCalculation(owner, identifier(input.chatId), accessChecker(token))
            : undefined;
        const report = await prepareCalculation(center, token, linked?.entry ?? context, method, bindings);
        if (
          linked &&
          !(await accessChecker(token)({
            context: JSON.stringify(context),
            dependencies: JSON.stringify(linked.dependencies),
          }))
        )
          throw new HttpError(403, '关联工程权限已变更。');
        return json(res, { lines: report.lines, scripts: report.scripts, ...report.summary });
      }
      // end
      // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
      if (id === 'lookup_calc_runtime') {
        const query = readRuntimeQuery(input.query ?? {});
        const family = exampleFamily(query.symbol);
        const display = family ? await connectionForExample(center, token, context, family) : undefined;
        return json(res, runtimeReference(context.kind, query, display));
      }
      // end
      // end
      if (id === 'inspect_calc_config') {
// modified by jinlong.feng at 2026-11-23 KF计算连接双端回执
        const query=readCalcQuery(input.query ?? {});
// modified by jinlong.feng at 2026-11-23 KF计算词典同步回读
// modified by jinlong.feng at 2026-11-23 KF计算脚本依赖回读
        const selectedKind=query.section??sectionForMenu(context.calcMenu);
        if(input.chatId && dependencyKind(selectedKind) && !query.sourceChoices && !query.connectionReceipt){
          const r=await dependencyReport(center,store,owner,token,identifier(input.chatId),context,selectedKind,query.exactName,query.member,accessChecker(token));
          return json(res,{lines:r.lines,probe:r.probe,...r.summary});
        }
        if(context.kind==='calculation' && context.calcMenu==='calculate-global-variable' && context.object && input.chatId && !query.exactName && !query.connectionReceipt && !query.sourceChoices && (!query.section || query.section==='globalVars')){
// end
          const r=await dictionaryReport(center,store,owner,token,identifier(input.chatId),context,accessChecker(token));
          return json(res,{lines:r.lines,probe:r.probe,...r.summary});
        }
        if(query.connectionReceipt) {
// end
          const report=await connectionJournal.report(owner,token,identifier(input.chatId),context,query.exactName,accessChecker(token));
          if(!await accessChecker(token)({context:JSON.stringify(context),dependencies:JSON.stringify(report.dependencies)})) throw new HttpError(403,'工程权限已变更');
          return json(res,{lines:report.lines,...report.summary});
        }
        const evidence = await center.calcConfiguration(token, context, query);
// end
        return json(res, {
          lines: [
            evidence.title,
            ...evidence.facts.map((row) => row.value),
            ...evidence.gaps,
            evidence.calcConfig!.guidance,
          ],
          ...evidence.calcConfig,
        });
      }
      // end
      if (id === 'inspect_collection_setup') {
        const query = readSetupQuery(input.query === undefined ? {} : input.query);
        const result = await inspectCollectionSetup(center, token, context, query);
        return json(res, { lines: result.lines });
      }
      // end
      if (id === 'plan_solution') {
        const query = readStartQuery(input.query === undefined ? {} : input.query);
        // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
        const result = await planFromEntry(center, token, context, query);
        // end
        return json(res, { lines: result.lines });
      }
      // end
      if (input.query !== undefined) {
        let query;
        try {
          query = readPointQuery(id, input.query);
        } catch {
          throw new HttpError(400, '采集点筛选条件无效');
        }
        if (!query) throw new HttpError(400, '缺少采集点查询参数');
        return json(res, await inspectClientPoints(center, token, context, query));
      }
      let result;
      // modified by jinlong.feng at 2026-11-20 KF助手客户端工程变量核对
      // end
      if (id === 'read_client_variables') result = await center.clientVariables(token, context);
      // end
      if (id === 'find_objects')
        result = await center.findObjects(
          token,
          context,
          input.term ? textField(input.term, 160, '对象名称') : '',
        );
      // modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
      // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
      if (id === 'lookup_reference') result = readSkill(context.guideModule ?? context.kind, input.topic, context.calcMenu);
      // end
      // end

      if (id === 'get_context') result = { context, scope: '当前账号与本次入口' };
      if (id === 'read_object') result = await center.evidence(token, context);
      // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
      if (id === 'read_runtime')
        result = await center.runtime(token, context, input.browserObservation, input.editorObservation);
      // end
      if (id === 'trace_refs') {
        const chat = input.chatId && identifier(input.chatId);
        const plan = chat && store.chat(owner, chat).plan;
        result = await traceReferences(
          center,
          token,
          context,
          (bindings) => (chat ? store.referenceScope(owner, chat, bindings).map(readContext) : []),
          input.direction === 'reverse',
          plan ? (ctx, e) => store.transaction(() => store.indexEvidence(String(plan), ctx, e)) : undefined,
        );
      }
      await center.require(token, context);
      return json(res, result);
    }
    // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
    if (resource === 'runs' && action === 'screen' && method === 'POST') {
      const pending = browserRequests.get(identifier(id));
      if (!pending || pending.owner !== owner) throw missing();
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      const row = store.run(owner, id);
      const context = JSON.parse(String(row.context)) as Context;
      const input = await body(req, context.kind === 'smart-client' ? 32768 : 4096);
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      if (pending.ticket !== input.ticket || !(await accessChecker(token)(row)))
      // end
        throw missing();
      pending.receive({ browser: input.observation, editor: input.editorObservation });
      return json(res, { ok: true });
    }
    // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    if (resource === 'personal-conversation' && !id && method === 'POST')
      return json(res, store.createPlan(owner,'个人对话',true));
// end
    if (resource === 'plans' && !id && method === 'POST')
      // end
      return json(res, store.createPlan(owner, textField((await body(req)).title, 80, '方案名称')), 201);
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
    if (resource === 'plans' && action === 'chats' && method === 'POST') {
      const input = await body(req);
      const title = input.title === undefined ? undefined : textField(input.title, 80, '对话名称');
      const chat = store.transaction(() => store.createChat(owner, identifier(id), title));
      return json(res, { id: chat }, 201);
    }
    if ((resource === 'plans' || resource === 'chats') && (action === 'rename' || action === 'delete') && method === 'POST') {
      const title = action === 'rename' ? textField((await body(req)).title, 80, '名称') : undefined;
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
      const deletedChats = store.manageItem(owner, resource, identifier(id), title);
      const filesRemoved = await cleanChatFiles(deletedChats);
      return json(res, { ok: true, cleanupPending: !filesRemoved });
// end
    }
// end
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    if (resource === 'history-search' && !id && method === 'POST')
      return json(res, await searchHistory(store, owner, accessChecker(token), await body(req, 2048)));
    // end
    // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
    if (resource === 'chats' && action === 'defer-review' && method === 'POST') {
      const input = await body(req, 1024);
      const review = await readableReview(store, owner, id, input.runId, accessChecker(token));
      return json(res, store.transaction(() => saveReviewState(store, review, 'deferred')));
    }
    // end
    if (resource === 'chats' && !action && method === 'GET')
      return json(res, await history(owner, token, identifier(id)));
    if (resource === 'chats' && action === 'turns' && method === 'POST') {
      store.chat(owner, identifier(id));
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
      const input = await body(req,300000);
      const runId = identifier(input.requestId),
// end
        context = readContext(input.context),
        question = textField(input.question, 4000, '问题');
      const intent = input.intent ?? 'ask';
      if (!['ask', 'lookup', 'propose'].includes(intent)) throw new HttpError(400, '未知操作');
      // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
      if (input.reviewRunId !== undefined && intent !== 'ask') throw new HttpError(400, '仅追问可确认核对来源。');
      const review = input.reviewRunId === undefined ? undefined :
        await readableReview(store, owner, id, input.reviewRunId, accessChecker(token), context);
      // end
      await center.require(token, context);
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      if (capacity.draining()) throw new HttpError(503,'助手正在维护，请稍后重试。');
      const prior = intent==='ask' && context.kind==='smart-client' ? store.histories(id).at(-1) : undefined;
      const last: AnswerSource | undefined = prior?.status==='done' && prior.answer_source ?
        JSON.parse(String(prior.answer_source)) : undefined;
      const previous = prior && last?.clientInventory && await accessChecker(token)(prior) ?
        {context:JSON.parse(String(prior.context)),inventory:last.clientInventory} : undefined;
      const query = intent==='ask' ? clientRead(question,context,previous) : undefined;
      const finish = intent === 'ask' ? capacity.acquire() : undefined;
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      let bound: BoundModel | null = null;
      const controller = new AbortController();
      try {
        bound = intent === 'ask' && !query ? await bindModel(center,token,input.modelSelection,false,legacySettings,
          reason => controller.abort(reason)) : null;
// end
      } catch (error) { finish?.(false); throw error; }
      // end
      try {
      // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
      if (startReviewedTurn(store, review, () =>
        store.start(owner, id, runId, question, context, intent, bound?.selection))) {
      // end
      // end
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
        active.set(runId, controller);
// end
        // modified by jinlong.feng at 2026-12-12 开发助手上线准备
        const stopWatch = bound && askIdleSeconds ? watchModelProgress(controller,()=>
          Number(store.db.prepare('SELECT max(seq) AS seq FROM events WHERE run=?').get(runId)?.seq ?? 0),
        askIdleSeconds) : undefined;
        // end
        // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
        void execute(
          owner,
          token,
          id,
          runId,
          question,
          context,
          intent,
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
          controller,
          typeof input.browserTab === 'string' && /^[a-z0-9-]{36}$/i.test(input.browserTab)
            ? input.browserTab : undefined,
          intent==='ask' && context.dirty && typeof input.scriptDraft==='string' ? input.scriptDraft : undefined,
          // modified by jinlong.feng at 2026-12-01 二维选区属性问答
          // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
          intent === 'ask' ? parsePropertyPanel(context, input.context?.propertyPanel) : undefined,
          // end
// end
          bound,
          // modified by jinlong.feng at 2026-12-12 开发助手上线准备
          query,
        ).finally(()=>{
          stopWatch?.();
          bound?.close();
          if (finish) {
            let done = false;
            try { done = store.db.prepare('SELECT status FROM runs WHERE id=?').get(runId)?.status === 'done'; }
            catch { /* Database closed during shutdown. */ }
            finish(done);
          }
        });
        // end
          // end
        // end
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      } else { bound?.close(); finish?.(true); }
      } catch (error) { bound?.close(); finish?.(false); throw error; }
      // end
      return json(res, { id: runId }, 202);
      // end
    }
    if (resource === 'runs' && action === 'events' && method === 'GET')
      return await events(req, res, owner, token, identifier(id), Number(url.searchParams.get('after') || 0));
    if (resource === 'runs' && action === 'cancel' && method === 'POST') {
      store.run(owner, identifier(id));
      active.get(id)?.abort();
      return json(res, { ok: true });
    }
    if (resource === 'proposals' && action === 'decision' && method === 'POST') {
      const row = store.proposal(owner, identifier(id));
      if (!(await accessChecker(token)(row))) throw new HttpError(403, '关联工程不可见');
      const { decision } = await body(req);
      if (!['confirmed', 'rejected'].includes(decision)) throw new HttpError(400, '未知决定');
      return json(res, store.decide(owner, id, decision));
    }
    throw missing();
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    json(
      res,
      { message: error instanceof HttpError ? error.message : '助手服务暂不可用' },
      error instanceof HttpError ? error.status : 500,
    );
  }
});
server.listen(Number(process.env.KF_AGENT_PORT || 43170), '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('助手服务缺少 TCP 监听地址');
  privateBase = 'http://127.0.0.1:' + address.port;
  console.log(
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    'KF assistant listening on ' + privateBase,
    // end
  );
});
process.on('SIGTERM', () => {
  for (const controller of active.values()) controller.abort();
  server.close(() => process.exit());
});
// end
