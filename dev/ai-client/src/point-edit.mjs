// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
import { existsSync } from 'node:fs';
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
import { requestsHistoryData } from './history-edit.mjs';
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
async function pointUsage() {
  const compiled = new URL('../center/point-usage.cjs', import.meta.url);
  return existsSync(compiled) ? (await import(compiled.href)).default :
    await import('../../../devFront/src/ai-client/variable-usage.js');
}
// end

export async function generatePointEdit(generate, input, project, originalSource = input.source, range) {
  if (project.template !== 2) return generate(input);
  const points = (project.bindings?.variables || []).map(({alias, tag, source}) => ({alias, tag, source}));
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  const historyRequest = input.pointIntent ? input.pointIntent === 'history' : requestsHistoryData(input.message);
  // modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
  // A plan may name a UI field as if it were a requested physical point.
  // Preserve genuine missing names from the customer so the editor can report them.
  const requestedNames = input.pointNames?.filter(name =>
    !input.goal || resolvePoint(points, name).length || mentions(input.goal, name));
  const expected = input.pointIntent === 'none' ? [] : requestedNames?.length ? [...requestedNames] :
    historyRequest ? mentionedNames(input.goal || input.message, points) : explicitNames(input.goal || input.message, points);
  // end
// end
  if (historyRequest && !expected.length) {
    const usage = await pointUsage();
    const aliases = usage.pointNamesInFile({[input.file]:originalSource}, input.file);
    if (aliases.length === 1) expected.push(aliases[0]);
    else if (aliases.length > 1) return {message:'该组件引用多个工程变量，请指定要查询历史的变量：' + aliases.join('、') + '。'};
    else if (points.length === 1) expected.push(points[0].alias);
  }
  // end
  const mentioned = points.filter(p => mentions(input.message, p.alias) || mentions(input.message, p.tag));
  const catalog = [...new Set([...mentioned, ...points])].slice(0, 64);
  const request = {...input, projectPoints:catalog, catalogComplete:catalog.length === points.length};
  function resolveNames(names) {
    const aliases = new Set(), problems = [];
    for (const name of names) {
      const matches = resolvePoint(points, name);
      if (!matches.length) problems.push('工程变量中找不到「' + name + '」，请在「工程变量」核对名称或添加点位。');
      else if (matches.length !== 1) problems.push('点名「' + name + '」对应多个工程变量，请选择：' +
        matches.map(p => p.alias + '（' + p.source + '）').join('、') + '。');
      else aliases.add(matches[0].alias);
    }
    return {aliases:[...aliases], problem:problems.join('\n')};
  }
  const initial = resolveNames(expected);
  if (initial.problem) return {message:initial.problem};
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  if (historyRequest) {
    request.historyAliases = initial.aliases;
    if (!initial.aliases.length) return {message:'请指定要查询历史的工程变量' +
      (points.length ? '，例如「' + points[0].alias + '」。' : '，可先在「工程变量」中添加。')};
    for (const alias of initial.aliases) {
      if (project.bindings.variables.find(point => point.alias === alias)?.history === false)
        return {message:'工程变量「' + alias + '」当前未启用历史查询，请核对它的历史源。'};
    }
  }
  // end
  for (let attempt = 0; attempt < 2; attempt++) {
    const edit = await generate(request);
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
    const names = historyRequest ? expected : [...new Set([...expected, ...(edit.realtimePoints || [])])];
    // end
    if (!names.length) return edit;
    const {aliases, problem} = resolveNames(names);
    if (problem) return {message:problem};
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
  if (historyRequest) return {message:'生成的组件未按指定变量和时间范围调用 KF 历史接口，已保留原稿。'};
  // end
  return {message:'本次改稿未通过实时变量引用检查，已保留原稿。请选中要显示读数的 Vue 文件后重试。'};
}
// end
