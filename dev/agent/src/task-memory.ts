// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import {isDeepSeek} from './model-connection.ts';
// end
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { HttpError } from "./shared.ts";

type Kind = "goal" | "rule";
export type MemoryItem = {
  slot: string;
  kind: Kind;
  topic: string;
  quote: string;
};
export type MemoryChange = { slot: string; item?: MemoryItem };
type Row = MemoryItem & { context: string; dependencies: string };
export const memoryInstructions =
  "以下任务记忆只记录开发人员在本段对话中明确提出的目标、口径。按当前有效版本作答，已替换口径只作为历史；用户可以随时纠正。" +
  "切换 KF 工程仍承接业务目标，当前工程的已保存配置、已部署状态和运行事实必须按权限另查。工程能查的先查。只有不同答案会影响下一步且用户仍未确定时才追问。" +
  "任务记忆不代表工程事实，也不代表用户已确认写入正式方案。";

export function installMemory(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS task_memory(
    chat TEXT NOT NULL REFERENCES chats(id), slot TEXT NOT NULL, kind TEXT NOT NULL,
    topic TEXT NOT NULL, quote TEXT NOT NULL, source TEXT NOT NULL REFERENCES runs(id),
    PRIMARY KEY(chat,slot))`);
}
export function memoryRows(db: DatabaseSync, chat: string): Row[] {
  return db
    .prepare(
      `SELECT m.slot,m.kind,m.topic,m.quote,r.context,r.dependencies
    FROM task_memory m JOIN runs r ON r.id=m.source AND r.chat=m.chat
    WHERE m.chat=? ORDER BY m.rowid`,
    )
    .all(chat) as Row[];
}
export function publicMemory(items: MemoryItem[]) {
  return items.map(({ kind, topic, quote }, i) => ({
    id: i + 1,
    kind,
    topic,
    quote,
  }));
}
export function updatedMemory(items: MemoryItem[], changes: MemoryChange[]) {
  const state = new Map(items.map((item) => [item.slot, item]));
  for (const { slot, item } of changes) {
    if (item) state.set(slot, item);
    else state.delete(slot);
  }
  return [...state.values()];
}
export function validateChanges(
  raw: unknown,
  question: string,
  items: MemoryItem[],
): MemoryChange[] {
  const entries = (raw as { changes?: unknown })?.changes;
  if (!Array.isArray(entries) || entries.length > 12)
    throw Error("变更清单无效");
  const seen = new Set<string>();
  const changes: MemoryChange[] = [];
  for (const op of entries) {
    if (
      !op ||
      !Number.isInteger(op.id) ||
      op.id < 0 ||
      op.id > items.length ||
      typeof op.quote !== "string" ||
      !op.quote.trim() ||
      op.quote.length > 380 ||
      !question.includes(op.quote)
    )
      throw Error("须逐字引用本轮用户原话及有效编号");
    const prior = items[op.id - 1];
    const slot = prior?.slot ?? randomUUID();
    if (seen.has(slot)) throw Error("同项重复");
    seen.add(slot);
    if (op.action === "remove" && prior) {
      changes.push({ slot });
      continue;
    }
    if (
      op.action !== "set" ||
      !["goal", "rule"].includes(op.kind) ||
      typeof op.topic !== "string" ||
      !op.topic.trim() ||
      op.topic.length > 48
    )
      throw Error("记忆项格式无效");
    const item = {
      slot,
      kind: op.kind as Kind,
      topic: op.topic.trim(),
      quote: op.quote.trim(),
    };
    if (
      !prior &&
      [...items, ...changes.flatMap((c) => (c.item ? [c.item] : []))].some(
        (v) => v.topic === item.topic,
      )
    )
      throw Error("同一主题请使用已有编号修订");
    changes.push({ slot, item });
  }
  if (updatedMemory(items, changes).length > 32)
    throw Error("任务记忆超过 32 条，须合并或明确撤销");
  return changes;
}
export function commitMemory(
  db: DatabaseSync,
  run: string,
  changes: MemoryChange[],
) {
  const record = db.prepare("SELECT chat FROM runs WHERE id=?").get(run)!;
  for (const { slot, item } of changes) {
    if (!item) {
      db.prepare("DELETE FROM task_memory WHERE chat=? AND slot=?").run(
        record.chat,
        slot,
      );
      continue;
    }
    db.prepare(
      `INSERT INTO task_memory(chat,slot,kind,topic,quote,source) VALUES(?,?,?,?,?,?)
      ON CONFLICT(chat,slot) DO UPDATE SET kind=excluded.kind,topic=excluded.topic,quote=excluded.quote,source=excluded.source`,
    ).run(record.chat, slot, item.kind, item.topic, item.quote, run);
  }
}
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
export function memoryClauses(question: string) {
  const pieces = question
    .split(/[，。！？；;!?\n]+|,\s+(?=\S)|\.\s+(?=[A-Z])/u)
    .map((text) => text.trim())
    .filter(Boolean);
  return (pieces.length ? pieces : [question]).map((text, index) => ({
    n: index + 1,
    text,
  }));
}
export function coveredChanges(
  raw: unknown,
  question: string,
  items: MemoryItem[],
) {
  const clauses = memoryClauses(question);
  const decisions = (raw as { clauses?: unknown })?.clauses;
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
  if (!Array.isArray(decisions) || decisions.length < clauses.length)
    throw Error("每个分句都需要对应的判断");
// end
  // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
  const changes: {
    action: string;
    id: number;
    kind?: Kind;
    topic?: string;
    quote: string;
  }[] = [];
  for (const [index, decision] of decisions.entries()) {
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
    const previousNumber = index ? decisions[index - 1].n : 0;
    const number = decision?.n;
    if (!Number.isInteger(number) || number < 1 || number > clauses.length ||
        number < previousNumber || number > previousNumber + 1 ||
        (index === decisions.length - 1 && number !== clauses.length))
      throw Error("分句编号须完整且按序，同一分句可有多个独立参数");
// end
    if (
      ["skip", "question", "status", "duplicate", "other"].includes(
        decision.action,
      )
    )
      continue;
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
    const clause = clauses[number - 1].text;
    const sharesClause = previousNumber === number || decisions[index + 1]?.n === number;
    if (sharesClause && (typeof decision.quote !== 'string' || !decision.quote.trim() || !clause.includes(decision.quote.trim())))
      throw Error("同一分句的多个参数须分别摘录对应原文");
// end
    const quote =
      typeof decision.quote === "string" &&
      decision.quote.trim() &&
      clause.includes(decision.quote)
        ? decision.quote.trim()
        : clause;
    const kind = decision.action === "set" ? decision.kind : decision.action;
    const replacing = kind === "goal" || kind === "rule";
    if (!replacing && decision.action !== "remove")
      throw Error("未知的记忆操作");
    // modified by jinlong.feng at 2026-11-24 首轮任务记忆编号核对
    // An empty visible snapshot has no update targets. A goal or rule can only be new.
    const id = replacing && items.length === 0 ? 0 : (decision.id ?? 0);
    // end
    if (!Number.isInteger(id) || id < 0 || id > items.length)
      throw Error("须引用当前可见的记忆编号");
    const prior = items[id - 1];
    // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
    const topic = typeof decision.topic === "string" && decision.topic.trim()
      ? decision.topic.trim()
      : prior && replacing ? (kind === "goal" ? "任务目标" : "业务口径")
      : prior?.topic ?? quote.slice(0, 48);
    // end
    changes.push({
      action: replacing ? "set" : "remove",
      id,
      kind,
      topic,
      quote,
    });
  }
  // All IDs refer to the pre-turn snapshot. Retiring an old value and providing its
  // replacement describes one replacement. Two different successors remain ambiguous.
  const replacements = new Set(
    changes.filter((c) => c.action === "set" && c.id > 0).map((c) => c.id),
  );
  const finalChanges = changes.filter(
    (c) => c.action !== "remove" || !replacements.has(c.id),
  );
  // end
  return validateChanges({ changes: finalChanges }, question, items);
}
// end
// modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
// Visible IDs refer to the pre-turn view. A selection controls a single answer;
// the other tasks remain available for future turns in this conversation.
export function selectTurnMemory(
  focus: unknown, items: MemoryItem[], changes: MemoryChange[],
) {
  // modified by jinlong.feng at 2026-11-24 首轮任务记忆编号核对
  if (items.length === 0) return updatedMemory(items, changes);
  // end
  if (!Array.isArray(focus) || focus.some(id => !Number.isInteger(id) || id < 1 || id > items.length))
    throw Error("focus 必须只列与本轮同一任务的可见编号");
  const visible = new Set(focus.map(id => items[id - 1].slot));
  for (const change of changes) if (change.item) visible.add(change.slot);
  return updatedMemory(items, changes).filter(item => visible.has(item.slot));
}
// end
// modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
// modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
const calculationReplies = ['variables', 'request-whitelist', 'request-call', 'script', 'resume-script', 'uptime-window', 'project-overview', 'solution-overview', 'focused'] as const;
// end
export function uptimeDecision(items: Pick<MemoryItem, 'kind'|'topic'|'quote'>[]) {
  return items.findLast(item => item.kind === 'rule' && /时长|计时|起算|重启|统计范围/.test(item.topic) &&
    !/[?？]|还是|尚未|没定/.test(item.quote) &&
    /(?:本次|这次|每次|上次|最近).{0,5}(?:启动|开机)|(?:跨|重启后|重启也).{0,8}(?:累计|累加|保留)|(?:重启|启动).{0,6}(?:归零|清零|重新计)/.test(item.quote));
}
export function asksUptimeWindow(text: string) {
  return /[?？]|还是|是否|哪种/.test(text) && /时长|计时|累计/.test(text) &&
    /启动|重启|开机/.test(text) && /累计|累加|清零|归零|重新计/.test(text);
}
// end
export type CalculationReply = typeof calculationReplies[number];
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
// A literal native menu restriction is a deliverable constraint, applied only after script intent.
export function exclusiveScriptHost(question:string):string|undefined {
  const menus:Record<string,string>={'周期性脚本':'period','周期脚本':'period','请求式计算脚本':'request','请求式脚本':'request',
    '系统脚本':'system','条件事件脚本':'condition','数据改变脚本':'dataChange','数据变化脚本':'dataChange','自定义函数':'customFunction'};
  const named=Object.keys(menus).filter(menu=>question.includes(menu));
  const types=new Set(named.map(menu=>menus[menu]));
  if (types.size!==1) return;
  for (const menu of named) if (new RegExp('(?:^|[\\s，,。；;、])(?:我|本次|这次|本轮)?只(?:需(?:要)?|要|用|写)(?:一(?:个|段|条))?(?:完整的?)?'+menu).test(question)) return menus[menu];
}
// end
const calculationReplyPrompt =
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
  ' 另做一次当前消息的答复选择。只对输入中的 question 分类，precedingUserMessage 是已结束的上一轮。' +
  '针对 KF 请求式计算脚本，解释设置中白名单的含义取 request-whitelist。用户问外部如何发请求、接口 URL、请求头或业务入参取 request-call，requestName 只填本轮用户明确写出的已命名接口名，否则省略。用户指的是刚才的脚本时结合 precedingUserMessage 与 recentReplies 识别其类型。编写或修改脚本、代码内部调用第三方接口等仍按脚本创作处理。' +
// end
  '返回 replyQuote（从 question 逐字摘出表示本轮诉求的完整分句）和 replyScope。仅要求列出本计算工程词典变量取 variables；' +
  '要编写统计计算工程或 App 运行时长的脚本，且未决定每次启动重新计时还是跨重启累计，取 uptime-window。已给定起算口径或其他脚本编写、修改、续写取 script；' +
  // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
  '如果在原任务中补充条件后要实际脚本、或已按指导完成配置并询问怎么写，取 resume-script，focus 保留该任务全部仍生效的口径。此前已选定的范围、单位和已接受的做法继续有效。recentReplies 是同一工程之前给出的建议，仅用户采纳的建议才是决定。' +
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
  'script 或 resume-script 的业务要求已经明确，仅需计算工程自身的时钟、内存状态或内存结果就能完成，返回 localMemoryDraft:true。含未明确的设备输入、外部写入目标、跨重启持久化要求或其他业务决定则为 false。内存变量尚未建立、未命名都可以随脚本给出。只问如何建变量时取 focused。对已明确的 script 或 resume-script 要返回 localDraftHosts 数组，只列完成本轮问题所需的全部宿主 period、system、request、condition、dataChange、customFunction。新提出的独立脚本取 script，focus 排除上一项任务。请求返回可由当前计算 App 得出的值（例如服务器时钟）也属于 localMemoryDraft，独立请求的响应用 request。即使是之前问过的内容，也按这次提问的交付目标分类。确实从启动事件起算并定时更新才需要 system 和 period。' +
// end
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
  '统计任务用手动设值的模拟输入时，若输入单位和公式已明确，按 localMemoryDraft:true 交付模拟输入、状态和结果变量及脚本；暂未建立模拟点和未来替换现场输入都不阻塞当前模拟。计算总量时，应说明累计量取差值、速率按实际时间积分；平均速率乘时长才是总量。若模拟输入可能代表不同物理量且未授权选择，返回 businessQuestion 并将 localMemoryDraft 置为 false。' +
// end
  '若 resume-script 的业务口径及所需读写目标已确定，再返回 draftTargets 数组，逐字列出 question 或 recentReplies 中对应的全部 @variable 或 @point 引用。未读到完整目标、用户未采用建议或仍需业务决定则留空。' +
// end
  // end
  '明确索取整个计算工程的总体逻辑取 project-overview；明确索取整套方案总览取 solution-overview；其余专项、混合问题取 focused。' +
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
  'script 和 resume-script 均可附 businessQuestion：仅在业务定义有多种合理解释、会改变脚本的结果、且用户此前未定时，写一句带具体选项的中文追问。' +
  '计算入口的 delivery.kind=script 时同时填写一致的 replyScope 和布尔值 localMemoryDraft；手动输入模拟值、其余运算只用内存与时钟时填 true。单个脚本交付的 delivery 可以写 questionRef:"current" 引用本轮全文，代替复制 delivery.quote。独立多项交付仍需逐项引用原话。' +
// end
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
  '先辨明输入量的业务含义。用户只给了总量统计目标时，累计读数、瞬时速率和单次增量可能对应不同算法。若上下文和已知输入仍不能区分，只问会改变算法的输入含义，说明单位或方法的区别。允许先模拟意味着变量名和示例初值可拟定，不等于用户已经选择了物理量。若用户已指定或明确让助手选型，按该选择同轮给所需变量与正文。' +
// end
  '在追问中带上客户已确定的脚本类型，给出的选项须衡量同一业务对象的同一指标，例如有状态统计的起算点、跨重启是否延续。' +
  '结合有效记忆与本轮原话，已定的口径、可从工程读取的事实、可稍后设置的参数均不要追问。';
// end
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
import {goalInstruction, readGoalTurn} from './plan-goal.ts';
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
import {fieldOptions,deliveryInstruction,readTurnDecision,planningExcerpt,type PriorTurn,type TurnDecision} from './authoring-intent.ts';
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
// modified by jinlong.feng at 2026-11-26 接口问答按项取证
import {guideModules,readGuideTopic,interfaceInstruction} from './skills.ts';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
import {smartClientGuideInstruction} from './smart-client-guide.ts';
// end
// modified by jinlong.feng at 2026-11-25 多项交付与接口补查
import type {GuideTopic} from './skills.ts';
import {globalFamilies, runtimeReference} from './calc-runtime.ts';
import {calcSectionGuide,namedCalcSections} from './calc-config.ts';

// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
type RoutingModel = {url:string; model:string; key:string};
import {setTimeout as waitForPlanner} from 'node:timers/promises';

// Only replay a read-only, non-streaming planning call through the turn relay.
// Each attempt acquires its own usage receipt and checks the same turn budget.
async function planningResponse(url: string, init: RequestInit & { signal: AbortSignal; body: string }) {
  const first = await fetch(url, init);
  if (![502, 503, 504].includes(first.status) ||
      !/^http:\/\/127\.0\.0\.1:\d+\/v1\/chat\/completions$/.test(url)) return first;
  // Some Center versions translate provider-side 4xx errors to 502.
  if (first.status === 502) {
    const detail = await first.clone().text().catch(() => '');
    if (/认证失败|拒绝访问|找不到接口|限流|额度|余额|HTTP\s*4\d\d/.test(detail)) return first;
  }
  await first.body?.cancel();
  await waitForPlanner(350 + Math.floor(Math.random() * 300), undefined, {signal: init.signal});
  init.signal.throwIfAborted();
  return fetch(url, init);
}
// end
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
import {readScriptDelivery,scriptDeliveryInstruction,type ScriptDelivery} from './script-delivery.ts';
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {workspaceInstruction,workspaceIntent,type WorkspaceIntent} from './plan-background.ts';
// end
type RequestedOutput = {workspace?:WorkspaceIntent;implementation?:boolean;quote:string; result:string; example:boolean; providerQuote?:string; guide?:GuideTopic; citedTurns?:number[]; planTurn?:number; scriptDelivery?:ScriptDelivery};
// end
// end
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
export async function planningJson(settings:RoutingModel, signal:AbortSignal, instruction:string, input:unknown) {
// end
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  const response = await planningResponse(settings.url, {method:'POST', redirect:'error', signal,
// end
    headers:{Authorization:'Bearer '+settings.key,'Content-Type':'application/json'},
    body:JSON.stringify({model:settings.model,temperature:0,stream:false,
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      ...(isDeepSeek(settings) && {thinking:{type:'disabled'},response_format:{type:'json_object'}}),
// end
      messages:[{role:'system',content:instruction+' 仅输出有效 JSON 对象。'},{role:'user',content:JSON.stringify(input)}]})});
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  if (response.status === 402) throw new HttpError(402,'所选模型的 API 账户余额不足（HTTP 402），请充值或切换模型。');
  // end
  if (!response.ok) throw new HttpError(502,'本轮交付项或接口资料暂时无法核对。');
  const packet=await response.json();
  return JSON.parse(packet.choices?.[0]?.message?.content ?? '');
}

const calculationMenus=['globalVars','dataAccess','periods','APIs','systemScripts','dataChanges','conditions','functions','npm','normal','python']
  .map(key=>key+'='+calcSectionGuide(key)![0]).join('、');
// modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
const guideInstruction = smartClientGuideInstruction + ' ' +
  '对操作指南、接口演示给出 guide:{module,sections?,symbol?}，module 必须用英文枚举 '+guideModules.join('/')+'。计算菜单有 '+calculationMenus+'。选择所需菜单，包含外部连接的配置位置和脚本宿主。每个触发方式对应一个独立宿主，只选用户要用的宿主。systemScripts 专用于应用启动、关闭等系统事件。按操作从 functions 选接口名填 symbol。只用当前提问和被指代的近期任务，话题改变时放下旧口径。';
// end

export async function requestedOutputs(settings:RoutingModel, signal:AbortSignal, question:string,
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
  history:{question:string;parentQuestion?:string;guide?:GuideTopic;delivery?:TurnDecision['kind'];previousReply?:string}[], workspaceHints?:{entry:string;seen:number;shownDraft?:boolean;hasDraft:boolean;hasBackground:boolean}):Promise<RequestedOutput[]> {
// end
  // end
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
  if (workspaceHints) {
    if (/自定义函数/u.test(question) && /[0-9]/u.test(question)) {
      const combined=await planningJson(settings,signal,'判断是否要求交付一份新编的 KF 自定义函数及该函数对给定实参的结果，且无其他独立业务交付。返回 {"functionAndSampleOnly":true或false}。是则实参与结果同属这一个脚本，不能另换函数。',{question});
      if (combined.functionAndSampleOnly===true) return [{quote:question,result:question,example:true,scriptDelivery:{host:'customFunction',items:[question],http:false}}];
    }
    if (/计算模型|模型表达式/u.test(question)) {
      const host=await planningJson(settings,signal,'将用户明确指定的脚本编辑器与 KF 的周期、请求、自定义函数、条件、数据变化、系统六个宿主核对。若确实指定独立模型编辑器且缺乏其绑定合同，返回 {"unverifiedHost":true}；泛指计算或已有六类宿主则为 false。',{question});
      if (host.unverifiedHost===true || (/计算模型.{0,10}(?:里|中|内)|模型表达式/u.test(question) && !/周期|请求式|自定义函数|系统脚本|条件脚本|数据变化/u.test(question))) return [{quote:question,result:'确认计算模型宿主',example:false,workspace:{action:'host-clarify'}}];
    }
    if (/报警|告警/u.test(question) && /历史|以前|当前报警/u.test(question)) {
      // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
      const inquiry=await planningJson(settings,signal,'本轮是否只想学会从运行画面查历史报警或比较历史与当前报警？实际查询目标 App 事件时间、查工程配置、生成脚本或有多个不同交付的均返回 false。请教智能客户端 AI 开发如何为 Vue 页面接入报警时也返回 false。仅返回 {"usageOnly":true或false}。',{question});
      // end
      if (inquiry.usageOnly===true) return [{quote:question,result:'查看历史报警的用法',example:false,workspace:{action:'alarm-history-guide'}}];
    }
    if (/首期|首轮|第一期|二期|本期/u.test(question) && !/草稿|草案|[?？]|已定了什么|有哪些/u.test(question)) {
      const purpose=await planningJson(settings,signal,'只判断整轮是否在宣布已经选定的阶段范围或验收口径，并且至多要求复述这些决定供核对。返回 {"scopeDecisionOnly":true或false,"decisionQuote":"用户本轮确实宣布的业务决定逐字原文；提问则留空"}。明确划定分期、阈值、周期后说捋一遍或让我检查，仍是在宣布决定。若想探讨备选而未选择、询问现状、要脚本或其他独立交付、要求新建或修订草稿，必须 false。',{question});
      if (purpose.scopeDecisionOnly===true && typeof purpose.decisionQuote==='string' && purpose.decisionQuote.trim() && question.includes(purpose.decisionQuote)) return [{quote:question,result:'登记并复述阶段决定',workspace:{action:'adopt'},example:false}];
    }
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    // A request about a consumer of a point cannot be answered by device setup alone.
    if (/寄存器|数采|采集点|采集设备|Modbus/iu.test(question) &&
        !/工程变量|数据源|实时源|客户端|二维|控件|画面|页面|看板|计算脚本|报警|写回/u.test(question)) {
// end
      const guide=await planningJson(settings,signal,'核对整轮是否仅请教数据采集工程中配置设备、点、寄存器、类型、量程或工程值的一般操作。返回 {"setupOnly":true或false}。请求真实工程数据或运行证据、计算写脚本、方案决策、其他领域或含其他独立交付均为 false。',{question,history:history.slice(-2)});
      if (guide.setupOnly===true) return [{quote:question,result:'数采配置用法',example:false,workspace:{action:'collection-guide'}}];
    }
    if (workspaceHints.hasDraft && /确认|采用|定稿|同意/u.test(question)) {
      const decision=await planningJson(settings,signal,'只判断用户是否明确同意当前已展示的整份草稿，且没有要求其他交付、新修改或任何实际实施。明确要求暂缓实施、保持现有待定项均是范围限定。若满足返回 {"confirmShown":true}，否则返回 false。询问、否定、待他人确认均为 false。',{question,workspaceHints});
      if (decision.confirmShown===true) return [{quote:question,result:'确认方案草稿',example:false,workspace:workspaceIntent({action:'confirm'},question)}];
    }
    const scopeInstruction=workspaceInstruction+
      // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
      '智能客户端 Vue 工作台的使用咨询用 ordinary，包括通过 AI 接数据或报警、点选改稿和从新建到发布的操作。client-contract 适用于原生二维客户端宿主。'+
      // end
      '整句只要求把已定和待定事项一起记入背景时，整句一个 adopt。只讨论和正式列作待确认项是不同意图。确认现有草稿并重申某项仍待定，整句一个 confirm；若改变草稿内容则先 revise。不要把保存指令另分为出草稿。'+
      '先核对用户点名的运行宿主。独立 Node.js 文件用 node-example；KF Web 页面、二维客户端按钮事件/控件接口用 client-contract。两者都不会映射到计算宿主。只在用户指计算工程或 KF 六类触发方式时才选择其 script-example。依原话区分编程平台和参考资料。'+
      '先独立判定每个原话片段的交付性质，全部返回 {"outputs":[{"quote":"连续原话","action":"必须的枚举值"}]}。'+
      '每个片段 action 必填，枚举取上述 action、script-example 或 ordinary。明确要可独立运行的示例脚本用 script-example，同时必填 host（period、request、system、condition、dataChange、customFunction）。仅查询已有接口、真实工程脚本或 SDK 函数调用请用 ordinary。决定本身即采用，无需说“保存”。用采用口吻指定本方案的来源、范围、目标即 adopt，讨论可行性不能采用。'+
      '若 shownDraft=true，上轮确已展示本对话见过的草稿，这轮清楚确认它应返回 confirm。clarify 仅用于明确执行方案操作但指代不明。试探性讨论利弊、要不要采用某条方案路径使用 discuss。明确的真实工程引用填 references:[{kind,name}]，name 用原话；泛称“已有实时源”等不填。只问某类背景时填 sections（goal,conditions,scope,route,pending,acceptance），多个照列。笼统问首期已定了什么时同时读取来源条件和范围，整份方案的回顾省略 sections。已有成稿并针对其口径改写时取 revise。修改已采用背景而未指草稿取 adopt。查接口或点位、依赖真实绑定的脚本及一般规划取 ordinary。'+
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
      '先确定正文真正运行在哪类工程。六类计算宿主以外的脚本不得填计算宿主；例如报警工程自定义报警在报警编辑器运行，选择 ordinary 交给专项工具，勿标成计算条件事件。用户明确要求跨入口时按指定宿主。'+
// end
      '生成指定宿主的新脚本，包括使用当前计算工程具名变量的新脚本，选 script-example。复用已有工程变量时 variables 数组逐字摘录原话中的名字或匿名引用。'+
      '同一个脚本与它的调用、验证等都是同一个 script-example 片段，禁止把“再告诉我怎么调用”单独分片。另填 items（用户实际要求的交付清单），extraQuote（明确要求额外说明、配置或验证步骤时摘录原话，否则空串），bodyOnly（只要脚本正文），httpQuote（明确要求调用示例的原话片段；只提请求式、响应或返回值时留空）。明确要求完整请求式演示与调用时填 httpQuote。'+
      '仅当请求式正文只需把一个已点名变量的当前值不经运算直接放进一个响应字段时填 returnField（回包字段名，不填变量引用；用户未另命名时沿用变量名去掉前导美元符号）。有其他处理、条件或返回字段时不要填。'+
      'outputs 逐字且依次涵盖所有业务内容。独立示例请求可带 exampleHost 为 request 或 period 等宿主。给的工程类型和打开页面都不会产生归属。';
// end

    let feedback='';
    for (let i=0;i<2;i++) {
      const packet=await planningJson(settings,signal,scopeInstruction,{question,history,workspaceHints,feedback});
      try {
        if (!Array.isArray(packet?.outputs) || !packet.outputs.length || packet.outputs.length>12) throw Error('需要逐项摘录');
        const spans=packet.outputs.map((o:any)=>({...o,quote:packet.outputs.length===1 ? question : o.quote}));
        if (spans.length>1 && spans.every((o:any)=>['ordinary','discuss'].includes(o.workspace?.action??o.action)) &&
            spans.some((o:any)=>(o.workspace?.action??o.action)==='discuss')) {
          const check=await planningJson(settings,signal,'判断整段的实际交付。先述业务现状再请比较几个选项，且无其他交付时返回 {"discussionOnly":true}。另要脚本、查配置或做决定时填 false。',{question});
          if (check.discussionOnly===true) return [{quote:question,result:'讨论方案选项',workspace:{action:'discuss'},example:false}];
        }
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        // Two distinct state operations may cite the same literal instruction.
        const adoptAndDraft=spans.length===2 && ['adopt','draft'].every(action=>spans.some((s:any)=>(s.workspace?.action??s.action)===action))
          && spans.every((s:any)=>typeof s.quote==='string' && s.quote.trim() && question.includes(s.quote));
// end
        if (spans.length>1 && !adoptAndDraft) readTurnDecision({parts:spans.map((s:any)=>({kind:'concept',quote:s.quote,turns:[]}))},question,[],s=>s);
        const result:RequestedOutput[]=[];
        for (const span of spans) {
          const raw=span.workspace??span;
          // The model chooses the surface; explicit host identifiers also veto an incompatible fallback.
          // Preserve the literal platform even when a broad example was initially labelled as a calculation script.
          if (['ordinary','script-example','node-example','client-contract'].includes(raw.action) &&
              /\bnode(?:\.js)?\b|web\s*表单|客户端.{0,10}按钮事件/i.test(span.quote)) {
            const host=await planningJson(settings,signal,'只判断要回答的运行宿主。返回 {"surface":"node"|"client"|"calculation"|"other"}，独立 Node 文件与 KF 计算 App 使用 Node 作为运行节点须区分，Web 表单/二维客户端的编辑器事件属于 client。',
              {question:span.quote});
            if (host.surface==='node' || host.surface==='client') {
              result.push({quote:span.quote,result:'按指定宿主交付',example:false,workspace:{action:host.surface==='node'?'node-example':'client-contract'}});
              continue;
            }
          }
          if (raw.action==='script-example' || (raw.action==='ordinary' && span.exampleHost)) {
            const host=raw.host??span.exampleHost;
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
            const http=typeof span.httpQuote==='string' && !!span.httpQuote.trim() && span.quote.includes(span.httpQuote);
            const variables=Array.isArray(span.variables)?span.variables.filter((v:unknown)=>typeof v==='string' && span.quote.includes(v)):[];
            const items=Array.isArray(span.items) && span.items.length?span.items:[span.quote];
            const contract=readScriptDelivery({host,items,http,variables,bodyOnly:!http && (span.bodyOnly===true || host==='request' && !(span.extraQuote && span.quote.includes(span.extraQuote))),returnField:span.returnField});
// end

            if (contract) {result.push({scriptDelivery:contract,quote:span.quote,example:true,result:span.quote});continue;}
          }
          let special=workspaceIntent(raw,span.quote);
          if (special?.action==='draft' && !/草稿|草案|规划稿|方案稿/u.test(question)) {
            const review=await planningJson(settings,signal,'辨别实际请求的持久化状态：只说记下明确采用的范围、口径或二期边界填 adopt；要求产出可审阅或可确认的完整方案填 draft；仅讨论或梳理需求填 discuss。输出 {"action":"adopt|draft|discuss"}，不得把登记决定等同于出方案。',{question,excerpt:span.quote});
            if (review.action==='adopt' || review.action==='discuss') special=workspaceIntent({action:review.action},span.quote);
          }
          if (special?.action==='clarify' && !workspaceHints.hasDraft && !workspaceHints.hasBackground) span.action='ordinary';
          if (special && span.action!=='ordinary') {result.push({workspace:special,quote:span.quote,result:special.action,example:false});continue;}
          if ((span.workspace?.action ?? span.action)!=='ordinary') throw Error('未选择有效的交付种类');
          const ordinary=await requestedOutputs(settings,signal,span.quote,history);
          for (const output of ordinary) {
            output.implementation=span.implementation===true;
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
            // The request host alone does not imply an HTTP tutorial.
            if (output.scriptDelivery?.host==='request' && span.bodyOnly===true)
              output.scriptDelivery={...output.scriptDelivery,http:false,bodyOnly:true,items:[span.quote]};
// end

          }
          result.push(...ordinary);
        }
        const business=result.filter(o=>['adopt','revoke','discuss','draft','revise','confirm','show'].includes(o.workspace?.action??''));
        const actions=new Set(business.map(o=>o.workspace!.action));
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
        if(actions.has('draft') && !actions.has('revise') && !actions.has('show')){
          if(actions.has('adopt'))return result;
          const decision=await planningJson(settings,signal,'核对本轮是否明确采用业务决定，并另外要求据此出稿。若只是给草稿提建议或假设则返回空串。返回 {"adoption":"本轮已明确决定的逐字连续原话，不含写草稿指令"}。',{question});
          if(typeof decision.adoption==='string' && decision.adoption.trim() && question.includes(decision.adoption))
            return [{quote:decision.adoption,result:'登记已采用决定',workspace:{action:'adopt'},example:false},...result];
        }
// end
        if (actions.size===1 && actions.has('confirm') && business.length>1) {
          const quote=business.length===result.length?question:business.map(o=>o.quote).join('，');
          const first=business[0];
          return result.flatMap(o=>o===first?[{...o,quote,workspace:workspaceIntent({action:'confirm'},quote)}]:business.includes(o)?[]:[o]);
        }
        if ((actions.has('adopt') && (actions.has('draft') || actions.has('discuss'))) ||
            (actions.has('confirm') && (actions.has('revise') || actions.has('adopt') || actions.has('draft')))) {
          const quote=business.length===result.length?question:business.map(o=>o.quote).join('，');
          const review=await planningJson(settings,signal,'核对整句涉及几个持久化动作。输出 {"action":"adopt|confirm|revise|separate|clarify"}。'+
            '要求保存本次决定和明确指定的待定问题属于一次 adopt；要求确认已读草稿并保留原本待定的事项是 confirm；要求实质改变草稿用 revise，需要重新确认版本。确实独立的操作选 separate。不得省略另要的脚本或咨询。',{question:quote,workspaceHints});
          if (review.action==='separate') return result;
          if (['adopt','confirm','revise','clarify'].includes(review.action)) {
            const workspace=workspaceIntent({action:review.action},quote)!;
            const first=business[0];
            return result.flatMap(o=>o===first?[{...o,workspace,quote,result:workspace.action}]:business.includes(o)?[]:[o]);
          }
        }
        const writing=result.find(o=>o.workspace?.action==='revise') ?? result.find(o=>o.workspace?.action==='draft');
        if (writing) {
          const dependent=result.filter(o=>o.workspace?.action===writing.workspace?.action || o.workspace?.action==='show' ||
            (writing.workspace?.action==='revise' && ['adopt','revoke','draft'].includes(o.workspace?.action??'')));
          writing.quote=dependent.length===result.length?question:dependent.map(o=>o.quote).join('，');
          return result.filter(o=>o===writing || !dependent.includes(o));
        }
        const adoption=result.find(o=>o.workspace?.action==='adopt');
        if (adoption) {
          const same=result.filter(o=>o.workspace?.action==='adopt');
          adoption.quote=same.length===result.length?question:same.map(o=>o.quote).join('，');
          return result.filter(o=>(o===adoption || !same.includes(o)) && (o.workspace?.action!=='read' || o.workspace.sections?.length));
        }
        return result;
      } catch(error) {signal.throwIfAborted();feedback=error instanceof Error ? error.message : '分项需重新核对';}
    }
    // Span validation can fail on background clauses that carry no separate deliverable.
    const whole=await planningJson(settings,signal,'前两次分项未能逐字覆盖提问。仅判断整轮是否只要求讨论方案取舍、比较选择而没有其他交付。返回 {"discussionOnly":true或false}。',{question,history,feedback});
    if (whole.discussionOnly===true) return [{quote:question,result:'讨论方案选项',workspace:{action:'discuss'},example:false}];
    throw Error('本轮交付类别未核实');
  }
  const instruction='逐项核对用户这轮实际想拿到的结果。只输出 JSON {"outputs":[{"quote":"连续原话","result":"要交付的内容","example":false,"guide":{}}]}。'+
// end
    '先独立识别操作和交付，包含同一句内前后依赖、跨工程的任务。一个地方的配置加上另一个地方的用法或脚本需要分别交付。'+
    '同一脚本的运行方式、输入、占位参数等放在同一项；一个配置的多个参数也合并。已有背景及操作前提不算用户另要的结果。'+
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
    '若本项是在上轮设计咨询给出的路径中确定优先方向、范围或实施方式，输出 planTurn 为被承接的 history 序号（从 1 开始），result 描述沿选定路线应交付什么。业务对象、已有输入和原目标从该轮用户原话取。只是选择先后仍是设计续问。在明确要求查已保存配置、实测、生成脚本、记录方案任务或已换题时省略 planTurn。'+
    // end
    'quote 按顺序切分本轮原话覆盖全文，单项可省略 quote。短句承接所指代的工作。history 内 parentQuestion 相同的几项出自同一条原话。宽泛追问某模块怎么操作时，涵盖该模块实现原操作所需的设置与调用。指定一个字段、菜单或局部问题时只答该项。'+
    '要交付能复制的 KF 接口调用代码（演示、占位、Demo 等）必须填 example:true。示例本身须含该操作的调用和参数。真实工程业务草稿或对现有脚本的修改用 false。'+
    // modified by jinlong.feng at 2026-11-26 接口问答按项取证
    // modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
'数据源创建或改选类型时，providerQuote 摘录用户已经选定的类型原文，比较、取消、否定或未选时省略。'+guideInstruction+interfaceInstruction+scriptDeliveryInstruction;
// end
    // end
  // modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
const packet=await planningJson(settings,signal,instruction,{question,history,functions:globalFamilies});
// end
  if (!Array.isArray(packet?.outputs) || !packet.outputs.length || packet.outputs.length>12)
    throw Error('交付项清单无效');
  const outputs:RequestedOutput[]=packet.outputs.map((item:any)=>{
    if (typeof item?.result!=='string' || !item.result.trim() || item.result.length>500) throw Error('交付项缺少内容');
    const quote=packet.outputs.length===1 ? question : item.quote;
    const providerQuote=typeof item.providerQuote==='string' && item.providerQuote.trim() && typeof quote==='string' &&
      quote.includes(item.providerQuote.trim()) ? item.providerQuote.trim() : undefined;
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
    const planTurn = Number.isInteger(item.planTurn) && history[item.planTurn-1]?.delivery === 'plan-design' ? item.planTurn : undefined;
    // modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
return {quote,result:item.result,providerQuote,example:item.example===true,guide:readGuideTopic(item.guide),scriptDelivery:readScriptDelivery(item.scriptDelivery),...(planTurn && {planTurn})};
// end
    // end
  });
  // Use the same verbatim span validation used by the executor.
  if (outputs.length>1) readTurnDecision({parts:outputs.map(({quote})=>({kind:'concept',quote,turns:[]}))},question,[],s=>s);
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
  for (const output of outputs) {
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    if (output.scriptDelivery || output.workspace) continue;
// end
// end
    // modified by jinlong.feng at 2026-11-26 接口问答按项取证
    const identifiers=new Set((output.quote.match(/[a-zA-Z_$][\w$]*/g)??[]).map(name=>name.toLowerCase()));
    const explicit=Object.values(globalFamilies).flat().filter(name=>identifiers.has(name.toLowerCase()));
    if (!output.guide?.inquiry && (explicit.length || history.at(-1)?.guide?.inquiry)) {
      const answer=await planningJson(settings,signal,interfaceInstruction+
        ' 若本轮所问属于上述内置接口问题，返回 {"guide":{"module":"calculation","symbol":"准确名称","inquiry":{"aspect":"..."}}}。其余情况返回 {}。不要把前一轮的提问类型照搬进本轮。',
        {question:output.quote,history,explicit,proposed:output.guide}).catch(()=>{signal.throwIfAborted();});
      const topic=readGuideTopic(answer?.guide);
      if (topic?.inquiry) output.guide=topic;
    }
    if (output.guide?.inquiry) {
      if (explicit.length===1) output.guide.symbol=explicit[0];
      const index=history.findLastIndex(turn=>turn.guide?.symbol===output.guide?.symbol);
      if (!explicit.length && index>=0) output.citedTurns=[index+1];
      continue;
    }
    // end
    const guide=output.guide;
    if (!guide) continue;
    const candidates=history.map((turn,index)=>({n:index+1,...turn})).filter(turn=>turn.guide?.module===guide.module &&
      turn.guide.symbol && (!guide.symbol || guide.symbol===turn.guide.symbol));
    if (!candidates.length || guide.symbol && candidates.some(turn=>(guide.sections??[]).every(section=>
        turn.guide?.sections?.includes(section)))) continue;
    // A menu-only interpretation can silently discard the operation in a short follow-up.
    const choice=await planningJson(settings,signal,
      '消解本轮原话所指的操作。历史中的问句及其操作接口仅为可选先行项。若客户笼统问此前那项操作怎么办、怎么落地或继续索取它的示例，选 continue，给出该操作先行项的序号 n；即使客户只简短提到了模块。若客户明确只问一个字段/局部菜单、选了新的操作、或明确要看整个模块，返回 independent。只输出 {"scope":"continue","n":序号} 或 {"scope":"independent"}。',
      {question:output.quote,history:candidates}).catch(()=>{
        signal.throwIfAborted();
        return undefined;
      });
    const prior=candidates.length===1 ? candidates[0] : candidates.find(turn=>turn.n===choice?.n);
    if (choice?.scope==='continue' && prior?.guide) {
      // modified by jinlong.feng at 2026-11-26 接口问答按项取证
      const {inquiry:previousInquiry,...operation}=prior.guide;
      output.guide=operation;
      // end
      output.citedTurns=[prior.n];
      output.result='延续该操作的配置及接口使用说明';
    }
  }
  return outputs;
}

export function coverRequestedOutputs(raw:any, outputs:RequestedOutput[], entry?:string) {
  if (!raw) return raw;
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
  // A single self-contained example keeps implementation and its dependent instructions together.
  if (outputs.length===1 && outputs[0].scriptDelivery && raw.parts?.length && raw.parts.every((p:any)=>!p.project && ['concept','script','focused'].includes(p.kind)))
    raw={kind:'concept',quote:outputs[0].quote,turns:[...new Set(raw.parts.flatMap((p:any)=>p.turns??[]))]};
  if (Array.isArray(raw.parts) && raw.parts.length && outputs.length<2) {
// end
    return {...raw,parts:raw.parts.map((part:any)=>typeof part.quote==='string' ?
      coverRequestedOutputs(part,[{quote:part.quote,result:'',example:false}],entry) : part)};
  }
  if (!outputs.length) return raw;
  const multiple=outputs.length>1;
  if (multiple && (!Array.isArray(raw.parts) || raw.parts.length!==outputs.length))
    throw Error('请将已核对的 '+outputs.length+' 项 requestedOutputs 逐项填入 delivery.parts，每项使用对应原话并选择工具。');
  const parts=multiple ? raw.parts : [raw];
  const covered=parts.map((part:any,index:number)=>{
    const output=outputs[index];
    const boundaryText=(value:unknown)=>typeof value==='string' ? value.replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu,'') : '';
    if (multiple && boundaryText(part.quote)!==boundaryText(output.quote) && part.output!==index+1)
      throw Error('分项请用 output 从 1 标明对应 requestedOutputs，或复制相应的完整 quote。');
    // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
    if (output.guide?.module === 'smart-client' && part.kind === 'plan-design' && !part.project) {
      return {kind:'concept', quote:output.quote, turns:part.turns ?? [], usesSelection:false, guide:output.guide};
    }
    // end
    // modified by jinlong.feng at 2026-11-26 方案分支续问复核
    if (output.planTurn && !output.example && ['plan-design','plan-guide','concept','focused'].includes(part.kind)) {
      return {kind:'plan-design',planScope:'targeted',quote:output.quote,turns:[output.planTurn],
        ...(part.fromPart && {fromPart:part.fromPart})};
    }
    // end
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
    const standalone=readScriptDelivery(output.scriptDelivery ?? part.scriptDelivery);
    if (standalone && !part.project && ['script','focused','concept'].includes(part.kind))
      return {kind:'concept',quote:output.quote,turns:part.turns??[],usesSelection:false,scriptDelivery:standalone,
        guide:{module:'calculation',sections:[{period:'periods',request:'APIs',system:'systemScripts',condition:'conditions',dataChange:'dataChanges',customFunction:'functions'}[standalone.host]]}};
    const namedMenus=namedCalcSections(output.quote);
// end
    const module=output.guide?.module ?? readGuideTopic(part.guide)?.module ?? (namedMenus.length ? 'calculation' : undefined);
    const explicitProject=typeof part.project?.name==='string' && part.project.name.trim() && output.quote.includes(part.project.name);
    // modified by jinlong.feng at 2026-11-26 接口问答按项取证
    if (output.guide?.inquiry && !explicitProject && ['concept','focused','script'].includes(part.kind)) {
      return {...part,kind:'concept',usesSelection:false,guide:output.guide,
        ...(multiple && {quote:output.quote}),...(output.citedTurns && {turns:output.citedTurns})};
    }
    // end
    const crossEditorScript=part.kind==='script' && module==='calculation' && entry &&
      !['calculation','period','request'].includes(entry) && !explicitProject;
    const example=(output.example || part.scriptPurpose==='example' || crossEditorScript) && (!module || module==='calculation') && !explicitProject;
    if (example && !['script','concept','focused'].includes(part.kind))
      throw Error('交付项要求计算接口代码示例，单独查询配置不能完成这一项。请重新核对对应的 kind 和 guide。');
    const guidance=example || part.kind==='concept' || part.kind==='focused';
    const guide=guidance && output.guide ? output.citedTurns ? output.guide : {...part.guide,...output.guide} : part.guide;
    const parentProvider=typeof raw.providerQuote==='string' && outputs.filter(item=>item.quote.includes(raw.providerQuote)).length===1 &&
      output.quote.includes(raw.providerQuote) ? raw.providerQuote : undefined;
    return {...part,...(multiple && {quote:output.quote}),...(guide && {guide}),
      ...(guidance && output.citedTurns && {turns:[...new Set([...(Array.isArray(part.turns)?part.turns:[]),...output.citedTurns])]}),
      ...(part.kind==='source-setup' && !part.providerQuote && !part.clearFields?.provider && {providerQuote:output.providerQuote??parentProvider}),
      ...(example && {kind:'concept',exampleRequested:true,usesSelection:crossEditorScript ? false : part.usesSelection===true,
        ...(!guide && namedMenus.length && {guide:{module:'calculation',sections:namedMenus}})})};
  });
  return multiple ? {...raw,parts:covered} : covered[0];
}

export async function lookupAdviceTopic(question:string, history:string[], existing:GuideTopic|undefined,
  settings:RoutingModel,signal:AbortSignal) {
  const result=await planningJson(settings,signal,guideInstruction+
    ' 之前的草稿或资料没有给出足够的接口依据。依据操作意图从目录挑出合适的函数，不沿用未核实的调用。'+
    '输出 {"guide":{"module":"calculation","sections":[],"symbol":"目录内的符号"}}，无适用资料返回 {}。',
    {question,history,existing,functions:globalFamilies});
  const topic=readGuideTopic(result?.guide,question);
  return topic?.module==='calculation' && topic.symbol &&
    runtimeReference('calculation',{symbol:topic.symbol}).state==='contract' ? topic : undefined;
}
// end

async function completeAdviceScope(decision:TurnDecision, question:string, history:string[], entry:string,
  settings:{url:string;model:string;key:string},signal:AbortSignal) {
  if (!['concept','focused'].includes(decision.kind) || decision.project || decision.usesSelection === true ||
      decision.usesSelection === false && decision.guide) return;
  // The optional reference choice cannot invalidate the already validated turn.
  try {
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    const response = await planningResponse(settings.url,{method:'POST',redirect:'error',signal,
// end
      headers:{Authorization:'Bearer '+settings.key,'Content-Type':'application/json'},
      body:JSON.stringify({model:settings.model,temperature:0,stream:false,
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        ...(isDeepSeek(settings) && {thinking:{type:'disabled'},response_format:{type:'json_object'}}),
// end
        messages:[
          // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
          {role:'system',content:smartClientGuideInstruction+' 为本轮问题选择资料。若问题依赖当前打开或选中对象的实际内容，返回 {"usesSelection":true}。自由提问、假设、用法和比较返回 {"usesSelection":false,"guide":{"module":"…","sections":[],"symbol":"…"}}。可用模块 '+guideModules.join('/')+'。计算菜单 globalVars/dataAccess/periods/APIs/systemScripts/dataChanges/conditions/functions/npm/normal/python；每个相关菜单都列入 sections。函数名仅在问题涉及调用时给出，如 SQLQuery。没有合适资料时省略 guide。之前的任务和页面均只是背景。'},
          // end
          {role:'user',content:JSON.stringify({question,history,entry})}]})});
    if (!response.ok) return;
    const packet=await response.json();
    const result=JSON.parse(packet.choices?.[0]?.message?.content ?? '');
    if (typeof result.usesSelection === 'boolean') decision.usesSelection ??= result.usesSelection;
    decision.guide ??= readGuideTopic(result.guide,question);
  } catch { signal.throwIfAborted(); }
}
// end
// end
// end
// end
export async function extractMemory(
// end
  settings: { url: string; model: string; key: string },
  signal: AbortSignal,
  question: string,
  items: MemoryItem[],
  previousQuestion?: string,
  precedingUserMessage?: string,
// modified by jinlong.feng at 2026-11-24 KF工程变量实名交付
  modelText: (text: string) => string = text => text,
// end
// modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
  calculationEntry = false,
  // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
  recentReplies: string[] = [],
  activePlanGoal?: string,
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
  restoreGoalText?: (value:string) => string,
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
  routing?: {entry:string;history:PriorTurn[];outputs?:RequestedOutput[];description?:string;selection?:{menu?:string;hasEditor:boolean;hasObject:boolean}},
  // end
// end
// end

// end
// end
  // end
// end
) {
  // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
  const clauses = memoryClauses(question);
  const instructions =
    "你是 KF 开发对话的工作记忆整理器。逐句识别客户明确的业务要求；一条消息可以同时给出决定并提出问题。输出 JSON 对象的 clauses 数组，必须按顺序完整覆盖每个 n。" +
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
    "每项 action 只取 goal、rule、remove、skip 四者之一。goal 表示要完成的目标，rule 表示实际采用的口径。已说明的交付物、受众、单位、通过条件、范围等应逐项保留。" +
    "同一分句含多个确定参数时可重复 n，每个参数独立一项，topic 为字段名，quote 只摘录该参数对应的原文。一个任务的多个参数仍是一项交付。账号口令不进入记忆。" +
// end
    '新增用 {"n":序号,"action":"rule","id":0,"topic":"简短稳定的主题"}，改口用旧条目的 id 和新值所在分句。用户说旧值作废同时给出替代值，记一次替换，重复说明的分句用 skip。彻底撤销且没有后继值才使用 remove。' +
    '询问、未决定选项、工程中看到的事实、助手建议、重复内容、登录凭据都用 {"n":序号,"action":"skip"}。按 previousQuestion 理解明确的短答。只输出 JSON。' +
    "同时返回 focus 数组，仅列本轮业务任务仍相关的已有编号。明确另起任务时排除无关的旧任务，切换工程本身不改变任务。当前只是要查资料的临时操作须 skip。上轮用户说明业务选择而本轮给出答案时，结合 precedingUserMessage 将确定的选项记录为 rule，即使上轮助手未成功追问。topic 只写决定的维度，不含具体值。";
  // end
  let correction = "";
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  let incompleteFieldChoice:TurnDecision|undefined;
// end
  for (let attempt = 0; attempt < 2; attempt++) {
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    const response = await planningResponse(settings.url, {
// end
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        Authorization: "Bearer " + settings.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0,
        stream: false,
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        ...(isDeepSeek(settings)
// end
          ? {
              thinking: { type: "disabled" },
              response_format: { type: "json_object" },
            }
          : {}),
        messages: [
          // modified by jinlong.feng at 2026-11-24 首轮任务记忆编号核对
          // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
          // modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
          { role: "system", content: instructions + goalInstruction + (routing ? deliveryInstruction : '') + (calculationEntry ? calculationReplyPrompt : '') + (items.length === 0
// end
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
            ? ' 本轮 memory 为空。新增目标或口径填 n、action、topic、quote，focus 返回空数组。同一句两个参数分别摘录各自的短原文，包括该参数值。'
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
            : '') + (routing ? ' 单项交付可写 delivery.questionRef="current" 省略整句 quote，表示直接使用本次输入。分项仍逐字引用。' : '') + correction },
// end
          // end
          // end
          // end
          {
            role: "user",
            content: JSON.stringify({
// modified by jinlong.feng at 2026-11-24 KF工程变量实名交付
              memory: publicMemory(items).map(item => ({...item,topic:modelText(item.topic),quote:modelText(item.quote)})),
              // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
              ...(routing?.outputs?.length && {requestedOutputs:routing.outputs}),
              // end
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
              previousQuestion: previousQuestion && modelText(previousQuestion),
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
              ...(routing?.description && {planBackgroundOnly:modelText(routing.description)}),
              ...(activePlanGoal && {activePlanGoal:modelText(activePlanGoal)}),
// end

// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
              ...(routing && {entry:routing.entry,availableSelection:routing.selection,recentTurns:routing.history.map((turn,i)=>({
// end
                n:i+1,question:modelText(turn.question),entry:turn.entry,delivery:turn.delivery,basis:turn.basis,
                // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
                ...(turn.parentQuestion && {parentQuestion:modelText(turn.parentQuestion)}),
                // end
                // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
                ...(turn.guide && {guide:turn.guide}),
                // end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
                // modified by jinlong.feng at 2026-11-26 方案分支续问复核
                ...(turn.planningHistory && {priorUserRequirements:turn.planningHistory.map(modelText)}),
                previousReply:turn.continuity && modelText(turn.delivery === 'plan-design' ? planningExcerpt(turn.continuity,700) : turn.continuity.slice(0,350)),result:turn.receipt?.kind,uniquePoint:Boolean(turn.receipt?.point),namedObject:Boolean(turn.object),
                // end
// end
              }))}),
// end
// end
              // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
              ...(calculationEntry && recentReplies.length && {recentReplies: recentReplies.slice(-3).map(text => modelText(text.slice(0,1200)))}),
              // end
              precedingUserMessage: precedingUserMessage && modelText(precedingUserMessage),
// end
              // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
              clauses: clauses.map(c => ({...c,text:modelText(c.text)})),
              // end
              question: modelText(question),
            }),
          },
        ],
      }),
    });
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    if (response.status === 402) throw new HttpError(402,'所选模型的 API 账户余额不足（HTTP 402），请充值或切换模型。');
    // end
    if (!response.ok)
      throw new HttpError(502, "任务记忆服务暂时不可用，本轮尚未完成。");
    const result = await response.json();
    try {
      const content = result.choices?.[0]?.message?.content ?? "";
      // modified by jinlong.feng at 2026-11-23 KF跨轮任务记忆
      const decision = JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
      // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
      if (routing?.outputs) {
        // When two passes disagree on grouping, route each already anchored output on its own.
        // Each per-item call can only describe that output; all permission and receipt checks still follow.
        const outputs=routing.outputs;
        try {
          decision.delivery=coverRequestedOutputs(decision.delivery,outputs,routing.entry);
          if (outputs.length>1) readTurnDecision(decision.delivery,modelText(question),routing.history,restoreGoalText??(s=>s));
        } catch (error) {
          if (!attempt || outputs.length<2) throw error;
          const recentTurns=routing.history.map((turn,index)=>({n:index+1,question:modelText(turn.question),entry:turn.entry,guide:turn.guide}));
          const parts=[];
          for (const [index,output] of outputs.entries()) {
            const selected=await planningJson(settings,signal,deliveryInstruction+
              ' 本次只有一个已确定的交付，只为 question 选择单个 delivery，不再拆 parts。选择数据源时用原话标注 providerQuote。给操作示例时提供该调用所需的菜单与接口。',
              {question:output.quote,output,entry:routing.entry,recentTurns});
            const proposed=selected?.delivery??selected;
            const item=proposed?.parts?.length===1 ? proposed.parts[0] : proposed;
            if (!item || item.parts?.length) throw Error('单项交付仍缺少具体操作');
            parts.push({...item,quote:output.quote,output:index+1});
          }
          decision.delivery=coverRequestedOutputs({parts},outputs,routing.entry);
        }
      }
      // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      if (routing && decision.delivery && !decision.delivery.parts?.length) {
        for (const property of ['usesSelection','guide','project']) {
          if (decision.delivery[property] === undefined && decision[property] !== undefined)
            decision.delivery[property] = decision[property];
        }
      }
// end
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
      if (calculationEntry && decision.delivery?.kind==='script' && decision.delivery.questionRef==='current' &&
          !decision.delivery.parts?.length && !decision.delivery.quote) decision.delivery.quote=modelText(question);
      // An anchored primary script intent remains valid even if the optional secondary quote is absent.
      const scriptIntent = calculationEntry && decision.delivery?.kind==='script' &&
        decision.delivery.quote===modelText(question);
// end
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
      if (routing && !attempt) {
        for (const part of decision.delivery?.parts?.length ? decision.delivery.parts : [decision.delivery]) {
          const fields:readonly string[]|undefined = fieldOptions[part?.kind as keyof typeof fieldOptions];
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
          if (fields && part.answerField!=='full' && !fields.includes(part.answerField)) {
            if (!decision.delivery.parts?.length)
              incompleteFieldChoice=readTurnDecision(part,modelText(question),routing.history,restoreGoalText??(s=>s));
            throw Error('请为 '+part.kind+' 明确填写 delivery.answerField：只问某个值时选 '+fields.join('/')+' 中对应的一项；完整配置或多个字段填 full。');
          }
// end
        }
      }
      const delivery:TurnDecision|undefined = routing
// end
        ? readTurnDecision(decision.delivery,modelText(question),routing.history,restoreGoalText ?? (s=>s)) : undefined;
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
      if (delivery && routing) {
        if (!delivery.parts && incompleteFieldChoice?.kind === delivery.kind) {
          delivery.point ??= incompleteFieldChoice.point;
          delivery.project ??= incompleteFieldChoice.project;
        }
        for (const part of delivery.parts ?? [{question,decision:delivery}]) {
          const history=part.decision.turns.map(n=>modelText(routing.history[n-1].question));
          await completeAdviceScope(part.decision,modelText(part.question),history,routing.entry,settings,signal);
        }
      }
// end
      let changes: MemoryChange[];
// end
      let relevant: MemoryItem[];
      let memoryDeferred=false;
      try {
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
        const clauses = Array.isArray(decision.clauses) && restoreGoalText
          ? decision.clauses.map((clause:any) => typeof clause?.quote === 'string'
              ? {...clause,quote:restoreGoalText(clause.quote)} : clause)
          : decision.clauses;
        changes=coveredChanges({clauses},question,items);
// end
        relevant=selectTurnMemory(decision.focus ?? (items.length ? undefined : []),items,changes);
      } catch (error) {
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
        if (!delivery) throw error;
        changes = [];
        memoryDeferred = true;
        // Retain previously validated context only when the selected IDs are valid.
        try {
          relevant = selectTurnMemory(decision.focus, items, []);
        } catch {
          relevant = [];
        }
// end
      }
// end
      // modified by jinlong.feng at 2026-11-24 计算专项答复与总览分流
      const quotedRequest = typeof decision.replyQuote === 'string' ? decision.replyQuote.trim() : '';
      const anchored = Boolean(quotedRequest) && (modelText(question).trim() === quotedRequest ||
        clauses.some(clause => modelText(clause.text) === quotedRequest));
      if (calculationEntry && !anchored && !scriptIntent && attempt === 0)
        throw new Error('replyQuote 必须复制本轮 question 的原文或 clauses 中的一条完整 text。请按该句重新选择 replyScope。');
      const replyScope: CalculationReply | undefined = calculationEntry
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
        ? scriptIntent ? (decision.replyScope==='uptime-window' || decision.replyScope==='resume-script' ? decision.replyScope : 'script')
          : calculationReplies.find(scope => anchored && scope === decision.replyScope) ?? 'focused' : undefined;
// end
      // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
      const known = uptimeDecision(relevant);
      const continuingScope = known && replyScope === 'uptime-window' ? 'script' : replyScope;
      const mentions = new Set([question, ...recentReplies.slice(-3)].flatMap(text =>
        modelText(text).match(/@(?:variable|point):[a-z0-9]+/g) ?? []));
      const targets: unknown = decision.draftTargets;
      const draftTargets = continuingScope === 'resume-script' && Array.isArray(targets) && targets.length > 0 &&
        targets.length <= 16 && targets.every(ref => typeof ref === 'string' && mentions.has(ref))
        ? [...new Set<string>(targets)] : [];
// modified by jinlong.feng at 2026-11-24 内存变量与脚本同轮交付
      const localMemoryDraft = decision.localMemoryDraft === true && ['script','resume-script'].includes(continuingScope ?? '') &&
        !(typeof decision.businessQuestion === 'string' && decision.businessQuestion.trim() && !(known && asksUptimeWindow(decision.businessQuestion)));
// modified by jinlong.feng at 2026-11-24 请求脚本范围与回包校验
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
      const onlyHost=['script','resume-script'].includes(continuingScope??'') ? exclusiveScriptHost(question) : undefined;
// end
      const localDraftHosts: string[] = onlyHost ? [onlyHost] : ['script','resume-script'].includes(continuingScope ?? '') && Array.isArray(decision.localDraftHosts)
// end
        ? [...new Set<string>(decision.localDraftHosts.filter(h => ['period','system','request','condition','dataChange','customFunction'].includes(h)))] : [];
// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
      const requestName = continuingScope === 'request-call' && typeof decision.requestName === 'string' &&
        decision.requestName.trim() && decision.requestName.length <= 200 && question.includes(decision.requestName) ? decision.requestName : undefined;
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证

// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
      if (delivery?.kind==='plan-guide' && decision.planTask?.action==='continue' && !delivery.taskReference &&
          (!activePlanGoal || (previousQuestion && routing?.history.at(-1)?.delivery && routing.history.at(-1)?.delivery!=='plan-guide'))) {
        if (routing?.history.at(-1)?.delivery && previousQuestion)
          throw Error('上轮追问属于 '+routing.history.at(-1)!.delivery+'。回答其追问时承接对应交付；只有本轮明确转回已记录任务时才用 plan-guide 并引用 taskReference。');
      }
// end
      const guideQuestion=delivery?.parts?.find(part=>part.decision.kind==='plan-guide')?.question ??
        (delivery?.kind==='plan-guide' ? question : undefined);
      const planTask = guideQuestion ? readGoalTurn(decision.planTask,guideQuestion,Boolean(activePlanGoal || (routing && decision.planTask?.action==='continue')),restoreGoalText) : undefined;
      if (guideQuestion && !planTask)
// end

        throw Error('plan-guide 需要有效 planTask，start 的 title 必须摘取本轮原话，goals 是数组，input 必须是一个枚举字符串，输入来源未说明用 unknown。');
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
      return {memoryDeferred,delivery,planTask,requestName, changes, relevant, draftTargets, localMemoryDraft, localDraftHosts, replyScope: continuingScope, businessQuestion: ['script','resume-script'].includes(continuingScope??'') && typeof decision.businessQuestion === 'string' &&
// end
// end
// end
// end
// end
        !(known && asksUptimeWindow(decision.businessQuestion))
        ? decision.businessQuestion : undefined};
// end
      // end
      // end
      // end
    } catch (err) {
      correction =
        " 上次结果未通过本机校验：" +
        (err instanceof SyntaxError
          ? "JSON 格式错误"
          : String((err as Error).message));
    }
  }
  throw new HttpError(
    502,
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
    routing ? "未能核对本轮要处理的内容，请重试这条消息。" : "模型未能按用户原话核对任务记忆。已有口径未变，可重试本轮。",
// end
  );
}
// end
