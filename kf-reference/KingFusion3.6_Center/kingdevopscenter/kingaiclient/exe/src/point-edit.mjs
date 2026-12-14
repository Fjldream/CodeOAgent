// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
import { existsSync } from 'node:fs';
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
import { requestsAlarmArchive, requestsHistoryData } from './history-edit.mjs';
// end
// end

const fold = value => value.normalize('NFC').toLowerCase();

function mentions(message, name) {
  if (!name) return false;
  const text = fold(message), needle = fold(name);
  for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + needle.length)) {
    if (/[a-z0-9_]/.test(needle[0]) && /[a-z0-9_]/.test(text.charAt(i - 1))) continue;
    if (/[a-z0-9_]/.test(needle.at(-1)) && /[a-z0-9_]/.test(text.charAt(i + needle.length))) continue;
    return true;
  }
  return false;
}

function resolvePoint(points, name) {
  const key = fold(name.trim());
  const aliases = points.filter(p => fold(p.alias) === key);
  if (aliases.length) return aliases;
  return points.filter(p => fold(p.tag) === key || fold(p.source + '/' + p.tag) === key.replace(/\s*\/\s*/g, '/'));
}

function explicitNames(message, points) {
  if (!/(?:显示|展示|读取|绑定|绑点|接入|监控|show|display|read|bind)/iu.test(message) ||
      !/(?:实时|读数|点值|点位|绑点|变量|live|real[- ]?time)/iu.test(message) ||
      /(?:怎么|如何|能否|是否|解释|只改|仅改|不要改|为什么|how to)/iu.test(message)) return [];
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  return mentionedNames(message, points);
}

