// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
import type {Context} from './shared.ts';
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
// modified by jinlong.feng at 2026-11-26 接口问答按项取证
import { guideModules, readGuideTopic, interfaceInstruction, type GuideTopic } from './skills.ts';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
import { smartClientGuideInstruction } from './smart-client-guide.ts';
// end
type NamedProject = {kind:'calculation'|'alarm'|'collection'|'datasource'|'client'; name:string};
// end

// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
const deliveries = ['plan-description','source-setup','plan-guide',
// end
'plan-progress','plan-design','solution-overview','project-overview',
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
  'variables','script','custom-alarm','alarm-events','alarm-rule','calc-trigger','collection-point',
  'point-value','source-binding','source-subscription','saved-config','runtime','concept','focused'] as const;
// end

export type Delivery = typeof deliveries[number];
// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
export type SourceFields = {ip?:string; port?:string; database?:string};
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
export const fieldOptions = {
// end
  'source-setup':['port','defaultPort','ip','database'],
  'collection-point':['device','registerAddress','register'],
  'calc-trigger':['interval'],
} as const;
export type AnswerField = (typeof fieldOptions)[keyof typeof fieldOptions][number];
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
export type SourceEdit = {providerQuote?:string; clearProvider?:boolean; clear?: (keyof SourceFields)[]};
// end

// end
export type Receipt = {provider?:string; sourceFields?:SourceFields; kind:'source-guide'|
// end
// end
'configuration'|'observation'|'binding'|'variables'|'draft'|'saved'|'events'|'no-events'|'app-events'|'app-query'; projectId:string; point?:string; count?:number; app?:string; recovered?:boolean};
// end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
// modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 方案分支续问复核
export type PriorTurn = {planningContext?:string;workspaceAction?:import('./plan-background.ts').WorkspaceAction;delivery?:Delivery; guide?:GuideTopic; object?:string; question:string; parentQuestion?:string; entry:Context['kind']; projectId:string; basis:string[]; continuity?:string; receipt?:Receipt; planningHistory?:string[]};

export function planningExcerpt(text:string, limit:number) {
  if (text.length <= limit) return text;
  const head = Math.floor(limit / 2);
  return text.slice(0,head) + '\n…\n' + text.slice(-(limit - head - 3));
}

// Only the turns selected for the current design question can supply prior requirements.
export function planningHistory(decision:TurnDecision, selected:PriorTurn[]) {
  if (decision.kind !== 'plan-design' || decision.systemRoadmap ||
      !selected.some(turn => turn.delivery === 'plan-design')) return;
  const words = [...new Set(selected.flatMap(turn => [...(turn.planningHistory ?? []), turn.question]))];
  return words.length <= 6 ? words : [words[0], ...words.slice(-5)];
}
// end
// end
// end
// end
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
export type TurnDecision = {description?:string; taskReference?:string; sourceFields?:SourceFields; sourceEdit?:SourceEdit; answerField?:AnswerField; kind:Delivery;
// end
// end
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
 guide?:GuideTopic; project?:NamedProject; usesSelection?:boolean;
 // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
 systemRoadmap?:boolean;
 // end
 // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
 exampleRequested?:boolean;
 scriptDelivery?:ScriptDelivery;
// end
 // end
 // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
 connection?: {role:'alias'|'source'; name:string};
 // end
 turns:number[]; point?:string; parts?: {question:string; decision:TurnDecision;fromPart?:number}[]};
// end
// end


// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
import {readScriptDelivery,scriptDeliveryInstruction,type ScriptDelivery} from './script-delivery.ts';
export const deliveryInstruction = scriptDeliveryInstruction+
// end
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  smartClientGuideInstruction+
  '智能客户端追问报警词条、报警阈值或恢复规则用 alarm-rule，绑定来源需唯一。点名按当前用户明确指定的报警词条确定，不把工程变量别名当作报警词条。'+
  '智能客户端的全部工程变量、总数、哪些静态未见引用选 variables，不局限于当前文件。追问单点时沿用明确的工程、文件与点名，不得把静态未发现引用判成可删除。若同时问单点和全案，按范围分别查询。'+
  // end
  // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
  '当前入口为 smart-client 时，问实际页面、选区的变量、数据源、点、哪个计算脚本读了哪些点、结果写到哪里或报警来源，属于 saved-config，usesSelection=true，省略通用 guide。问发布、目标 App 装载版本、当前取数、计算输入输出实测或生效情况属于 runtime。要求同时查绑定和运行时分列两项，普通用法保持 concept。'+
  // end
  // end
  // modified by jinlong.feng at 2026-11-26 接口问答按项取证
  interfaceInstruction+
  // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  '用户可以随时探索、比较、换话题或回到旧任务，不需要先说明或切换方案目标。用户问做法时依据这轮所在的业务步骤，不要求已建工程或选择编辑器。'+
  '对 concept/focused 标注 usesSelection 布尔值：本轮询问当前打开、选中的实际对象或依赖其内容时才为 true；通用用法、假设、比较、明确谈别处时为 false。用户提到的工程类型优先于入口。只在用户询问某个模块操作或接口用法时填 guide:{module,section?,symbol?}，模块可选 '+guideModules.join('/')+'。section 仅用于计算的 globalVars/dataAccess/periods/APIs/systemScripts/dataChanges/conditions/functions/npm/normal/python。涉及工程内引用平台源用 dataAccess。symbol 按本轮操作选已知计算接口，如读取关系库 SQLQuery。其他问题不强选资料。问法可只用上轮对象而转为全新的操作。'+
  '用户明确指定某个真实工程的名称且要读取、使用该工程内容时，提供 project:{kind,name}，kind 为 calculation/alarm/collection/datasource/client，name 从本轮逐字摘工程名。仅举例、工程类型和点名不用 project。'+
  // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
  '说明脚本怎样使用数据源时，可附 delivery.connection:{role:"alias"或"source",name:"原文"}。alias 仅指用户明确指定的计算工程内连接名，source 指平台数据源工程名。依当轮及 turns 所指用户原话选最新有效值。数据库类型、库名、地址、猜测、已撤销名称及助手自举的例名都不填。'+
  '索取接口调用示例或把用户的实参代入上轮示例，属于用法指导 concept，附 guide、usesSelection 和用户已定的 connection。用户明确要为实际工程编写有业务逻辑的脚本才选 script。承接已有接口指引且选择 script 时，必须填 scriptPurpose：example 表示演示接口用法，project 表示交付工程业务脚本。'+
  // end
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  '你决定本轮用户希望收到的交付物。必须返回 delivery:{kind,quote,turns,point?,usesSelection?,guide?,project?}，guide、project 和 usesSelection 填在 delivery 内。对比多个计算菜单时 guide.sections 填多个菜单。quote 逐字复制当前 question 全文，turns 是本轮需要引用的 recentTurns 序号，独立的新任务用 []。' +
// end
  '工程入口、上轮工具和长期目标只用于了解上下文。按用户原话确定各项交付物，绝不因为某工程、点、变量、报警、报表出现在问题里而转为方案规划。' +
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  'plan-guide 仅用于用户要制定或推进实际个人方案、续做操作步骤或确认刚询问的方案决定，用 planTask 描述。planTask.format 默认 steps，明确只要下一步或续做时问下一步取 next，只问当前方案的具体数据源取 source，明确追查工程引用依据取 evidence，认可上次回读限值取 confirmation。plan-progress 用于询问本方案做到哪里、已完成和待核实的事项，只读取进度，不更新目标。' +
// end
  'plan-design 是一般性方案路线咨询。solution-overview 和 project-overview 分别用于明确请求整套方案关系及整个工程总体逻辑。' +
  // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
  '用户问搭建一套系统、整体实施范围或从头到交付的路线，用 plan-design，planScope 填 system。即使用户说“我想做”，咨询建设方法也属于设计。仅咨询局部路径、候选工程或某一步时填 targeted。' +
  // modified by jinlong.feng at 2026-11-26 方案分支续问复核
  '当用户用短句选定、调整刚讨论的实施分支或展示方式并希望继续获得指导，用 plan-design、planScope targeted，turns 引用提出业务需求和提供该选项的相关轮次。依据用户原话区分沿用的输入、业务结果与最新选择。仅选择设计路线无需写入个人方案任务。明确另问工程事实、脚本、进度或新业务时按新意图。' +
  // end
  // end
  'variables 是列举当前工程已保存的变量，单个对象使用对应配置或运行交付类别。custom-alarm 是编写或续写报警工程的自定义报警脚本，其他编写脚本用 script。' +
// modified by jinlong.feng at 2026-11-25 目标报警实例事件查询
  'alarm-events 查询目标报警实例的实际发生、恢复时间或活动报警。只有明确要求重看本段对话先前的采样联查回执才用 focused 和 read_alarm_samples。' +
