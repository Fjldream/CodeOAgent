// modified by jinlong.feng at 2026-11-24 请求接口配置说明与调用指导
import { createHash } from 'node:crypto';
import { parse } from 'acorn';
import { analyze } from 'eslint-scope';
import { appObservations, permittedInstances } from './runtime.ts';
import { calcList } from './calc-config.ts';
import { captureRoute, type Dependency } from './calc-result.ts';
import { HttpError, type Context } from './shared.ts';
import type { Center } from './center.ts';

export type RequestTopic = 'request-call' | 'request-whitelist';
export const whitelistGuide = '「白名单」决定调用这个请求式脚本时，计算 App 是否校验调用方的 KF 访问令牌。默认选「否」，调用方需要携带有效令牌。选「是」后，该接口随工程发布生效时，计算 App 对它免做这项令牌校验。';

export function deliveredRequestBody(answer: string) {
  const blocks = [...answer.matchAll(/^脚本 → 请求式计算脚本[^\n]*\n```(?:js|javascript)\n([\s\S]*?)\n```/gm)];
  if (blocks.length === 1) return blocks[0][1];
}

// Inspect only host identifiers that are free in the script's own scope.
export function requestParameters(body: string) {
  if (body.length > 80000) return;
  try {
    const ast = parse(body, {ecmaVersion: 'latest', ranges: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true});
    if (!ast.body.some(node => node.type !== 'EmptyStatement')) return;
    const parents = new WeakMap<object, any>();
    const pending: any[] = [ast];
    while (pending.length) {
      const node = pending.pop();
      for (const value of Object.values(node)) {
        for (const child of Array.isArray(value) ? value : [value]) {
          if (typeof child?.type !== 'string') continue;
          parents.set(child, node);
          pending.push(child);
        }
      }
    }
    const refs = analyze(ast, {ecmaVersion: 2024, sourceType: 'script', nodejsScope: true, fallback: 'iteration'}).globalScope!.through;
    const inputs = new Set<string>(), outputs = new Set<string>();
    let dynamic = false;
    for (const {identifier} of refs) {
      const parent = parents.get(identifier);
      const key = parent?.type === 'MemberExpression' && parent.object === identifier
        ? (parent.computed ? parent.property.type === 'Literal' && parent.property.value : parent.property.name) : undefined;
      if (identifier.name === 'InParam') {
        if (typeof key === 'string') inputs.add(key);
        else dynamic = true;
      }
      if (identifier.name === 'OutParam' && typeof key === 'string') {
        const assignment = parents.get(parent);
        if (assignment?.type === 'AssignmentExpression' && assignment.left === parent) outputs.add(key);
      }
      if (['arguments','eval','Function'].includes(identifier.name)) dynamic = true;
    }
    return {inputs: [...inputs], outputs: [...outputs], dynamic};
  } catch { return; }
}

function parameterGuide(body: string, label: string) {
  const contract = requestParameters(body);
  if (!contract) return label + '的业务入参尚不能从正文确定。';
  const fields = contract.inputs.map(key => JSON.stringify(key)).join('、');
  return label + (fields ? '从 InParam 读取 ' + fields + '。' : contract.dynamic ? '使用了动态入参。' : '没有读取业务入参，InParam 可传 {}。') +
    (contract.dynamic ? '具体字段还取决于传入对象或运行分支。' : '') +
    (contract.outputs.length ? '响应字段包括 ' + contract.outputs.join('、') + '。' : '');
}

// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
export function deliveredCallGuide(draft:string,sample?:{value:unknown;response:unknown}) {
  const fields=requestParameters(draft);
  if (!fields) throw new Error('无法从上轮脚本核对请求体。');
  const input=Object.fromEntries(fields.inputs.map(key=>[key,'<填写业务值>']));
  return ['用上一轮的请求式脚本。先在计算工程中命名、保存并启用脚本，发布到目标计算 App 后，通过该 App 发起请求。',
    '```http\nPOST http://<计算节点地址>:<App端口>/<已保存的脚本名>\nContent-Type: application/json\nAuthorization: Bearer <KF 访问令牌>\n```',
    '请求体如下，每次新请求换一个 RequestID。'+(fields.dynamic?'正文使用了动态字段，InParam 还需按实际业务填写。':fields.inputs.length?'把占位值换成该脚本需要的业务类型和值。':'这份脚本没有读取业务入参。'),
    '```json\n'+JSON.stringify({RequestType:'normal',RequestID:1001,InParam:input},null,2)+'\n```',
    sample?'用上轮隔离验证的变量值 '+JSON.stringify(sample.value)+' 举例，业务回包为 `'+JSON.stringify(sample.response)+'`。实际值取决于 App 运行时的变量。':parameterGuide(draft,'上轮脚本')].join('\n\n');
}
// end

