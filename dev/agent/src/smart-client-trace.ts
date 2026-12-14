// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import { posix } from 'node:path';
import { babelParse, parse, walkIdentifiers } from '@vue/compiler-sfc';
import { pointHistorySource } from '../../ai-client/src/multi-source-data.mjs';
import { validSourcePath } from '../../ai-client/src/project-assets.mjs';
import { projectSources } from '../../ai-client/src/project-sources.mjs';
import type { Center } from './center.ts';
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import { inspectAlarmRule, projectContext, type RuleQuery } from './alarm-rule.ts';
// end
import { calcList } from './calc-config.ts';
import { permittedInstances } from './runtime.ts';
import { HttpError, identifier, type Context } from './shared.ts';
import { matchesDefinition } from './solution-overview.ts';
import { visibleProjects } from './solution-start.ts';

// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import { calculationHeading, executionLines, hostNames, pointDescription, scanCalculationProject,
  type CalculationFlow, type ScriptHost } from './calc-trace.ts';
// end
import { connectionFamily } from './calc-sources.ts';
type Reader = Pick<Center, 'call' | 'allowed' | 'require'> & Partial<Pick<Center, 'identity'>>;
// end
type Row = Record<string, any>;
type Scope = { revision?: string; file?: string; start?: number; end?: number };
type Range = { start: number; end: number };
type Dependency = Context & { runtimeApp?: string; runtimeNode?: string };
type Kind = 'point' | 'history' | 'liveAlarm' | 'alarmArchive' | 'calculation';
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
export type NativeLink = { definition: string; appName: string; alias: string; tag?: string; subject: string };
type Reference = { file: string; line: number; method: string; kind: Kind; alias?: string; sourceId?: string; script?: string;
  native?: NativeLink };
// end
type Calculation = { projectId: string; project: string; scriptId: string; script: string; host: string;
  // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
  direction: 'candidate' | 'request' | 'read' | 'write' | 'local'; line?: number };
  // end
type Binding = {
  reference: Reference;
  source: { projectId: string; appId: string; appName: string; nodeId: string; nodeName?: string };
  point?: string;
  collection?: { projectId: string; device?: string; address?: string; appId?: string; nodeId?: string };
  alarm?: { projectId: string; project: string; appId?: string; nodeId?: string };
  calculations: Calculation[];
};
const methods: Record<string, { kind: Kind; alias?: number; source?: number; script?: number }> = {
  usePoint: { kind: 'point', alias: 0 }, usePoints: { kind: 'point', alias: 0 },
  readFields: { kind: 'point', alias: 1, source: 0 },
  queryHistory: { kind: 'history', alias: 0, source: 3 },
  queryRawHistory: { kind: 'history', alias: 1, source: 0 },
  querySampledHistory: { kind: 'history', alias: 1, source: 0 },
  queryHistoryByCount: { kind: 'history', alias: 1, source: 0 },
  historyAtTimes: { kind: 'history', alias: 1, source: 0 },
  useAlarms: { kind: 'liveAlarm', source: 0 }, useAlarmTransitions: { kind: 'liveAlarm', source: 0 },
  queryAlarmHistory: { kind: 'alarmArchive', source: 2 },
  callCalculation: { kind: 'calculation', source: 0, script: 1 },
};
const codeFile = /\.(?:vue|[cm]?[jt]sx?)$/i;
const maxFiles = 48;
const maxReferences = 32;
const maxBindings = 48;
const scriptOptions = { sourceType: 'module' as const, plugins: ['typescript', 'jsx'] as const };
// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
const calculationRoles = {read:'读取此点', write:'写回此点', local:'修改对应的词典内存值'};
// end

function literal(node: Row | undefined, constants = new Map<string, string>()): string | undefined {
  if (node?.type === 'StringLiteral' || (node?.type === 'Literal' && typeof node.value === 'string')) return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked;
  if (node?.type === 'Identifier') return constants.get(node.name);
}

function localFile(from: string, specifier: unknown, files: Record<string, string>) {
  if (typeof specifier !== 'string' || !/^(?:\.\.?\/|@\/|\/src\/)/.test(specifier)) return;
  const target = specifier.startsWith('@/') ? 'src/' + specifier.slice(2) : specifier.startsWith('/src/')
    ? specifier.slice(1) : posix.normalize(posix.join(posix.dirname(from), specifier));
  return [target, ...['.vue', '.js', '.ts', '/index.js', '/index.ts'].map(ext => target + ext)]
    .find(path => codeFile.test(path) && Object.hasOwn(files, path));
}