function mentionedNames(message, points) {
  // end
  const names = new Set();
  const qualifiedTags = new Set();
  const compact = fold(message).replace(/\s*\/\s*/g, '/');
  for (const point of points) {
    const qualified = point.source + '/' + point.tag;
    if (mentions(compact, qualified)) {
      names.add(qualified);
      qualifiedTags.add(fold(point.tag));
    }
  }
  for (const point of points) {
    if (qualifiedTags.has(fold(point.tag))) continue;
    if (mentions(message, point.alias)) names.add(point.alias);
    else if (mentions(message, point.tag)) names.add(point.tag);
  }
  // Preserve a literal identifier even when the model guessed a different existing alias.
  const named = /(?:显示|展示|读取|绑点|绑定|点位|变量)\s*[`“「"']?([a-z_][\w.-]*(?:\s*\/\s*[a-z_][\w.-]*)?)(?![\w.-])/giu;
  for (const match of message.matchAll(named)) names.add(match[1].replace(/\s*\/\s*/g, '/'));
  return [...names];
}

// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
export async function pointUsage() {
// end
  const compiled = new URL('../center/point-usage.cjs', import.meta.url);
  return existsSync(compiled) ? (await import(compiled.href)).default :
    await import('../../../devFront/src/ai-client/variable-usage.js');
}
// end

// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
export function savedSourceNames(bindings = {}) {
  if (Array.isArray(bindings.dataSources)) {
    const configured = capability => {
      const sources = bindings.dataSources.filter(row => row[capability]).map(({appId,source})=>({appId,source}));
      return sources.length ? sources : null;
    };
    const dataSources = bindings.dataSources.map(row => ({
      appId:row.appId, source:row.source,
      capabilities:['point','history','liveAlarm','alarmArchive'].filter(key => row[key]),
    }));
    return {dataSources,history:configured('history'),liveAlarm:configured('liveAlarm'),alarmHistory:configured('alarmArchive')};
  }
// end
  return {
    liveAlarm:bindings.liveAlarmSource?.source || (!Object.hasOwn(bindings,'liveAlarmSource') && bindings.alarm?.serverId) || null,
    alarmHistory:bindings.alarmArchive?.source || null,
    history:bindings.historySource?.source || (!Object.hasOwn(bindings,'historySource') && '沿用工程变量原有历史来源') || null
  };
}
const labelForSource = {liveAlarm:'实时报警',alarmHistory:'历史报警',history:'历史数据'};
function requiredSources(input, historyRequest, archiveRequest) {
  const names = new Set(input.sourceNeeds || []);
  if (input.pointIntent === 'none' && !names.size) return names;
  const text = input.message;
  if (!input.pointIntent && /咨询|解释|如何|怎么|为什么|是否|样式|布局|颜色|只改|保留.*报警/.test(text) &&
      !/(接入|订阅|查询并|新增.*报警)/.test(text)) return names;
  if (historyRequest) names.add('history');
  if (archiveRequest) names.add('alarmHistory');
  if (input.pointIntent === 'liveAlarm' || /订阅.{0,8}报警|实时(?:报警|告警)|当前(?:报警|告警)/.test(text)) names.add('liveAlarm');
  return names;
}
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
export function pointQuestion(tag, candidates, retry) {
  const options=candidates.map(p=>({label:p.alias,detail:p.source+' / '+p.tag,value:p.alias}));
  return {message:(retry?'这条回答还不能确定点位。':'')+'多个工程变量来自同名点「'+tag+'」，本次要用哪一个？',
    clarification:{kind:'point',key:tag,options}};
}

// end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
import { ModelDocumentError, repairDocument } from './chat.mjs';
// end
export async function generatePointEdit(model, input, project, originalSource = input.source, range) {
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  if (input.planEvents && input.onDelta) {
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const {clarificationIssue, plannerQuestion, readDecisions, resolveQuestionPoints} = await import('./edit-clarification.mjs');
    // end
    const decisions = readDecisions(input.decisions);
    const points = project.bindings?.variables || [];
    if (decisions.length) {
      const resolved = resolveQuestionPoints(input.message, points, decisions, true);
      if (resolved.question) return resolved.question;
      input = {...input, message:resolved.goal};
    }
    const notify = input.onDelta;
    // modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
    const brief = await repairDocument(async request => {
      const result = await model(request);
      if (!['edit','clarify','answer'].includes(result?.intent) || typeof result.message !== 'string' ||
          !result.message.trim() || result.message.length > (result.intent === 'answer' ? 12000 : 4000))
        throw new ModelDocumentError('请返回本轮的 intent 和具体修改说明、答复或业务选择。');
      if (result.intent === 'clarify') {
        const issue = clarificationIssue(result,decisions);
        if (issue) throw new ModelDocumentError(issue);
      }
      return result;
    }, {...input, stage:'brief', projectPoints:points.slice(0,64).map(
      ({alias,tag,source}) => ({alias,tag,source})), onDelta:undefined,
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
      onPlanPreview:message => notify('', {activity:'plan-preview', message}),
      // end
      onProcessing:() => notify('', {activity:'processing', operation:'plan'})}, notify);
    input.signal?.throwIfAborted();
    // end
    if (brief.intent === 'clarify') return plannerQuestion(brief, new Map());
    if (brief.intent === 'answer') return {message:brief.message};
    const writeModel = model;
    let started = false;
    model = request => {
      if (!started) {
        notify('', {activity:'plan', message:brief.message.trim()});
        started = true;
      }
      notify('', {file:input.file, operation:'patch'});
      return writeModel({...request, message:request.message+'\n本轮修改计划：'+brief.message});
    };
  }
  // end
  const generate = request => repairDocument(model,request,input.onDelta);
// end
// end
  if (project.template !== 2) return generate(input);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
  const points = (project.bindings?.variables || []).map(({alias, tag, source, appId, type, unit, label}) =>
    ({alias, tag, source, ...(type && {type,unit,label}), ...(Array.isArray(project.bindings.dataSources) && appId && {appId})}));
  // end
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const selectedReads = input.selectedReads;
  const historyRequest = selectedReads ? selectedReads.includes('history') :
    input.pointIntent ? input.pointIntent === 'history' : requestsHistoryData(input.message);
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
  // A plan may name a UI field as if it were a requested physical point.
  // Preserve genuine missing names from the customer so the editor can report them.
  const requestedNames = input.pointNames?.filter(name =>
    !input.goal || resolvePoint(points, name).length || mentions(input.goal, name));
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const archiveRequest = selectedReads ? selectedReads.includes('alarmHistory') :
    input.pointIntent === 'alarmHistory' || (!input.pointIntent && requestsAlarmArchive(input.message) && !historyRequest);
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const alarmOnly = selectedReads ? !historyRequest && !selectedReads.includes('realtime') :
    archiveRequest || ['liveAlarm','none'].includes(input.pointIntent);
  const expected = alarmOnly ? [] : requestedNames?.length ? [...requestedNames] :
// end
    historyRequest ? mentionedNames(input.goal || input.message, points) : explicitNames(input.goal || input.message, points);
  // end
  // end
// end
  // end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  const configuredSources = savedSourceNames(project.bindings);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  if (Array.isArray(project.bindings?.dataSources) || Object.hasOwn(project.bindings || {},'historySource') || Object.hasOwn(project.bindings || {},'liveAlarmSource')) {
// end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    const needed = selectedReads ? selectedReads.filter(read=>read in labelForSource) : requiredSources(input,historyRequest,archiveRequest);
    const missing = [...needed].filter(key=>!configuredSources[key]);
// end
    if (missing.length) return {message:'本工程还没有指定'+missing.map(key=>labelForSource[key]).join('、')+'来源。请在「数据源管理」选择要使用的数据源并保存。'};
  }
  if (historyRequest && !expected.length) {
// end
    const usage = await pointUsage();
    const aliases = usage.pointNamesInFile({[input.file]:originalSource}, input.file);
    if (aliases.length === 1) expected.push(aliases[0]);
    else if (aliases.length > 1) return {message:'该组件引用多个工程变量，请指定要查询历史的变量：' + aliases.join('、') + '。'};
    else if (points.length === 1) expected.push(points[0].alias);
  }
  // end
  const mentioned = points.filter(p => mentions(input.message, p.alias) || mentions(input.message, p.tag));
  const catalog = [...new Set([...mentioned, ...points])].slice(0, 64);
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  const request = {...input, configuredSources,projectPoints:catalog, catalogComplete:catalog.length === points.length};
// end
  function resolveNames(names) {
    // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    let question;
    const aliases = new Set(), problems = [];
    // end
    for (const name of names) {
      const matches = resolvePoint(points, name);
      if (!matches.length) problems.push('工程变量中找不到「' + name + '」，请在「工程变量」核对名称或添加点位。');
      // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
      else if (matches.length !== 1) {
        question ??= pointQuestion(name,matches,false);
        problems.push('点名「' + name + '」对应多个工程变量，请选择：' +
          matches.map(p => p.alias + '（' + p.source + '）').join('、') + '。');
      }
      // end
      else aliases.add(matches[0].alias);
    }
    // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    return {aliases:[...aliases], problem:problems.join('\n'), clarification:question?.clarification};
    // end
  }
  const initial = resolveNames(expected);
  // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
  if (initial.problem) return {message:initial.problem,...(initial.clarification && {clarification:initial.clarification})};
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  if (historyRequest) {
    request.historyAliases = initial.aliases;
    if (!initial.aliases.length) return {message:'请指定要查询历史的工程变量' +
      (points.length ? '，例如「' + points[0].alias + '」。' : '，可先在「工程变量」中添加。')};
    for (const alias of initial.aliases) {
      // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (!Array.isArray(project.bindings.dataSources) && !project.bindings.historySource && project.bindings.variables.find(point => point.alias === alias)?.history === false)
// end
        return {message:'工程变量「' + alias + '」当前未启用历史查询，请核对它的历史源。'};
      // end
    }
  }
  // end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  if (selectedReads?.length) {
    if (selectedReads.includes('realtime') && !initial.aliases.length) return {message:'请指定要显示的工程变量。'};
    const usage = await pointUsage();
    const alarmMethods = {liveAlarm:'useAlarms', alarmHistory:'queryAlarmHistory'};
    const alarmReads = selectedReads.filter(read=>Object.hasOwn(alarmMethods,read));
    const specificSource = input.alarmSource && (configuredSources.dataSources || []).find(source =>
      source.appId === input.alarmSource && [source.source,source.appId].some(name => mentions(input.goal || '',name)) &&
      alarmReads.every(read => source.capabilities.includes(read==='alarmHistory'?'alarmArchive':read)));
    let problems;
    for (let attempt=0; attempt<2; attempt++) {
      const edit = await generate(request);
      if (!edit.source) return edit;
      const selectedSource = edit.verificationSource || edit.source;
      const files = {[input.file]:selectedSource};
      problems = [];
      for (const read of selectedReads) {
        if (Object.hasOwn(alarmMethods,read)) {
          if (!usage.hasSelectedAlarmRead(input.file, selectedSource, alarmMethods[read], !specificSource)) {
            problems.push(read === 'liveAlarm' ? '使用 useAlarms() 显示已配置实时报警源的事件及各源错误' :
              '使用 queryAlarmHistory(start,end) 展示已配置归档源的事件时间和事件类型，删除和恢复分别展示');
          }
        } else {
          const method=read==='realtime'?'usePoint':'queryHistory';
          for (const alias of initial.aliases) if (!usage.hasPointRead(files,input.file,alias,undefined,method)) {
            problems.push(method+'('+JSON.stringify(alias)+(method==='queryHistory'?',start,end) 并绘制真实返回的原始时间、数值和质量':') 并在所选卡片显示实际值、质量和源时间'));
          }
        }
      }
      if (!problems.length) return {...edit,selectedAliases:initial.aliases};
      request.pointCorrection = '本次选区交付仍缺少：'+problems.join('；')+'。重新交付完整的局部模板改动与新增 setup，保持原需求和时间范围。';
      request.onDelta = undefined;
    }
    return {message:'所选卡片尚未完成以下数据接入：'+problems.join('；')+'。已保留原稿。'};
  }
  for (let attempt = 0; attempt < 2; attempt++) {
// end
    const edit = await generate(request);
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
    const names = historyRequest ? expected : [...new Set([...expected, ...(edit.realtimePoints || [])])];
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
    if (archiveRequest) {
      if (!edit.source) return edit;
      const source = range ? originalSource.slice(0,range.start) + edit.source + originalSource.slice(range.end) : edit.source;
      const candidate = {...project.files,...edit.files,[input.file]:source};
      const usage = await pointUsage();
      if (usage.hasPointRead(candidate,input.file,undefined,undefined,'queryAlarmHistory')) return edit;
      request.pointCorrection = '本页须从 @kf/client 导入 queryAlarmHistory(start,end)，将查询结果的 events 展示到历史报警表。';
      request.onDelta = undefined;
      continue;
    }
    // end
    if (!names.length) return edit;
    // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    const {aliases, problem,clarification} = resolveNames(names);
    if (problem) return {message:problem,...(clarification && {clarification})};
    // end
    const source = edit.source ?? input.source;
    const full = range ? originalSource.slice(0,range.start) + source + originalSource.slice(range.end) : source;
    const files = {...project.files,...edit.files,[input.file]:full};
    const changed = source !== input.source || Object.keys(edit.files || {}).length > 0;
    const before = changed ? {...project.files, [input.file]:originalSource} : undefined;
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
    const usage = await pointUsage();
    const method = historyRequest ? 'queryHistory' : 'usePoint';
    const missing = aliases.filter(alias => !usage.hasPointRead(files, input.file, alias, before, method));
    if (historyRequest) {
      if (!missing.length) {
        const message = '曲线源码已引用 ' + aliases.join('、') + ' 的 KF 历史查询。请在「真实 KF」选择时间范围查看记录。';
        return edit.source === undefined ? {message} : {...edit,message};
      }
      if (range) return {message:'查询需要同时更新组件脚本和模板，请取消元素选区并打开该曲线组件后改稿。'};
      // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
      request.pointCorrection = '引用核对失败。请在该 Vue 文件直接使用以下调用，别名必须是字符串字面量，起止时间取客户要求，结果用于页面曲线：' +
        missing.map(alias => 'await queryHistory(' + JSON.stringify(alias) + ', start, end)').join('、');
      // end
      request.onDelta = undefined;
      continue;
    }
    // end
    if (!missing.length && edit.source !== undefined) {
      const verified = '页面已引用工程变量 ' + aliases.join('、') + '。保存后可在「真实 KF」核对数值与源时间。';
      const details = edit.message.split(/(?<=[。！？])|\n/u).map(line => line.trim()).filter(line =>
        line && !/(?:绑定|绑点|已接通|现场已验证|已验证现场|^(?:已完成|好了|已改)[。！]?$)/u.test(line));
      return {...edit, message:[...details,verified].join('\n')};
    }
    if (!missing.length) return {message:'当前页面已引用工程变量 ' + aliases.join('、') + '。可在「真实 KF」核对数值与源时间。'};
    if (range) return {message:'所选元素缺少 ' + missing.join('、') + ' 的工程变量引用。请在该 Vue 文件取消元素选区后改稿，以便同时更新脚本和模板。'};
    request.pointCorrection = '请在当前页面实际显示这些变量：' + missing.join('、') + '。从 @kf/client 引入 usePoint，在 setup 按精确别名读取，在模板消费它的值和源时间。不要读默认点。';
    request.onDelta = undefined;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  if (archiveRequest) return {message:'生成的页面缺少按时间范围查询报警归档的调用，原稿已保留。'};
  // end
  if (historyRequest) return {message:'生成的组件未按指定变量和时间范围调用 KF 历史接口，已保留原稿。'};
  // end
  return {message:'本次改稿未通过实时变量引用检查，已保留原稿。请选中要显示读数的 Vue 文件后重试。'};
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
export {mentions, explicitNames, mentionedNames};
// end
