// modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
// Source baseline: KF 3.6 development UI, saved-object readers, and the ordinary-user water station walkthrough.
const skills = {
  solution: [
    '方案与续做',
    // modified by jinlong.feng at 2026-11-21 KF方案起步与开发流程指导
    '打开开发助手，首次使用先创建个人方案。在对话中说明已有输入和交付目标，或在「工程工具 → 方案起步」选择条件。切换工程后可在「历史」选回原方案的对话。',
    // end
    '先列输入、生产者、消费者与验收条件，确认提议后再读回清单版本。',
  ],
  collection: [
    '数采配置',
    // modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
    '先在数采工程的「数采设备」选择与设备协议和运行平台匹配的驱动，按仪表通信设置填写网络地址、端口与设备参数。再在「数采变量」新建测量点，选择该设备，对照厂家的寄存器表核对寄存器区、起始地址、地址编号方式及驱动支持的数据类型。多寄存器数据还要核对字序。需要把原始读数换算成工程值时，在变量编辑中核对数据转换设置；使用线性转换时填写原始值与工程值各自的上下限，按比例和偏移映射。若设备已直接返回工程值，则无需重复换算。保存后重新打开变量核对，并用已知输入比较目标 App 的读数。',
    // end
    '在目标数采 App 的监视中核对值、质量和源时间；设备列表只能证明配置存在。',
  ],
  datasource: [
    '数据源与接口',
    '数据源管理 → 单选工程，核对适配器类型。工程内连接另查本地别名和目标实例。',
    '实时订阅、查询与写回分别核验；点名相同仍需核对来源。',
  ],
  calculation: [
    '计算脚本',
    '计算管理 → 工程 → 脚本，按触发方式选择周期性或请求式计算脚本。',
    '先核对宿主、连接别名和显式读写。保存后重读，再用已知输入核对目标实例的输出。',
  ],
  alarm: [
    '报警',
    '报警工程 → 数据源管理，核对别名；数据词典 → 编辑 → 报警属性，核对阈值、优先级和延时。',
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    '网络模式走 MQTT 时，逐项核对数采点转发开关、发布主题、代理地址与端口、报警工程的订阅配置和事件源关联。接口能读到实时值仍需验证订阅。用授权测试点触发和恢复，在事件源和客户端报警窗核对点名、值和时间。',
// end
  ],
  page: [
    '二维客户端',
    '客户端工程 → 页面管理，点击页面名打开独立编辑标签，单选控件。',
    '核对控件名称、绑定或脚本路径。运行画面需要单独打开目标客户端 App 验证。',
  ],
  scene: [
    '3D 客户端',
    '客户端工程 → 3D资源管理，双击场景，在新标签页核对场景文件。',
    // modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
    '在原生 3D 编辑器打开目标场景并单选模型，然后点开发助手核对。分别查看 Center 场景文件、编辑器现场和选中对象坐标。运行时绑定另在目标客户端验证。',
    // end
  ],
  report: [
    '趋势与报表',
    '客户端工程 → 报表库 → 报表名，选择工作表中的目标单元格。',
    // modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
    // modified by jinlong.feng at 2026-11-20 KF助手现场证据补验
    '选中单元格后点“工程工具 → 追踪上游”。自定义数据集按标识追到请求式计算脚本。打开该脚本的工程工具可取“报表数据集脚本示例”。核对查询条件的 RequestType、InParam 及返回行中的字段，最后在运行报表读取目标格。',
    // end
    // end
  ],
  runtime: [
    '发布与联调',
    '开发中心工程列表发布或更新。运维中心 → 运维节点管理 → 目标节点，按 App 核对部署与进程。',
    '节点部署报告、加载版本、业务样本与运行页面分别核验。只有进程状态时保留业务结果未知。',
  ],
};
export const waterSteps = [
  [
    '数采',
    '在数采设备中选择测试驱动，建立压力输入点和可写的结果点。',
    '在目标数采监视中分别核对点名、读写类型、源时间和质量。',
  ],
  [
    '实时数据源',
    '新建工业数据源，选择测试数采工程和实例。在计算工程内建立连接别名。',
    '从客户端或计算侧读同一别名映射的源点，记录点名和时间。',
  ],
  [
    '计算',
    '在周期性脚本按有效采样周期读压力，累计五次有效样本后将均值写回独立结果点。',
    '先验证样本不足和坏质量，再用两组已知输入复算均值，记录写回值与时间。',
  ],
  [
    '报警',
    '将压力点加入报警词典，启用高限报警。本案例测试高限为 600 kPa，延时、死区均为零。',
    '在测试数据上分别给出 600 和 560 kPa，核对发生和恢复事件、源点与事件时间。',
  ],
  [
    '客户端',
    '在工程变量中映射输入与结果点，在页面绑定文字控件；给报警窗配置独立的报警事件源。',
    '在编辑器单选控件核对引用，给运行账号配置页面访问权限。',
  ],
  [
    '发布与联调',
    '从各工程列表发布或更新，在运维节点按目标 App 部署并启动，再重新打开运行客户端。',
    '同时核对压力、均压、报警发生与恢复。记录节点、App、时间与画面，逐项确认方案清单。',
  ],
];
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
// Database types and default ports follow the native DataSourceView creation form.
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
const databasePorts: Record<string,number> = {DM:5236, PostgreSQL:5432, MySQL:3306, Oracle:1521,
  SQLServer:1433, Redis:6379, MongoDB:27017, Tdengine:6041};