// end
  '“这个点”“刚才那条”根据近期问题及已核对的结果选择 turns 序号。只有客户明确提供完整点名时才复制到 point。已核对的唯一点可以通过 turns 承接，不编造名称。' +
  // modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
'按需要的交付物细分：alarm-rule 查已保存的报警条件和限值；calc-trigger 核对已有计算脚本的调度方式、执行间隔、周期、触发条件或事件时机；完整脚本名摘入 point；collection-point 查采集点的设备、寄存器或地址；point-value 查某个采集点的实测值。source-binding 查平台源的数采目标；source-subscription 查该源实时订阅的配置和实收更新。'+
  '优先采用上述专门类别，适用专门类别时不能用通用类别。其余保存配置用 saved-config；其他目标实例实测用 runtime；概念、用法和机制解释用 concept。只在这些类别及已有专门类别都不适合时用 focused。point 也可摘录本轮完整脚本名称。'+
  '同时明确要求多项独立交付时，顶层 kind 填第一项，并返回 delivery.parts 数组，每项 {kind,quote,turns,point?}，quote 按顺序逐字切分本轮，覆盖全文，可包含连接词。若该项用代词承接同一消息中前项的对象，设置 fromPart 为前项序号（从1开始）。同类不同对象也应分项。一个交付的多个字段或约束属于同一项。'+
  // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
  'requestedOutputs 是按本轮原话单独核对的交付清单。超过一项时按清单顺序分别返回 parts，每项用 output 标明对应序号（从1起），保留各自的交付类别、参数和所需资料。先配置再使用也要一次交齐。示例若可用占位数据完成，按用法指导选择接口及宿主，不要求用户先到某个工程。'+
  // end
// end
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
  'plan-description 仅在用户明确说明或更改整套方案的总体用途时选择；description 逐字摘录用途。提出具体工作时不改方案说明。整体用途只是背景，不表示用户要推进该任务。'+
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
  'source-setup 用于如何新建或配置平台数据源工程及其数据库连接；未明确指定客户端等消费工程时，创建某种数据库的数据源指平台数据源工程。刚确认工程类型的短答承接上轮 source-setup，并引用其 turns。询问如何配置只交付指南，不能声称已建成。已有工程绑定、订阅、运行取证按各自类别。'+
  'source-setup 时把本轮用户明确指定用于连接的服务器 IP、端口、数据库名逐字放入 delivery.sourceFields 的 ip、port、database 字符串字段。未给、否定、仅举例、有歧义的值和登录凭据均省略，默认值不填。'+
// end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  'source-setup 选择类型、更换类型或回答类型追问时，把本轮最终选中的数据库名称原文写在 delivery.providerQuote；否定、比较、举例、未决定的类型不能当作选中。明确撤销某字段或改用默认时，在 delivery.clearFields 中以字段 provider/ip/port/database 为键、包含撤销含义的本轮原话为值，不把旧值列入 sourceFields。补充、纠正和问现有连接都用 turns 引用最近一轮相关设置，即使上轮还没选定类型；另建一个独立连接时不引用。'+
// end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  '只询问一个具体字段时填 delivery.answerField，即使用户没说“只”：数据源当前端口 port、表单默认端口 defaultPort、服务器 ip、库名 database；数采所属设备 device、寄存器名称 register、寄存器地址 registerAddress；已保存脚本执行间隔 interval。完整操作、多个字段或不限字段的触发配置填 full。这三种 kind 必须选一个 answerField。问需要什么连接参数与提供参数均为 full。写在 delivery 上，多个交付各自标注。'+
// end
  '继续另一项已记录任务时 plan-guide 的 taskReference 逐字摘录本轮明确指向那项工作的词组；只可在本对话有该任务或用户明确点名时续做。'+
// end
// end
  '短答只承接实际提出追问的上一轮。没有活动目标且明确要开始方案时 planTask.action=start，已有并要续做时为 continue。planTask.input 是单个字符串，不是数组；工程入口不能证明输入来源。除 plan-guide 外省略 planTask。';

// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
// Validate values against the current utterance before carrying them into native form guidance.
function sourceFieldsFrom(raw:unknown, question:string):SourceFields|undefined {
  if (!raw || typeof raw !== 'object') return;
  const fields:SourceFields = {};
  function valueOf(key:keyof SourceFields, allowed:RegExp) {
    const value = (raw as Record<string,unknown>)[key];
    if (typeof value !== 'string' || value.length > 64 || !allowed.test(value)) return;
    const literal = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const boundary = key === 'ip' || key === 'port' ? '[a-zA-Z0-9_.]' : '[a-zA-Z0-9_-]';
    if (new RegExp('(?<!'+boundary+')'+literal+'(?!'+boundary+')').test(question)) return value;
  }
  const ip = valueOf('ip', /^(?:\d{1,3}\.){3}\d{1,3}$/);
  if (ip && ip.split('.').every(part=>Number(part)<=255)) fields.ip = ip;
  const port = valueOf('port', /^[1-9]\d{0,4}$/);
  if (port && Number(port)<=65535) fields.port = port;
  const database = valueOf('database', /^[\p{L}_][\p{L}\p{N}_-]*$/u);
  if (database) fields.database = database;
  return Object.keys(fields).length ? fields : undefined;
}
// end
export function readTurnDecision(raw:any, quotedQuestion:string, turns:PriorTurn[], restore:(s:string)=>string):TurnDecision {
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
  if (Array.isArray(raw?.parts) && raw.parts.length) {
    if (raw.parts.length>12) throw Error('一次最多校验十二项独立交付。');
    const parts:NonNullable<TurnDecision['parts']>=[];
    let position=0;
    // Permit omitted punctuation and conjunctions at clause boundaries, never omitted business content.
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    const gap=/^(?:[\s\p{P}]|再|然后|以及|同时|顺便|并且|并|还要|还|也|和|另外|请分别|分别)*$/u;
// end
    for (const item of raw.parts) {
      const quote=typeof item?.quote==='string' ? item.quote.trim() : '';
      const start=quotedQuestion.indexOf(quote,position);
      if (!quote || item.parts?.length || start<0 || !gap.test(quotedQuestion.slice(position,start)))
        throw Error('parts.quote 逐字摘录并按顺序覆盖本轮全部问题。');
      const decision=readTurnDecision({...item,parts:undefined},quote,turns,restore);
      let fromPart=item.fromPart ?? undefined;
      if (fromPart!==undefined && (!Number.isInteger(fromPart) || fromPart<1 || fromPart>parts.length))
        throw Error('fromPart 仅可指向本问题内的前项，从1计数。');
      if (!fromPart && !decision.point && typeof item.point==='string') {
        const previous=parts.map((p,index)=>p.decision.point===restore(item.point) ? index+1 : 0).filter(Boolean);
        if (previous.length===1) fromPart=previous[0];
      }
      parts.push({question:restore(quote),decision,...(fromPart && {fromPart})});
      position=start+quote.length;
    }
    if (!gap.test(quotedQuestion.slice(position))) throw Error('本轮末尾仍有未覆盖的交付。');
    return {...parts[0].decision,parts};
  }
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  const normalizedEnd = (value:string) => value.trim().replace(/[？?]$/, '?');
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  const currentQuestion = raw?.questionRef === 'current' && raw.quote === undefined;
  if (!raw || !deliveries.includes(raw.kind) || !currentQuestion && (typeof raw.quote!=='string' || normalizedEnd(raw.quote)!==normalizedEnd(quotedQuestion)))
// end
// end
    throw Error('请给出有效的 delivery.kind，并把当前 question 全文逐字复制到 delivery.quote。');
  const indices:unknown=raw.turns ?? [];
  if (!Array.isArray(indices) || indices.some(i=>!Number.isInteger(i) || i<1 || i>turns.length))
    throw Error('delivery.turns 必须引用本轮可见的 recentTurns 序号。');
  // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
  if (raw.kind === 'script') {
    const priorGuide = indices.map(i=>turns[i-1].guide).findLast(guide=>guide?.symbol);
    if (raw.scriptPurpose === 'example') {
      raw = {...raw, kind:'concept', usesSelection:raw.usesSelection === true, guide:raw.guide ?? priorGuide};
    } else if (priorGuide && raw.scriptPurpose !== 'project') {
      throw Error('本轮承接了接口示例。请判断要修改调用示例（concept，保留相应 guide）还是交付实际工程脚本（script，scriptPurpose=project）。');
    }
  }
  // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  const pointQuote = typeof raw.point === 'string' ? raw.point.trim() : '';
  const tokens = quotedQuestion.match(/@(?:variable|point|source|function):[a-z0-9]+/g) ?? [];
  const matchingTokens = [...new Set(tokens.filter(token=>token.split(':')[1] === pointQuote))];
  const point = pointQuote && pointQuote.length <= 200 && quotedQuestion.includes(pointQuote)
    ? restore(matchingTokens.length === 1 ? matchingTokens[0] : pointQuote) : undefined;
// end
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
  const literal=(field:unknown) => typeof field==='string' && field.trim() && field.length<=700 &&
    quotedQuestion.includes(field.trim()) ? restore(field.trim()) : undefined;
  const description=raw.kind==='plan-description' ? literal(raw.description) : undefined;
  if (raw.kind==='plan-description' && !description) throw Error('description 必须逐字摘录本轮明确给出的整体用途。');
  const taskReference=raw.kind==='plan-guide' ? literal(raw.taskReference) : undefined;
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  const guidance = raw.kind === 'concept' || raw.kind === 'focused';
  const guide = guidance ? readGuideTopic(raw.guide,quotedQuestion) : undefined;
  // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
  const connectionRole = raw.connection?.role;
  const supplied = raw.connection?.name;
  const connectionName = typeof supplied === 'string' ? restore(supplied.trim()) : '';
  const citedQuestions = [restore(quotedQuestion), ...indices.map(i => turns[i - 1].question)];
  // The native 名称 field accepts up to 64 letters, digits and underscores.
  const connection = guidance && (connectionRole === 'alias' || connectionRole === 'source') &&
    /^(?=.{1,64}$)[\p{L}_][\p{L}\p{N}_]*$/u.test(connectionName) &&
    citedQuestions.some(text => new RegExp('(?<![A-Za-z0-9_])' + connectionName + '(?![A-Za-z0-9_])').test(text))
    ? {role:connectionRole, name:connectionName} : undefined;
  // end
  const projectName = literal(raw.project?.name);
  const project = projectName && !['plan-description','plan-progress','plan-guide','plan-design','source-setup'].includes(raw.kind) &&
    ['calculation','alarm','collection','datasource','client'].includes(raw.project?.kind)
    ? {kind:raw.project.kind, name:restore(projectName)} : undefined;
// end
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
  const sourceFields = raw.kind==='source-setup' ? sourceFieldsFrom(raw.sourceFields,quotedQuestion) : undefined;
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  const supported:readonly string[] = fieldOptions[raw.kind as keyof typeof fieldOptions] ?? [];
  const answerField:AnswerField|undefined = supported.includes(raw.answerField) ? raw.answerField : undefined;
  const providerQuote = raw.kind==='source-setup' ? literal(raw.providerQuote) : undefined;
  const clear = raw.kind==='source-setup'
    ? (['ip','port','database'] as const).filter(key=>literal(raw.clearFields?.[key]) && !sourceFields?.[key])
    : [];
  return {kind:raw.kind,turns:[...new Set<number>(indices)].sort((a,b)=>a-b),point, ...(sourceFields && {sourceFields}),
    // modified by jinlong.feng at 2026-11-26 整套系统方案规划与验收
    ...(raw.kind === 'plan-design' && raw.planScope === 'system' && {systemRoadmap:true}),
    // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    ...(guide && {guide}), ...(project && {project}),
    // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
    ...(guidance && raw.exampleRequested===true && {exampleRequested:true}),
    ...(guidance && !project && raw.usesSelection===false && readScriptDelivery(raw.scriptDelivery) && {scriptDelivery:readScriptDelivery(raw.scriptDelivery)}),
// end
    // end
    // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
    ...(connection && {connection}),
    // end
    ...(guidance && (typeof raw.usesSelection === 'boolean' || guide) && {usesSelection:raw.usesSelection === true}),
// end
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
    ...(answerField && {answerField}), ...(raw.kind==='source-setup' && {sourceEdit:{providerQuote,clear,clearProvider:Boolean(literal(raw.clearFields?.provider))}}),
// end
// end
// end
    ...(description && {description}),...(taskReference && {taskReference})};
// end

// end

}

export function relevantTurns(decision:TurnDecision, history:PriorTurn[], alarmProject?:string) {
  return decision.turns.map(i=>history[i-1]).filter(turn=>!alarmProject ||
    (turn.entry!=='alarm' || turn.projectId===alarmProject) &&
    (!turn.receipt?.projectId || turn.receipt.projectId===alarmProject));
}

export function referencedPoint(decision:TurnDecision, selected:PriorTurn[]) {
  const points=new Set(selected.map(turn=>turn.receipt?.point).filter((p):p is string=>Boolean(p)));
  return decision.point ?? (points.size===1 ? [...points][0] : undefined);
}
// end