function scanFile(file: string, files: Record<string, string>, range?: Range) {
  const source = files[file];
  const references: Reference[] = [];
  const gaps = new Set<string>();
  const linked = new Set<string>();
  const seenNodes = new Set<object>();
  const keys = (pattern: Row): string[] => {
    if (pattern?.type === 'Identifier') return [pattern.name];
    if (pattern?.type === 'ObjectPattern') return pattern.properties.flatMap((p: Row) => keys(p.value ?? p.argument));
    if (pattern?.type === 'ArrayPattern') return pattern.elements.flatMap(keys);
    if (pattern?.type === 'AssignmentPattern') return keys(pattern.left);
    return [];
  };
  const lineAt = (offset: number) => source.slice(0, offset).split('\n').length;
  const overlaps = (start: number, end: number) => !range || (start < range.end && end > range.start);
  const note = (message: string) => gaps.add(file + '：' + message);
  function program(code: string) {
    return babelParse(code, { ...scriptOptions, plugins: [...scriptOptions.plugins] }).program;
  }
  function scopeFor(tree?: Row) {
    const imports = new Map<string, string>();
    const namespaces = new Set<string>();
    const local = new Map<string, string>();
    const declarations = new Map<string, Row>();
    const constants = new Map<string, string>();
    for (const statement of tree?.body ?? []) {
      if (statement.type === 'ImportDeclaration' && statement.importKind !== 'type') {
        const specifier = statement.source.value;
        for (const binding of statement.specifiers) {
          const name = binding.local.name;
          if (specifier === '@kf/client') {
            if (binding.type === 'ImportNamespaceSpecifier') namespaces.add(name);
            if (binding.type === 'ImportSpecifier' && binding.importKind !== 'type' && Object.hasOwn(methods, binding.imported.name))
              imports.set(name, binding.imported.name);
          }
          const dependency = localFile(file, specifier, files);
          if (dependency) local.set(name, dependency);
        }
      }
      if (statement.type === 'VariableDeclaration' && statement.kind === 'const') {
        for (const binding of statement.declarations) if (binding.init) {
          for (const name of keys(binding.id)) declarations.set(name, binding.init);
          const text = literal(binding.init, constants);
          if (binding.id.type === 'Identifier' && text !== undefined) constants.set(binding.id.name, text);
        }
      }
      if (statement.type === 'FunctionDeclaration' && statement.id) declarations.set(statement.id.name, statement);
    }
    return { imports, namespaces, local, declarations, constants };
  }
  type ScopeInfo = ReturnType<typeof scopeFor>;

  function inspect(tree: Row, scope: ScopeInfo, offset: number, selected: boolean, associate: boolean) {
    const shadowed = new WeakSet<object>();
    walkIdentifiers(tree as any, (node, _parent, _stack, _isReference, isLocal) => {
      if (isLocal) shadowed.add(node);
    }, true);
    walkIdentifiers(tree as any, (identifierNode, parent, stack, isReference, isLocal) => {
      if (!isReference || isLocal || (!selected && !overlaps(offset + identifierNode.start!, offset + identifierNode.end!))) return;
      const name = identifierNode.name;
      const dependency = scope.local.get(name);
      if (dependency && (!range || dependency.endsWith('.vue'))) linked.add(dependency);
      else if (dependency && range && !associate) note('选区引用了外部模块，模块内部如何提供数据需要核对。');
      if (associate) {
        const declaration = scope.declarations.get(name);
        if (declaration && !seenNodes.has(declaration)) {
          seenNodes.add(declaration);
          inspect(declaration, scope, scriptSetupOffset, true, true);
        }
      }
      let method = scope.imports.get(name);
      let callee: Row = identifierNode, call: Row | null | undefined = parent;
      if (scope.namespaces.has(name)) {
        if ((parent?.type !== 'MemberExpression' && parent?.type !== 'OptionalMemberExpression') || parent.object !== identifierNode) {
          note('SDK 命名空间的间接引用需要核对。');
          return;
        }
        method = parent.computed ? literal(parent.property) : parent.property.type === 'Identifier' ? parent.property.name : undefined;
        if (method === undefined) {
          note('SDK 方法名由运行时决定。');
          return;
        }
        callee = parent;
        call = stack.at(-2);
      }
      if (!method || !Object.hasOwn(methods, method)) return;
      if ((call?.type !== 'CallExpression' && call?.type !== 'OptionalCallExpression') || call.callee !== callee) {
        note('SDK 方法被间接传递，尚无可定位的调用。');
        return;
      }
      const { kind, alias, source: sourceIndex, script } = methods[method];
      const argumentText = (node: Row | undefined) => literal(node, node && shadowed.has(node) ? undefined : scope.constants);
      const argument = alias === undefined ? undefined : call.arguments[alias];
      const aliases = alias === undefined ? [undefined] : argument?.type === 'ArrayExpression'
        ? argument.elements.map((item: Row | undefined) => argumentText(item ?? undefined)) : [argumentText(argument)];
      const sourceArg = sourceIndex === undefined ? undefined : call.arguments[sourceIndex];
      const omitSource = !sourceArg || sourceArg.type === 'Identifier' && sourceArg.name === 'undefined' && !shadowed.has(sourceArg);
      const sourceId = argumentText(sourceArg);
      const scriptName = script === undefined ? undefined : argumentText(call.arguments[script]);
      const line = lineAt(offset + identifierNode.start!);
      if ((!sourceId && (!omitSource || method === 'callCalculation')) || (script !== undefined && !scriptName)) {
        note('第 ' + line + ' 行的来源实例或计算请求名无法静态确定。');
        return;
      }
      for (const aliasName of aliases) {
        if (alias !== undefined && !aliasName) note('第 ' + line + ' 行的工程变量名由运行时决定。');
        else references.push({ file, line, method, kind, ...(aliasName && { alias: aliasName }),
          ...(sourceId && { sourceId }), ...(scriptName && { script: scriptName }) });
      }
    }, true);
  }
  let scriptSetupOffset = 0;
  try {
    if (!file.endsWith('.vue')) {
      const tree = program(source);
      inspect(tree, scopeFor(tree), 0, false, false);
    } else {
      const { descriptor, errors } = parse(source, { filename: file });
      if (errors.length) {
        note('Vue 源码无法完整解析，请先检查保存的文件。');
        return { references, linked, gaps };
      }
      let setupScope = scopeFor();
      for (const block of [descriptor.script, descriptor.scriptSetup]) {
        if (!block) continue;
        if (block.src) {
          const dependency = localFile(file, block.src, files);
          if (!range && dependency) linked.add(dependency);
          else note('使用外部脚本，选区与外部声明的关系需要核对。');
          continue;
        }
        const tree = program(block.content);
        const scope = scopeFor(tree);
        if (block === descriptor.scriptSetup) {
          setupScope = scope;
          scriptSetupOffset = block.loc.start.offset;
        }
        inspect(tree, scope, block.loc.start.offset, false, false);
      }
      function template(node: Row | undefined, masked = false) {
        if (!node || !overlaps(node.loc.start.offset, node.loc.end.offset)) return;
        const hasLocalScope = masked || node.props?.some((prop: Row) => prop.type === 7 && ['for', 'slot'].includes(prop.name));
        if (node.type === 1) {
          const normalized = node.tag.replaceAll('-', '').toLowerCase();
          const component = [...setupScope.local].find(([name, path]) => path.endsWith('.vue') && name.toLowerCase() === normalized);
          if (component) linked.add(component[1]);
          if (['component', 'slot'].includes(normalized)) note('动态组件或插槽传入的数据需要核对。');
        }
        if (node.type === 4 && !node.isStatic && node.content) {
          if (hasLocalScope) note('循环或插槽有局部变量，无法静态归属该表达式。');
          else if (descriptor.script && !descriptor.scriptSetup) note('普通 Vue 脚本对模板暴露的间接引用需要核对。');
          else {
            try { inspect(program('(' + node.content + ')'), setupScope, node.loc.start.offset - 1, false, true); }
            catch { note('部分模板表达式需要核对。'); }
          }
        }
        if (node.type === 5) template(node.content, hasLocalScope);
        for (const property of node.props ?? []) if (property.type === 7) {
          template(property.exp, hasLocalScope);
          template(property.arg, hasLocalScope);
        }
        for (const child of node.children ?? []) template(child, hasLocalScope);
      }
      for (const child of descriptor.template?.ast?.children ?? []) template(child);
    }
  } catch {
    note('部分保存的源码无法解析，无法静态核对其中的引用。');
  }
  return { references, linked, gaps };
}

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
export type SmartFilter = {term?: string; page?: number; question?: string};
export function smartFilter(value: unknown): SmartFilter {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object') throw new HttpError(400, '请提供查询条件。');
  const {term = '', page = 1} = value as Row;
  if (typeof term !== 'string' || term.length > 160 || /[\x00-\x1f]/.test(term) ||
      !Number.isSafeInteger(page) || page < 1 || page > 100000)
    throw new HttpError(400, '请使用完整变量名或点名，页码从 1 开始。');
  return {term: term.trim(), page};
}