const databaseNames: Record<string,string> = {'达梦':'DM', 'SQL Server':'SQLServer',
  ...Object.fromEntries(Object.keys(databasePorts).map(key=>[key,key]))};
import type {AnswerField,Receipt,SourceEdit,SourceFields} from './authoring-intent.ts';
// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
export function mentionedDatabases(text:string) {
// end
  return [...new Set(Object.entries(databaseNames).filter(([name])=>
    new RegExp('(?<![a-zA-Z0-9_])'+name+'(?![a-zA-Z0-9_])','i').test(text)).map(([,type])=>type))];
}
export function sourceSetupReference(question:string, history:string[], fields:SourceFields = {}, references:Receipt[] = [],
  edit?:SourceEdit, answerField?:AnswerField) {
  const previous = references.findLast(item=>item.kind==='source-guide');
  const mentioned = mentionedDatabases(question);
  const chosen = edit?.providerQuote ? mentionedDatabases(edit.providerQuote) : [];
  let provider = chosen.length===1 ? chosen[0] : undefined;
  if (!edit && mentioned.length===1) provider=mentioned[0];
// modified by jinlong.feng at 2026-11-25 对话参数修订与按需取值
  if (!provider && !edit?.clearProvider && (!mentioned.length || mentioned.length===1 && mentioned[0]===previous?.provider)) {
// end
    provider=previous?.provider;
    if (!previous && !edit) {
      const candidates = history.slice().reverse().map(mentionedDatabases).find(names=>names.length);
      if (candidates?.length===1) provider=candidates[0];
    }
  }
  const sourceFields:SourceFields = {...previous?.sourceFields, ...fields};
  for (const key of edit?.clear ?? []) delete sourceFields[key];
  if (!provider) {
    const supplied = [sourceFields.ip && 'IP `'+sourceFields.ip+'`',sourceFields.port && '端口 `'+sourceFields.port+'`',
      sourceFields.database && '数据库名 `'+sourceFields.database+'`'].filter(Boolean).join('、');
    const prompt = '你要连接哪种数据库或工业数据源？';
    return {provider,sourceFields,text:supplied ? '已记下'+supplied+'。'+prompt :
      '在开发中心打开「数据源管理」，点击「新建工程」，选择数据源类型。'+prompt};
  }
  const defaultPort=databasePorts[provider];
  const hasDatabaseName=provider!=='Redis';
  if (!hasDatabaseName) delete sourceFields.database;
  let text:string;
  switch (answerField) {
    case 'defaultPort': text=String(defaultPort)+'。'; break;
    case 'port': text=sourceFields.port ? sourceFields.port+'。' : '默认 '+defaultPort+'。'; break;
    case 'ip': text=sourceFields.ip ? sourceFields.ip+'。' : '还没有指定服务器 IP。'; break;
    case 'database': text=!hasDatabaseName ? provider+' 的这个表单无需填写数据库名。'
      : sourceFields.database ? sourceFields.database+'。' : '还没有指定数据库名。'; break;
    default: {
      const address=sourceFields.ip ? 'IP 填 `'+sourceFields.ip+'`' : '填写数据库服务器 IP';
      const port=sourceFields.port ? '端口填 `'+sourceFields.port+'`' : '端口按实际监听值填写（默认 **'+defaultPort+'**）';
      const database=sourceFields.database ? '数据库名填 `'+sourceFields.database+'`' : '填写实际数据库名';
      text=['**新建 '+provider+' 数据源工程**',
        '1. 在开发中心打开「数据源管理」，点击「新建工程」，数据源类型选 **'+provider+'**，填写工程名称。',
        '2. 在「数据源配置」中，'+[address,port,...(hasDatabaseName?[database]:[])].join('，')+'。',
        '3. 在「连接配置」中填写数据库用户名和密码，点击「测试连接」。测试成功后点「确定」保存。'].join('\n\n');
    }
  }
  return {provider,sourceFields,text};
}
// end
const byKind: Record<string, keyof typeof skills> = {
  general: 'solution',
  collection: 'collection',
  datasource: 'datasource',
  calculation: 'calculation',
  period: 'calculation',
  request: 'calculation',
  alarm: 'alarm',
  client: 'page',
  page: 'page',
  scene: 'scene',
  report: 'report',
};
// modified by jinlong.feng at 2026-11-23 KF方案理解与计算工程开发
import { calcMenuGuide } from './calc-config.ts';
// modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
import { isSmartClientGuideSection, smartClientGuide } from './smart-client-guide.ts';
// end
export function readSkill(kind: string, topic?: string, calcMenu?: string) {
  const menu = kind === 'calculation' && !topic && calcMenuGuide(calcMenu);
  if (menu) return { version: 'KF3.6/2026-11-23', title: menu[0], steps: [menu[1]] };
  // end

  if (topic === 'water')
    return {
      version: 'KF3.6/2026-11-20',
      title: '供水站 · 从空工程到联调',
      steps: waterSteps.map(
        ([name, action, verify], i) => i + 1 + '. ' + name + ' · ' + action + ' 验证：' + verify,
      ),
    };
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  if (kind === 'smart-client' && !topic) return smartClientGuide();
  // end
  const selected = topic === 'runtime' ? 'runtime' : (byKind[kind] ?? 'solution');
  const [title, action, verify] = skills[selected];
  return { version: 'KF3.6/2026-11-20', title, steps: [action, verify] };
}
// end

// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
import { calcSectionGuide, namedCalcSections } from './calc-config.ts';
import { runtimeReference } from './calc-runtime.ts';

// modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
export const guideModules = ['collection','datasource','calculation','alarm','page','scene','report','runtime','smart-client'] as const;
// end
// modified by jinlong.feng at 2026-11-26 接口问答按项取证
import {canonicalSymbol,interfaceAnswer,type InterfaceQuestion} from './calc-runtime.ts';
export type GuideTopic = { module: (typeof guideModules)[number]; section?: string; sections?:string[]; symbol?: string; inquiry?:InterfaceQuestion };
export const interfaceInstruction='当用户要了解计算内置接口本身时，guide 内同时填写规范 symbol 和 inquiry:{aspect}。参数清单选 parameters，单个参数选 parameter 并给 position（从 1 起）或 parameterName，返回值和结果去向选 returns，可复制的单独调用例子选 demo。短句用近期相关接口消解指代，每轮重新判断 aspect。显式换接口采用新对象。问菜单操作、配置、已保存的工程自定义函数或编写实际业务脚本时省略 inquiry。';
// end

export function readGuideTopic(raw: unknown, question = ''): GuideTopic | undefined {
  if (!raw || typeof raw !== 'object') return;
  const topic = raw as GuideTopic;
  if (!guideModules.includes(topic.module)) return;
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  if (topic.module === 'smart-client') {
    const sections = [...new Set([
      topic.section, ...(Array.isArray(topic.sections) ? topic.sections : []),
    ].filter(isSmartClientGuideSection))];
    return { module: topic.module, ...(sections.length > 0 && { sections }) };
  }
  // end
  const calculation = topic.module === 'calculation';
  // modified by jinlong.feng at 2026-11-26 接口问答按项取证
  const symbol=calculation && typeof topic.symbol==='string' && /^[A-Za-z_$][\w$]{0,99}$/.test(topic.symbol) ?
    canonicalSymbol(topic.symbol) : undefined;
  const inquiry=topic.inquiry;
  if (symbol && inquiry && ['parameters','returns','demo','parameter'].includes(inquiry.aspect)) {
    const position=Number.isSafeInteger(inquiry.position) && inquiry.position!>0 ? inquiry.position : undefined;
    const parameterName=typeof inquiry.parameterName==='string' && /^[A-Za-z_$][\w$]*$/.test(inquiry.parameterName) ? inquiry.parameterName : undefined;
    if (inquiry.aspect!=='parameter' || position || parameterName)
      return {module:topic.module,symbol,inquiry:{aspect:inquiry.aspect,...(inquiry.aspect==='parameter' && {position,parameterName})}};
  }
  // end
  const sections = new Set(calculation ? namedCalcSections(question) : []);
  if (calculation && Array.isArray(topic.sections))
    for (const section of topic.sections) if (typeof section === 'string' && calcSectionGuide(section)) sections.add(section);
  return {
    module: topic.module,
    ...(calculation && typeof topic.section === 'string' && calcSectionGuide(topic.section) && {section: topic.section}),
    ...(sections.size > 0 && {sections:[...sections]}),
    // modified by jinlong.feng at 2026-11-26 接口问答按项取证
    ...(symbol && {symbol}),
    // end
  };
}

// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
import type { ExampleOptions } from './calc-runtime.ts';
// modified by jinlong.feng at 2026-11-25 多项交付与接口补查
export function topicGuide(topic: GuideTopic, display: ExampleOptions = {}, exampleFirst=false) {
  // modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导
  if (topic.module === 'smart-client') return smartClientGuide([topic.section, ...(topic.sections ?? [])]);
  // end
  // modified by jinlong.feng at 2026-11-26 接口问答按项取证
  if (topic.module==='calculation' && topic.symbol && topic.inquiry)
    return {version:readSkill('calculation').version,...interfaceAnswer(topic.symbol,topic.inquiry,display)};
  // end
// end
// end
  const sections = [...new Set([topic.section,...(topic.sections ?? [])])].flatMap(s => {
    const guide = calcSectionGuide(s);
    return guide ? [guide] : [];
  });
  const guide = readSkill(topic.module, topic.module === 'runtime' ? 'runtime' : undefined);
  const steps = sections.length ? sections.map(section=>section[1]) : [...guide.steps];
  if (topic.symbol) {
    // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
    const reference = runtimeReference('calculation', {symbol: topic.symbol}, display);
    if (reference.state === 'contract' && reference.signature && reference.usage) {
      // modified by jinlong.feng at 2026-11-25 多项交付与接口补查
      if (exampleFirst && reference.example) {
        const host=sections.filter(section=>section[0]!==calcSectionGuide('dataAccess')![0]).map(section=>section[0]);
        return {version:guide.version,title:[...host,topic.symbol+' 调用示例'].join(' · '),
          steps:['```js\n'+reference.example+'\n```', ...[reference.connectionGuide,reference.usage].filter((s):s is string=>Boolean(s))]};
      }
      // end
      if (reference.connectionGuide) {
        const setupIndex = steps.indexOf(calcSectionGuide('dataAccess')![1]);
        if (setupIndex >= 0) steps.splice(setupIndex, 1, reference.connectionGuide);
        else steps.push(reference.connectionGuide);
      }
      if (!reference.connectionGuide || !reference.example) steps.push(reference.signature);
      steps.push(reference.usage);
      // end
      if (reference.example) steps.push('```js\n'+reference.example+'\n```');
    } else {
      steps.push(...reference.lines.slice(0, 2));
    }
  }
  return {version: guide.version, title: sections.map(section=>section[0]).join('、') || guide.title, steps};
}
// end

// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
const scriptPurposes = {
  alarm:'根据点值判断报警和恢复',
  calculation:'按周期或请求计算并输出结果',
  interaction:'响应画面按钮或控件事件',
  report:'为报表准备数据',
};
export const scriptPurposeSchema = {
  type:'object',additionalProperties:false,required:['choices'],
  properties:{choices:{type:'array',minItems:2,maxItems:3,uniqueItems:true,
    items:{type:'string',enum:Object.keys(scriptPurposes)}}},
};
export function scriptPurposeQuery(raw:unknown) {
  const choices = (raw as {choices?:unknown})?.choices;
  if (!Array.isArray(choices) || choices.length < 2 || choices.length > 3 ||
      new Set(choices).size !== choices.length || !choices.every(k=>typeof k==='string' && Object.hasOwn(scriptPurposes,k)))
    throw Error('请选择两个或三个不同的脚本用途。');
  return {choices:choices as (keyof typeof scriptPurposes)[]};
}
export function scriptPurposeQuestion(choices:(keyof typeof scriptPurposes)[]) {
  return '你希望这个脚本实现什么效果？例如，'+choices.map(k=>scriptPurposes[k]).join('，或')+'。也可以直接描述其他用途。';
}
export function unspecifiedScriptGoal(question:string) {
  return /^(?:(?:请问|请|能不能|能否|可以|我想要?|我要|我需要|我打算|你能|你可以|帮我|给我|想要?)\s*)*(?:写|做|编写|开发|新建|生成|创建)(?:下|一下)?(?:一个|一段|个|段|份)?(?:新的?)?(?:自定义)?(?:JS|JavaScript)?脚本(?:可以吗|好吗|吗|吧)?[呢啊呀？?！!。\s]*$/i.test(question.trim());
}
// end