export async function requestGuide(center: Center, token: string, ctx: Context, topic: RequestTopic, draft?: string, exactName?: string) {
  const dependencies: Dependency[] = [];
  if (topic === 'request-whitelist') return {answer: whitelistGuide, dependencies};
  await center.require(token, ctx);
  const read = (path: string, params: Record<string,string>) => center.call(token, path, {...params, projectId: ctx.projectId});
  const {items} = await calcList(read, 'APIs', '-1');
  const selection = ctx.kind === 'request' || ctx.calcMenu === 'calculate-askcalculate-script' ? ctx.object : '';
  const matches = exactName ? items.filter(row => row.name === exactName)
    : selection ? items.filter(row => row.GUID === selection) : items;
  const lines: string[] = [];
  let url = 'http://<计算 App 节点地址>:<App 端口>/<请求式脚本名称>';
  let saved: string | undefined;
  if (matches.length === 1 && typeof matches[0].GUID === 'string') {
    const row = matches[0];
    const name = String(row.name);
    const entry: Context = {kind:'request', projectId:ctx.projectId, object:String(row.GUID), dirty:false};
    const data = await read('/calculation/scriptData', {type:'APIs',scriptId:entry.object});
    if (typeof data?.context === 'string') saved = data.context;
    url = 'http://<计算 App 节点地址>:<App 端口>/' + encodeURIComponent(name);
    lines.push('已保存的请求式脚本「' + name + '」' + (row.whetherenable != null ? '，生效设置为「' + row.whetherenable + '」' : '') + '。');
    try {
      const resources = await center.call(token, '/opscenter/api/v1/opsResourceData');
      const apps = permittedInstances(resources, entry, 0);
      const states = apps.length ? await center.call(token, '/opscenter/api/v1/displayAppListStatus', {}, {appIds: apps.map(app => app.appId)}) : [];
      const running = appObservations(resources, states, entry, 0).filter(app => app.deployed === '已部署' && app.process === '运行中');
      const addresses: string[] = [];
      for (const app of running.slice(0, 8)) {
        const route = await captureRoute(center, token, entry, app.appId);
        if (saved === undefined || route.digest !== createHash('sha256').update(saved).digest('hex') ||
            route.title !== '请求式脚本 / ' + name) throw new HttpError(409, '脚本在查询期间发生变化。');
        dependencies.push(...route.dependencies);
        addresses.push('计算 App「' + route.appName + '」  POST ' + route.urls[0]);
      }
      if (addresses.length) {
        lines.push((running.length > 1 ? '按要调用的目标实例选择地址。' : '') +
          '已部署、正在运行的实例' + (running.length > 8 ? '（列出前 8 个）' : '') + '：\n' + addresses.join('\n') + '\n接口回包待实测。');
        url = '';
      } else {
        lines.push('当前账号还没有查到这个工程已部署、正在运行的计算 App。请到运行管理确认实例后，再填它的节点地址和端口。');
      }
    } catch (error) {
      if (!(error instanceof HttpError) || ![403,404,409,502,503,504].includes(error.status)) throw error;
      lines.push('运行实例地址暂时无法核实。请在运行管理中确认该工程的目标计算 App 和端口。');
    }
  } else if (matches.length > 1) {
    lines.push('当前工程有多个可选的请求式脚本。请在「请求式计算脚本」中选择要调用的那一条：' + matches.slice(0,15).map(row => row.name).join('、') + '。');
  } else {
    lines.push(items.length ? '指定的请求式脚本尚未在当前工程唯一匹配，请核对保存名称。' : '当前工程尚未登记请求式脚本。先保存脚本并发布到目标计算 App，URL 中使用保存的脚本名称。');
  }
  const sameBody = draft !== undefined && saved !== undefined && draft.trim() === saved.trim();
  if (draft && !sameBody) lines.push(parameterGuide(draft, '对话里生成的草稿'));
  if (saved !== undefined) {
    if (draft && !sameBody) lines.push('KF 已保存正文与这份草稿不同。要调用草稿的逻辑，请先在目标脚本中保存这份正文，再发布到计算 App。');
    lines.push(parameterGuide(saved, sameBody ? '已保存的这份脚本' : 'KF 已保存的脚本'));
  }
  const savedInputs = requestParameters(saved ?? '');
  const inputs = savedInputs ?? requestParameters(draft ?? '');
  if (url) lines.push('POST ' + url);
  lines.push('请求头使用 Content-Type: application/json。按普通账号鉴权调用时，携带 Authorization: Bearer <KF 访问令牌>。');
  if (inputs && !inputs.dynamic && !inputs.inputs.length) {
    lines.push((!savedInputs && draft ? '草稿保存并发布后的' : '') + '请求体示例（每次调用换一个 RequestID）：\n```json\n{"RequestType":"normal","RequestID":1001,"InParam":{}}\n```');
  } else {
    lines.push('请求体包含 RequestType（固定为 "normal"）、RequestID（每次调用用一个新的编号）和 InParam（填写目标脚本读取的业务字段）。');
  }
  return {answer: lines.join('\n\n'), dependencies};
}
// end