export async function projectVariableReport(center: Reader, token: string, context: Context,
  unreferenced: boolean, filter: SmartFilter = {}) {
  if (context.kind !== 'smart-client') throw new HttpError(400, '请先打开智能客户端。');
  const project = identifier(context.projectId);
  const path = '/ai-client/projects/' + encodeURIComponent(project);
  await center.require(token, context);
  const draft = await center.call(token, path, {view:'source'});
  if (draft?.projectId !== project || draft.kind !== 'kf-ai-client' || !draft.files || !draft.revision ||
      !Array.isArray(draft.bindings?.variables)) throw new HttpError(502, '无法取得已保存的工程变量。');
  if (context.smartClient?.revision && draft.revision !== context.smartClient.revision)
    throw new HttpError(409, '工作台版本已变化，请刷新。');
  const references = new Map<string, Set<string>>();
  const files = Object.keys(draft.files).filter(file => validSourcePath(file) && codeFile.test(file));
  let partial = false;
  let bytes = 0;
  for (const file of files) {
    const source = draft.files[file];
    if (typeof source !== 'string' || (bytes += Buffer.byteLength(source)) > 3000000) {
      partial = true;
      break;
    }
    const scan = scanFile(file, draft.files);
    if (scan.gaps.size) partial = true;
    for (const ref of scan.references) {
      if (!ref.alias) continue;
      if (!references.has(ref.alias)) references.set(ref.alias, new Set());
      references.get(ref.alias)!.add(file + ':' + ref.line);
    }
  }
  // Only report the client project's own variable names and source locations.
  // Source App details require a separate, authorized trace.
  const all: string[] = draft.bindings.variables.flatMap((entry: Row) =>
    typeof entry?.alias === 'string' && entry.alias ? [entry.alias] : []);
  const candidates = all.filter(alias => !references.has(alias));
  const selected = (unreferenced ? candidates : all).filter(alias => !filter.term || alias === filter.term);
  const page = filter.page ?? 1;
  const start = (page - 1) * 30;
  const lines = [
    '全工程保存版 ' + draft.revision + ' · 变量 ' + all.length + ' 项，静态未发现引用 ' + candidates.length + ' 项。',
    (unreferenced ? '静态未发现引用' : '工程变量') + ' · 匹配 ' + selected.length + ' 项 · 第 ' + page +
      ' 页，共 ' + Math.max(1,Math.ceil(selected.length/30)) + ' 页。',
    ...selected.slice(start,start+30).map(alias => {
      const locations = [...(references.get(alias) ?? [])];
      return alias + ' · ' + (locations.length ? locations.slice(0,3).join('、') +
        (locations.length > 3 ? ' 等 ' + locations.length + ' 处' : '') : '静态未发现引用，需核实动态使用');
    }),
    ...(context.dirty ? ['另有未保存的修改。'] : []),
    ...(partial ? ['存在动态引用、未解析文件或扫描限额，以下结论仅供排查。'] : []),
    '静态检查不能证明变量可删除。查看来源及设备请用「追踪页面绑定」。',
  ];
  const latest = await center.call(token,path,{view:'source'});
  await center.require(token,context);
  if (latest?.projectId !== project || latest.revision !== draft.revision)
    throw new HttpError(409,'核对时工程已修改，请刷新。');
  return {lines, revision:draft.revision, total: selected.length, partial, hasMore:start+30<selected.length};
}

// modified by jinlong.feng at 2026-12-12 开发助手上线准备
export async function inspectSmartAlarmRule(center: Reader, token: string, context: Context, query: RuleQuery) {
  if (context.dirty) throw new HttpError(409,'先保存草稿，再选中绑定报警源的页面或组件。');
  const trace = await traceSmartClient(center,token,context);
  const refs = trace.references.filter(ref => ref.kind === 'liveAlarm' || ref.kind === 'alarmArchive');
  const bound = refs.flatMap(ref => {
    const matches = trace.bindings.filter(binding => binding.reference === ref);
    return matches.length ? matches.map(binding => binding.alarm) : [undefined];
  });
  const alarm = bound[0];
  if (!alarm || bound.some(item=>item?.projectId !== alarm.projectId) ||
      trace.gaps.some(gap => /最多解析|项静态引用|部分登记的报警来源|来源 App 或节点归属/.test(gap)))
    throw new HttpError(409,'未定位到唯一报警工程，请选中绑定报警来源的组件，或到报警词典选择词条。');
  const ctx = projectContext('alarm',alarm.projectId);
  const report = await inspectAlarmRule(center,token,ctx,query);
  const latest = await center.call(token,'/ai-client/projects/'+encodeURIComponent(context.projectId),{view:'source'});
  if (latest?.projectId !== context.projectId || latest.revision !== trace.revision)
    throw new HttpError(409,'查询报警规则时草稿已变化，请重新核对。');
  await Promise.all([context,...trace.dependencies].map(dep=>center.require(token,dep)));
  return {...report,dependencies:trace.dependencies,
    lines:['智能客户端保存版 '+trace.revision+' · '+refs[0].file+':'+refs[0].line+
      ' → 报警工程 '+alarm.project+'（'+alarm.projectId+'）',...report.lines,
      '以上为报警词典保存规则。实际发生和恢复需另查目标 App 运行事件。']};
}
// end

export async function traceSmartClient(center: Reader, token: string, context: Context, filter: SmartFilter = {}) {
// end
  if (context.kind !== 'smart-client') throw new HttpError(400, '请在智能客户端工程中核对页面绑定。');
  const projectId = identifier(context.projectId);
  const path = '/ai-client/projects/' + encodeURIComponent(projectId);
  const scope: Scope = context.smartClient ?? {};
  const { file, start, end } = scope;
  const hasRange = start !== undefined || end !== undefined;
  if ((file !== undefined && (!validSourcePath(file) || !codeFile.test(file))) ||
      (hasRange && (!file || !scope.revision || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start! < 0 || end! <= start!)))
    throw new HttpError(400, '请提供有效的已保存源码文件、草稿版本和选区。');

  async function readDraft() {
    await center.require(token, context);
    const draft = await center.call(token, path, { view: 'source' });
    if (draft?.projectId !== projectId || draft?.kind !== 'kf-ai-client' || typeof draft.revision !== 'string' ||
        !draft.files || typeof draft.files !== 'object' || Array.isArray(draft.files) ||
        !draft.bindings || typeof draft.bindings !== 'object')
      throw new HttpError(502, '未能回读当前智能客户端的已保存草稿。');
    return draft as {revision: string; files: Record<string, string>; bindings: Row};
  }

  const draft = await readDraft();
  if (scope.revision && scope.revision !== draft.revision) throw new HttpError(409, '智能客户端草稿版本已变化，请刷新后重新核对。');
  if (file && (!Object.hasOwn(draft.files, file) || typeof draft.files[file] !== 'string'))
    throw new HttpError(404, '未在当前已保存草稿中找到该源码文件。');
  if (hasRange && end! > draft.files[file!].length && !context.dirty)
    throw new HttpError(409, '选区位置已超出已保存文件，请重新选区后核对。');

  const gaps = new Set<string>();
  const references: Reference[] = [];
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  const addGap = (message: string) => gaps.add(message);
// end
  const available = Object.keys(draft.files).filter(key => validSourcePath(key) && codeFile.test(key) && typeof draft.files[key] === 'string');
  const displayScope = file ? hasRange ? '已保存源码选区' : '已保存源码文件及静态引用' : '已保存工程源码';
  if (context.dirty && hasRange) {
    addGap('工作台存在未保存的修改，选区无法对应到已保存源码。保存、构建最新预览并重新选择后可追踪当前区域。');
  } else {
    if (context.dirty) addGap('工作台存在未保存的修改，本次只核对已保存版本。');
    const seen = new Set<string>();
    const pending = file ? [file] : available.sort();
    while (pending.length && seen.size < maxFiles) {
      const current = pending.shift()!;
      if (seen.has(current)) continue;
      seen.add(current);
      const result = scanFile(current, draft.files, file === current && hasRange ? { start: start!, end: end! } : undefined);
      references.push(...result.references);
      for (const message of result.gaps) addGap(message);
      for (const dependency of result.linked) if (!seen.has(dependency) && !pending.includes(dependency)) pending.push(dependency);
    }
    if (pending.length) addGap('本次最多解析 48 个保存的源码文件。');
    const unique = [...new Map(references.map(reference => [JSON.stringify(reference), reference])).values()];
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    const aliases = new Set<string>();
    if (filter.term || filter.question) {
      for (const row of Array.isArray(draft.bindings.variables) ? draft.bindings.variables : []) {
        if (typeof row?.alias !== 'string') continue;
        if (filter.term ? row.alias === filter.term || row.tag === filter.term :
            [row.alias,row.tag].some(name => typeof name === 'string' && name.length > 1 && filter.question?.includes(name)))
          aliases.add(row.alias);
      }
    }
    const ordered = filter.term ? unique.filter(ref => ref.alias && aliases.has(ref.alias)) :
      unique.sort((a,b) => Number(aliases.has(b.alias ?? '')) - Number(aliases.has(a.alias ?? '')));
    const pageOffset = ((filter.page ?? 1) - 1) * maxReferences;
    references.splice(0, references.length, ...ordered.slice(pageOffset, pageOffset + maxReferences));
    if (ordered.length > maxReferences || pageOffset) addGap('共 ' + ordered.length + ' 项静态引用，本次第 ' +
      (filter.page ?? 1) + ' 页，每页最多 32 项。');
    // end
    if (!references.length) addGap('指定范围未读到可静态核实的智能客户端 SDK 数据引用。');
  }

// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  const { bindings, flows, upstreamWarnings, dependencies: resolved } =
    await resolveSources(center, token, references, gaps, draft.bindings);
  if ((await readDraft()).revision !== draft.revision)
    throw new HttpError(409, '取证期间智能客户端草稿已变化，请刷新后重新核对。');

  const lines = [
    '**' + (context.dirty && hasRange ? '选区待核对' : displayScope) + '** · 草稿 `'+ draft.revision + '`' + (file ? ' · `' + file + '`' : ''),
    ...bindings.flatMap(binding => {
      const { reference, source, point, collection, alarm, calculations } = binding;
      const origin = source.appName + '（App ' + source.appId + '，节点 ' + (source.nodeName || source.nodeId) + '）';
      const subject = reference.alias || reference.script || reference.method;
      return ['- `' + reference.file + ':' + reference.line + '` · `' + subject + '` → ' + origin + (point ? ' → 点 `' + point + '`' : ''),
        ...(collection ? ['  - 数采工程 `' + collection.projectId + '`' + (collection.device ? ' · 设备 ' + collection.device : '') +
          (collection.address !== undefined ? ' · 地址 `' + collection.address + '`' : '') +
          (collection.appId ? ' · App ' + collection.appId + ' · 节点 ' + collection.nodeId : '')] : []),
        ...(alarm ? ['  - 报警工程 ' + alarm.project + '（' + alarm.projectId + '）' +
          (alarm.appId ? ' · App ' + alarm.appId + ' · 节点 ' + alarm.nodeId : '')] : []),
        ...calculations.map(item => '  - ' + item.project + ' · ' + item.host + '「' + item.script + '」' +
          // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
          (item.direction === 'request' ? '是此调用对应的保存脚本' : '第 ' + item.line + ' 行' +
            (item.direction === 'candidate' ? '命中点名或词典名，读写方向待核对' : calculationRoles[item.direction]))),
          // end
      ];
    }),
    // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
    ...flows.flatMap(calculationLines),
    // end
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    ...upstreamWarnings,
    ...[...gaps].map(gap => '- 待核对 · ' + gap),
    // end
    '以上为保存配置、源码关系与有权实例目录。目标运行页面的读数、源时间和报警事件需另取回执。',
  ];
  // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  return { lines, revision: draft.revision, scope: displayScope, references, bindings, flows, upstreamWarnings,
    gaps: [...gaps], dependencies: resolved };
  // end
  // end
}

export function calculationLines(flow: CalculationFlow) {
  const receipts = executionLines(flow);
  const fault = flow.recentFault;
  return ['**' + calculationHeading(flow) + '**',
    ...flow.uses.map(point => '- ' + pointDescription(point)),
    ...(fault ? ['近期计算异常 · ' + fault.at + ' ' + fault.stage + '异常' +
      (fault.writeCode ? '，写回返回码 ' + fault.writeCode : '') + '。请按时间核对具体轮次。'] : []),
    ...(receipts.length ? receipts : ['本次未取得该脚本的执行回执，请在目标计算 App 核对触发和写回。']),
    ...flow.gaps.map(gap => '- 待核对 · ' + gap)];
}

// Native references come from saved page events, mapping rows and alarm windows.
// They share the same instance, permission and installed-script checks as SDK reads.
export async function tracePageSources(center: Reader, token: string, context: Context, links: NativeLink[], tenant: string) {
  if (context.kind !== 'page' || !context.object) throw new HttpError(400, '请打开原生二维页面。');
  await center.require(token, context);
  const references: Reference[] = links.map(link => ({
    file: context.object, line: 0, method: link.alias, kind: link.tag ? 'point' : 'liveAlarm', native: link,
  }));
  const gaps = new Set<string>();
  const result = await resolveSources(center, token, references, gaps, {}, tenant);
  await center.require(token, context);
  return {...result, gaps: [...gaps]};
}

async function resolveSources(center: Reader, token: string, references: Reference[], gaps: Set<string>, savedBindings: Row,
  nativeTenant?: string) {
  const bindings: Binding[] = [];
  const dependencies = new Map<string, Dependency>();
  const remember = (dependency: Dependency) => {
    const { kind, projectId, runtimeApp, runtimeNode } = dependency;
    dependencies.set(JSON.stringify([kind, projectId, runtimeApp, runtimeNode]), dependency);
  };
  const addGap = (message: string) => gaps.add(message);
  const note = (reference: Reference, message: string) => {
    const label = reference.native ? reference.native.subject : reference.file + ':' + reference.line;
    addGap(label + ' · ' + message);
  };
  const read = async (route: string, query?: Record<string, string>) => {
    try { return await center.call(token, route, query); }
    catch (error) {
      if (error instanceof HttpError && [403, 404, 409, 502, 503].includes(error.status)) return undefined;
      throw error;
    }
  };
// end
  const opsRoute = '/opscenter/api/v1/opsResourceData';
  let resources: Row | undefined;
  let definitions: Row[] = [];
  if (references.length) {
    const [ops, sourceList] = await Promise.all([read(opsRoute), read('/dataSource/getAllDataSource')]);
    if (Array.isArray(ops?.appResource) && Array.isArray(ops?.nodeProApp)) resources = ops;
    else addGap('本轮未能核实来源 App 和节点。');
    if (Array.isArray(sourceList)) definitions = sourceList;
    else addGap('本轮未能回读平台数据源定义。');
  }
  // The installed services use these instance IDs and source capabilities, not a display-name match.
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  const registered: Row[] = projectSources(savedBindings);
  const variables: Row[] = Array.isArray(savedBindings.variables) ? savedBindings.variables : [];
// end
  const types = { collection: 2, datasource: 3, calculation: 0, alarm: 4 } as const;
  type ProjectKind = keyof typeof types;
  function instances(current: Row | undefined, kind: ProjectKind, id: string) {
    if (!Array.isArray(current?.appResource) || !Array.isArray(current?.nodeProApp)) return [];
    return permittedInstances({ ...current, appResource: current.appResource.map((app: Row) => ({
      ...app, projectType: app.projectType == null || app.projectType === '' ? -1 : Number(app.projectType),
    })) }, projectContext(kind, id), types[kind]);
  }
  const sourceCache = new Map<string, Awaited<ReturnType<typeof identifySource>>>();
  async function identifySource(registration: Row, kind: 'datasource' | 'calculation') {
    const { projectId: sourceProject, appId } = registration;
    if (typeof sourceProject !== 'string' || !sourceProject || typeof appId !== 'string' || !appId) return;
    const target = projectContext(kind, sourceProject);
    if (!(await center.allowed(token, target))) return;
    const matches = instances(resources, kind, sourceProject).filter(instance => instance.appId === appId);
    if (matches.length !== 1 || typeof matches[0].nodeId !== 'string' || !matches[0].nodeId ||
        typeof matches[0].name !== 'string' || !matches[0].name ||
        (typeof registration.source === 'string' && registration.source && registration.source !== matches[0].name)) return;
    const app = matches[0];
    const node = uniqueRow(resources?.nodeResource, row => row.nodeId === app.nodeId);
    remember({ ...target, runtimeApp: appId, runtimeNode: app.nodeId });
    return { projectId: sourceProject, appId, appName: app.name, nodeId: app.nodeId,
      ...(typeof node?.nodeName === 'string' && node.nodeName && { nodeName: node.nodeName }) };
  }
  function uniqueRow(rows: unknown, match: (row: Row) => boolean) {
    const matches = Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object' && match(row)) : [];
    return matches.length === 1 ? matches[0] as Row : undefined;
  }
  function definitionsFor(sourceProject: string) {
    return uniqueRow(definitions, definition => definition.guid === sourceProject);
  }

  const pointTables = new Map<string, Row[] | undefined>();
  async function collectionPoint(binding: Binding, definition: Row) {
    const config = definition.config;
    const adapter = definition.type === '工业数据源_网络模式' ? config?.newWorkDateType : definition.type;
    const collectionId = config?.engineeringId;
    if (!/^KingIOServer/i.test(String(adapter)) || typeof collectionId !== 'string' || !collectionId) {
      note(binding.reference, '该来源未核实关联 KingIO 数采工程，历史或其他适配器的上游需另查。');
      return;
    }
    const target = projectContext('collection', collectionId);
    if (!(await center.allowed(token, target))) {
      note(binding.reference, '当前权限下无法核实上游数采工程。');
      return;
    }
    if (!pointTables.has(collectionId)) {
      const result = await read('/collect/variables', { projectId: collectionId, groupId: '-1' });
      pointTables.set(collectionId, Array.isArray(result) ? result : undefined);
    }
    const point = uniqueRow(pointTables.get(collectionId), row => row.tagName === binding.point);
    remember(target);
    if (!point) {
      note(binding.reference, '目标点未在有权数采工程点表中唯一匹配。');
      return;
    }
    const detail: NonNullable<Binding['collection']> = { projectId: collectionId,
      ...(typeof point.deviceName === 'string' && point.deviceName && { device: point.deviceName }),
      ...(['string', 'number'].includes(typeof point.regAddress) && { address: String(point.regAddress) }) };
    const sourceNode = uniqueRow(resources?.nodeResource, row => row.nodeId === binding.source.nodeId);
    const host = ['localhost', '127.0.0.1', '::1'].includes(config.restful_ip) ? sourceNode?.address : config.restful_ip;
    if (config.getVariableListMethod === 'restful' && typeof host === 'string' && host && Number(config.restful_port) > 0) {
      const endpoint = instances(resources, 'collection', collectionId).filter(app => {
        const row = uniqueRow(resources?.appResource, candidate => candidate.appId === app.appId);
        const node = uniqueRow(resources?.nodeResource, candidate => candidate.nodeId === app.nodeId);
        return node?.address === host && String(row?.port) === String(config.restful_port);
      });
      if (endpoint.length === 1) {
        detail.appId = endpoint[0].appId;
        detail.nodeId = endpoint[0].nodeId;
        remember({ ...target, runtimeApp: detail.appId, runtimeNode: detail.nodeId });
      }
    }
    binding.collection = detail;
    if (!detail.appId) note(binding.reference, '点表已保存，实际使用的数采 App 尚未唯一核实。');
  }

  let alarmProjects: Row[] | undefined;
  async function alarmProject(binding: Binding, definition: Row) {
    if (definition.type !== 'AlarmEngineering' || typeof definition.config?.alarmProject !== 'string') {
      note(binding.reference, '已核对报警来源 App，未从该来源定义核实独立的报警工程。');
      return;
    }
    const list = alarmProjects ?? await read('/alarm/allProjects');
    alarmProjects = Array.isArray(list) ? list : [];
    const project = uniqueRow(alarmProjects, row => row.name === definition.config.alarmProject && typeof row.guid === 'string');
    if (!project || !(await center.allowed(token, projectContext('alarm', project.guid)))) {
      note(binding.reference, '事件源关联的报警工程在当前权限下无法唯一核实。');
      return;
    }
    const target = projectContext('alarm', project.guid);
    const matches = instances(resources, 'alarm', project.guid).filter(app => app.nodeId === binding.source.nodeId);
    const app = matches.length === 1 ? matches[0] : undefined;
    remember(app ? { ...target, runtimeApp: app.appId, runtimeNode: app.nodeId } : target);
    binding.alarm = { projectId: project.guid, project: project.name,
      ...(app && { appId: app.appId, nodeId: app.nodeId }) };
    if (!app) note(binding.reference, '报警工程已匹配，事件源所在节点的报警 App 未能唯一核实。');
  }

  const calcLists = new Map<string, Row[] | undefined>();
  async function scriptList(sourceProject: string, host: ScriptHost) {
    const cacheKey = JSON.stringify([sourceProject, host]);
    if (!calcLists.has(cacheKey)) {
      const result = await read('/calculation/projectJsonData', { projectId: sourceProject, type: host, groupId: '-1' });
      calcLists.set(cacheKey, Array.isArray(result) ? result : undefined);
    }
    return calcLists.get(cacheKey);
  }
  async function calculationRequest(binding: Binding) {
    const { reference, source } = binding;
    const method = uniqueRow(await scriptList(source.projectId, 'APIs'), row =>
      row.functionName === reference.script && typeof row.GUID === 'string');
    if (!method || method.enabled === false || method.enable === false || method.whetherenable === '否') {
      note(reference, '请求式计算脚本未能在有权工程中唯一匹配为已启用。');
      return;
    }
    binding.calculations.push({ projectId: source.projectId, project: source.appName,
      scriptId: method.GUID, script: method.functionName, host: hostNames.APIs, direction: 'request' });
  }

  for (const reference of references) {
    if (bindings.length >= maxBindings) { addGap('本轮最多核对 48 条绑定关系。'); break; }
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
    const native = reference.native;
    const point = native ? {tag: native.tag} as Row :
      reference.alias ? uniqueRow(variables, row => row.alias === reference.alias) : undefined;
// end
    if (reference.alias && !point) {
      note(reference, '名称「' + reference.alias + '」未在已保存草稿中唯一匹配为工程变量。');
      continue;
    }
    let candidates: Row[] = [];
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
    if (native) {
      // A matching name in a different project, or two instances with one name, proves nothing.
      const definition = uniqueRow(definitions, row => row.name === native.definition);
      const app = definition?.guid && uniqueRow(resources?.appResource, row => Number(row.projectType) === 3 &&
        row.projectId === definition.guid && row.appName === native.appName);
      const dataType = definition?.config?.dataType;
      const notRealtime = dataType !== undefined && (!Array.isArray(dataType) ||
        !dataType.some(value => String(value) === '1' || value === '实时'));
      if (!app?.appId || !nativeTenant || String(app.tenantId) !== nativeTenant || !definition ||
          (native.tag ? definition.type === 'AlarmEngineering' || notRealtime :
          definition.type !== 'AlarmEngineering')) {
        note(reference, '原生连接未能唯一对应数据源工程与 App。');
        continue;
      }
      candidates = [{projectId:definition.guid, appId:app.appId, source:native.appName}];
    } else if (reference.kind === 'point' && point) {
// end
      candidates = registered.filter(row => row.appId === point.appId && row.projectId === point.projectId &&
        row.point?.ref === point.sourceId && (!reference.sourceId || reference.sourceId === row.appId));
    } else if (reference.kind === 'history' && point) {
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
      if (Array.isArray(savedBindings.dataSources)) {
// end
        try { candidates = [pointHistorySource(registered, point, reference.sourceId)]; }
        catch { note(reference, '历史来源未能唯一核实，请检查该工程变量和指定的历史源。'); continue; }
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
      } else if (Object.hasOwn(savedBindings, 'historySource')) {
// end
        candidates = registered.filter(row => row.history && (!reference.sourceId || row.appId === reference.sourceId));
      } else {
        candidates = registered.filter(row => row.appId === point.appId && row.projectId === point.projectId &&
          row.point?.ref === point.sourceId && (!reference.sourceId || reference.sourceId === row.appId));
      }
    } else {
      const eligible = registered.filter(row => row[reference.kind]);
      const exact = reference.sourceId ? eligible.filter(row => row.appId === reference.sourceId) : eligible;
      candidates = reference.kind === 'calculation' && reference.sourceId && !exact.length
        ? eligible.filter(row => row.source === reference.sourceId) : exact;
    }
    if (!candidates.length || ((reference.alias || reference.kind === 'calculation' || reference.sourceId) && candidates.length !== 1)) {
      note(reference, '已保存草稿中未能唯一确定此调用使用的来源。');
      continue;
    }
    const limit = maxBindings - bindings.length;
    for (const registration of candidates.slice(0, limit)) {
      const kind = reference.kind === 'calculation' ? 'calculation' : 'datasource';
      const cacheKey = JSON.stringify([kind, registration.projectId, registration.appId, registration.source]);
      if (!sourceCache.has(cacheKey)) sourceCache.set(cacheKey, await identifySource(registration, kind));
      const source = sourceCache.get(cacheKey);
      if (!source) {
        note(reference, '当前账号下的来源 App 或节点归属未能唯一核实。');
        continue;
      }
      const binding: Binding = { reference, source, ...(typeof point?.tag === 'string' && point.tag && { point: point.tag }), calculations: [] };
      bindings.push(binding);
      if (kind === 'calculation') {
        await calculationRequest(binding);
        continue;
      }
      const definition = definitionsFor(source.projectId);
      if (!definition) note(reference, '未能按工程标识唯一回读平台数据源定义。');
      else if (binding.point) await collectionPoint(binding, definition);
      else if (reference.kind === 'liveAlarm' || reference.kind === 'alarmArchive') await alarmProject(binding, definition);
    }
    if (candidates.length > limit) note(reference, '本轮只核对了部分登记的报警来源。');
  }

  // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  const targets = bindings.filter(binding => binding.point && binding.reference.kind === 'point' &&
    (!binding.reference.native || binding.collection?.device));
// end
  const requests = bindings.filter(binding => binding.reference.kind === 'calculation' && binding.calculations.length);
  const flows: CalculationFlow[] = [];
  const checks: (() => Promise<void>)[] = [];
  const identity = process.env.KF_AGENT_CENTER_SDB && center.identity && (targets.length || requests.length)
    ? await center.identity(token) : undefined;
  if (targets.length || (identity && requests.length)) await readCalculations();
  // end
  async function readCalculations() {
    // The project discovery already enforces the current account's permission and its bounded group scope.
    let projects: Awaited<ReturnType<typeof visibleProjects>>;
    try { projects = await visibleProjects(center, token, 'calculation'); }
    catch (error) {
      if (!(error instanceof HttpError) || ![403, 404, 409, 502, 503].includes(error.status)) throw error;
      addGap('无法从当前账号的工程组核查关联计算脚本。');
      return;
    }
    // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
    for (const request of requests) {
      if (!projects.some(project => project.context.projectId === request.source.projectId))
        projects.push({name: request.source.appName, context: projectContext('calculation', request.source.projectId)});
    }
    // end
    let remaining = 16;
    for (const project of projects) {
      // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
      if (!identity && remaining <= 0) break;
      // end
      const id = project.context.projectId;
      const readCalc = (route: string, query: Record<string, string>) => read(route, { projectId: id, ...query });
      let aliases: Row[], variables: Row[];
      try {
        const [access, dictionary] = await Promise.all([calcList(readCalc, 'dataAccess', '-1'), calcList(readCalc, 'globalVars', '-1')]);
        aliases = access.items;
        variables = dictionary.items;
      }
      catch (error) {
        if (!(error instanceof HttpError) || ![403, 404, 409, 502, 503].includes(error.status)) throw error;
        addGap('部分有权计算工程的连接或词典读取不完整。');
        continue;
      }
      const relevant = targets.flatMap(binding => aliases.flatMap(connection => {
        const definition = definitionsFor(binding.source.projectId);
        const link = { consumer:project, alias:connection.name, target:connection.connectName, type:connection.type, maps:[] };
        if (!definition || !matchesDefinition(link, definition, definitions)) return [];
        if (aliases.filter(row => row.name === connection.name).length !== 1 || connection.serverName !== binding.source.appName ||
            resources?.appResource.filter((app: Row) => app.projectId === binding.source.projectId &&
              Number(app.projectType) === 3 && app.appName === connection.serverName).length !== 1) {
          note(binding.reference, '找到引用同一数据源工程的计算连接，但其配置的运行来源实例不能唯一核实。');
          return [];
        }
        const names = variables.filter(row => ['IO_Number','IO_String','IO_Boolean'].includes(row.type) &&
          row.dataSourceName === connection.name && row.dataSourceType === connection.type && row.TagName === binding.point &&
          typeof row.name === 'string' && variables.filter(item => item.name === row.name).length === 1).map(row => row.name);
        // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
        return [{ binding, alias:connection.name, terms: [binding.point!, ...names] }];
        // end
      }));
      // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
      const requested = requests.filter(binding => binding.source.projectId === id);
      if (!relevant.length && !requested.length) continue;
      const analyzed = new Set<string>();
      if (identity) {
        const [tenant] = JSON.parse(identity);
        const running = instances(resources, 'calculation', id).filter(app => {
          const row = uniqueRow(resources?.appResource, entry => entry.appId === app.appId);
          const node = uniqueRow(resources?.nodeResource, entry => entry.nodeId === app.nodeId);
          return row && String(row.tenantId) === tenant && row.appStatus === 'running' &&
            Number(row.appDeployStatus) === 1 && node?.nodeStatus === 'running' && !row.debug && !row.isLoadApp &&
            (!requested.length || requested.some(binding => binding.source.appId === app.appId));
        });
        const instance = running.length === 1 ? running[0] : undefined;
        const usedLists = new Map<string, Row[]>();
        const result = await scanCalculationProject({
          projectId:id, project:project.name, tenant, aliases, dictionary:variables, instance, gap:addGap,
          list: async host => {
            const rows = await scriptList(id, host);
            if (rows) usedLists.set(host,rows);
            return rows;
          },
          relevant: (uses, host, guid) => (host === 'APIs' && requested.some(binding =>
            binding.calculations.some(item => item.scriptId === guid))) ||
            uses.some(use => relevant.some(item => item.alias === use.alias && item.binding.point === use.tag)),
          async resolvePoint(use) {
            const alias = uniqueRow(aliases, row => row.name === use.alias);
            if (!alias?.serverName) return;
            const definition = uniqueRow(definitions, row => row.name === alias.connectName && row.type === alias.type);
            if (!definition?.guid || definitions.filter(row => row.name === alias.connectName).length !== 1) return;
            const provider = definition.config?.newWorkDateType || definition.config?.newWorkDataType || definition.type;
            if (use.dictionary) {
              if (!uniqueRow(variables, row => row.name === use.dictionary && row.dataSourceType === alias.type)) return;
            } else if (connectionFamily(provider) !== (use.method.includes('KIO') ? 'kio' : 'ks')) return;
            const app = uniqueRow(resources?.appResource, row => Number(row.projectType) === 3 &&
              row.projectId === definition.guid && row.appName === alias.serverName && String(row.tenantId) === tenant);
            if (!app?.appId) return;
            const key = JSON.stringify(['datasource',definition.guid,app.appId,app.appName]);
            if (!sourceCache.has(key)) sourceCache.set(key,await identifySource({
              projectId:definition.guid,appId:app.appId,source:app.appName},'datasource'));
            const source = sourceCache.get(key);
            if (!source) return;
            const pageAliases = variablesForPoint(source.projectId,source.appId,use.tag);
            const matched = targets.find(binding => binding.source.appId === source.appId && binding.point === use.tag);
            const point: Binding = matched ?? {source,reference:(relevant[0]?.binding ?? requested[0]).reference,
              point:use.tag,calculations:[]};
            if (!matched && connectionFamily(provider) === 'kio') await collectionPoint(point, definition);
            return {...use, appId:source.appId, source:source.appName, pageAliases,
              device:point.collection?.device,address:point.collection?.address};
          },
        });
        for (const key of result.analyzed) analyzed.add(key);
        if (result.flows.length) {
          remember(instance ? {...project.context,runtimeApp:instance.appId,runtimeNode:instance.nodeId} : project.context);
          checks.push(...result.confirm);
          checks.push(async () => {
            for (const [type, original] of [['dataAccess',aliases],['globalVars',variables],...usedLists] as [string, Row[]][]) {
              const current = await readCalc('/calculation/projectJsonData', {type,groupId:'-1'});
              if (JSON.stringify(original) !== JSON.stringify(current))
                throw new HttpError(409, '取证期间的计算连接、词典或脚本登记已变化，请重新核对。');
            }
          });
          for (const flow of result.flows) {
            flows.push(flow);
            for (const {binding,alias} of relevant) {
              for (const use of flow.uses.filter(use => use.alias === alias && use.appId === binding.source.appId &&
                  use.tag === binding.point)) {
                binding.calculations.push({projectId:id,project:flow.project,scriptId:flow.scriptId,script:flow.script,
                  host:flow.host,direction:use.direction,line:use.line});
              }
            }
          }
        }
        if (result.complete) continue;
        addGap('部分计算脚本正文或动态引用未完整解析，检索命中仅作候选。');
      } else addGap('当前部署未启用计算正文只读目录，脚本检索仅能定位候选。');
      // end
      // Native GET scriptData acquires an editor lock. The native search returns location and script metadata without a lock.
      const terms = [...new Set(relevant.flatMap(item => item.terms))];
      for (const term of terms.sort()) {
        if (remaining <= 0) break;
        // The KF Gateway interpolates searchPattern into a downstream query string.
        if (!/^[\p{L}\p{M}\p{N}_ .-]{1,128}$/u.test(term)) {
          addGap('部分点名包含该版本无法安全转发的检索字符，计算脚本候选需人工核对。');
          continue;
        }
        remaining--;
        const hits = await readCalc('/calculation/scriptSearch', { searchPattern: term });
        if (!Array.isArray(hits)) { addGap('部分有权计算工程未能返回脚本检索结果。'); continue; }
        for (const row of hits.slice(0, 32)) {
          const meta = row?.originalData;
          // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
          if (analyzed.has(row?.type + ':' + row?.GUID)) continue;
          // end
          if (typeof row?.GUID !== 'string' || typeof row.type !== 'string' || !Object.hasOwn(hostNames, row.type) ||
              !Number.isSafeInteger(row.line) || row.line <= 0 ||
              meta?.enabled === false || meta?.enable === false || meta?.whetherenable === '否') continue;
          for (const { binding, terms: selectedTerms } of relevant) {
            if (!selectedTerms.includes(term) || binding.calculations.some(item => item.projectId === id &&
                // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
                item.scriptId === row.GUID && (item.direction !== 'candidate' || item.line === row.line))) continue;
                // end
            binding.calculations.push({ projectId: id, project: project.name, scriptId: row.GUID,
              script: meta?.functionName || meta?.name || row.scriptName || row.GUID, host: hostNames[row.type as ScriptHost],
              direction: 'candidate', line: row.line });
            remember(project.context);
          }
        }
        if (hits.length > 32) addGap('部分计算脚本检索结果超出本次展示范围。');
      }
    }
    if (!remaining) addGap('本轮最多核对 16 个计算脚本检索词。');
    for (const binding of targets) binding.calculations.sort((left, right) => left.projectId.localeCompare(right.projectId) ||
      left.scriptId.localeCompare(right.scriptId) || (left.line ?? 0) - (right.line ?? 0));
  }

  // modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
  function variablesForPoint(projectId: string, appId: string, tag: string) {
    const registration = uniqueRow(registered, row => row.projectId === projectId && row.appId === appId && row.point?.ref);
    if (!registration) return [];
    return variables.filter(variable => variable.projectId === projectId && variable.appId === appId &&
      variable.tag === tag && variable.sourceId === registration.point.ref && typeof variable.alias === 'string' &&
      variables.filter(row => row.alias === variable.alias).length === 1).map(row => row.alias as string);
  }
  for (const check of checks) await check();
  if (identity && await center.identity!(token) !== identity)
    throw new HttpError(403, '核对计算脚本期间账号已变化。');
  // end
  // Only reread authorized, resolved dependencies. A revocation during execution invalidates the whole result.
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const resolved = [...dependencies.values()];
  const upstreamWarnings: string[] = [];
  // end
  await Promise.all(resolved.map(dependency => center.require(token, dependency)));
  if (resolved.some(dependency => dependency.runtimeApp)) {
    const current = await center.call(token, opsRoute);
    if (resolved.some(dependency => dependency.runtimeApp && !instances(current, dependency.kind as ProjectKind, dependency.projectId)
        .some(app => app.appId === dependency.runtimeApp && app.nodeId === dependency.runtimeNode)))
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      throw new HttpError(409, '来源实例权限或节点归属已变化，请刷新后重新核对。');
    for (const dependency of resolved) {
      if (!dependency.runtimeApp || dependency.kind !== 'collection') continue;
      const row = uniqueRow(current.appResource, item => item.appId === dependency.runtimeApp &&
        item.projectId === dependency.projectId);
      if (row && [0,'0','stopped'].includes(row.appStatus))
        upstreamWarnings.push('数采 App '+dependency.runtimeApp+'（节点 '+dependency.runtimeNode+
          '）当前未运行。请在运维中心核对实例状态和采集连接，再按脚本周期重新取样。');
    }
      // end
  }
// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
  return {bindings, flows, upstreamWarnings, dependencies: resolved};
// end
}
// end
