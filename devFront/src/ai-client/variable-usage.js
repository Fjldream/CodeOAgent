// modified by jinlong.feng at 2026-12-02 工程变量维护
import { babelParse, parse, walkIdentifiers } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

const moduleOptions = {sourceType: 'module', plugins: ['typescript', 'jsx']};
const isCall = node => node && ['CallExpression', 'OptionalCallExpression'].includes(node.type);
const isMember = node => node && ['MemberExpression', 'OptionalMemberExpression'].includes(node.type);

function staticText(node) {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked;
}

function dependency(from, spec, files) {
  if (!spec || !/^(?:\.\.?\/|@\/|\/src\/)/.test(spec)) return;
  const base = new URL(from, 'https://project.invalid/');
  const path = decodeURIComponent(new URL(spec.replace(/^@\//, '/src/'), base).pathname.slice(1));
  return [path, path + '.vue', path + '.js', path + '/index.js'].find(p => Object.hasOwn(files, p));
}

// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
function inspectFile(file, files, alias, method) {
  const realtime = Boolean(method);
  const methods = method ? [method] : ['usePoint','queryHistory'];
  const literalAliases = new Set();
  let chart = false;
// end
  const readBindings = new Map(), referenced = new Set();
  const components = new Map(), renderedTags = new Set();
  // end
  const imports = new Set(), namespaces = new Set(), dependencies = new Set(), lines = new Set(), warnings = new Set();
  function inspect(tree, offset) {
    for (const statement of tree.program.body) {
      const spec = statement.source?.value;
      if (spec === '@kf/client') {
        for (const binding of statement.specifiers || []) {
          if (binding.type === 'ImportNamespaceSpecifier') namespaces.add(binding.local.name);
          // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
          // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
          else if (binding.type === 'ImportSpecifier' && methods.includes(binding.imported.name)) imports.add(binding.local.name);
          // end
          // end
          else if (statement.type.startsWith('Export')) warnings.add('转导出 SDK，需要核对调用方');
        }
        if (statement.type === 'ExportAllDeclaration') warnings.add('转导出 SDK，需要核对调用方');
      }
      const imported = dependency(file, spec, files);
      // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
      if (imported && realtime && file.endsWith('.vue') && imported.endsWith('.vue') && statement.type === 'ImportDeclaration') {
        components.set(imported, statement.specifiers.map(s => s.local.name));
      } else if (imported) dependencies.add(imported);
      // end
    }
    if (!tree.program.body.length) return;
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
    walkIdentifiers(tree.program, (id, parent, stack, isReference, isLocal) => {
      if (!isReference) return;
      if (isLocal) {
        if (method === 'queryHistory') referenced.add(id.name);
        return;
      }
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
      if (realtime) referenced.add(id.name);
      // end
      let callee = id, call = parent;
      if (namespaces.has(id.name)) {
        if (!isMember(parent) || parent.object !== id) {
          warnings.add('SDK 命名空间被传递，需要核对调用方'); return;
        }
        const key = parent.computed ? staticText(parent.property) : parent.property?.name;
        if (key === undefined) warnings.add('SDK 方法名运行时确定');
        // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
        // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
        if (!methods.includes(key)) return;
        // end
        // end
        callee = parent; call = stack.at(-2);
      } else if (!imports.has(id.name)) return;
      if (!isCall(call) || call.callee !== callee) {
        warnings.add('点位函数被传递，需要核对调用方'); return;
      }
      const name = staticText(call.arguments[0]);
      // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
      if (name !== undefined) literalAliases.add(name);
      if (method === 'queryHistory' && (call.arguments.length !== 3 ||
          call.arguments.slice(1).some(arg => arg.type === 'NullLiteral' || arg.name === 'undefined' || staticText(arg) === ''))) return;
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
      if (name === alias) {
        const line = offset + id.loc.start.line;
        // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
        let parentIndex = stack.lastIndexOf(call) - 1;
        if (stack[parentIndex]?.type === 'AwaitExpression') parentIndex--;
        const enclosing = stack[parentIndex];
        // end
        if (realtime && enclosing?.type === 'VariableDeclarator' && enclosing.id.type === 'Identifier') {
          readBindings.set(enclosing.id.name, line);
        } else if (!realtime || enclosing?.type !== 'ExpressionStatement') lines.add(line);
      }
      // end
      if (name === undefined) warnings.add('变量名运行时确定');
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
    }, method === 'queryHistory');
    // end
    // Track literal lazy imports even inside callbacks.
    const queue = [tree.program];
    while (queue.length) {
      const node = queue.pop();
      if (node.type === 'ImportExpression' || (isCall(node) && node.callee.type === 'Import')) {
        const spec = staticText(node.source || node.arguments?.[0]);
        const target = dependency(file, spec, files);
        if (target) dependencies.add(target);
        if (!spec || spec === '@kf/client') warnings.add('动态导入需要核对');
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) queue.push(...value.filter(x => x?.type));
        else if (value?.type) queue.push(value);
      }
    }
  }
  function script(text, offset) { inspect(babelParse(text, moduleOptions), offset); }
  function template(node) {
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
    if (node?.type === 1 && /^(?:polyline|canvas|HistoryTrend|history-trend|v-chart|VChart)$/i.test(node.tag)) chart = true;
    if (node?.type === 2 && /历史曲线|历史趋势|historical trend/i.test(node.content)) chart = true;
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
    if (realtime && node?.type === 1) renderedTags.add(node.tag.replaceAll('-', '').toLowerCase());
    if (node?.type === 4 && !node.isStatic && node.content && (realtime || [...imports, ...namespaces].some(name => node.content.includes(name)))) {
      try { script(node.content, node.loc.start.line - 1); }
      catch { warnings.add('模板表达式需要核对'); }
    }
    // end
    if (node?.type === 5) template(node.content);
    for (const prop of node?.props || []) { template(prop.exp); template(prop.arg); }
    for (const child of node?.children || []) template(child);
  }
  try {
    if (file.endsWith('.js')) script(files[file], 0);
    else {
      const {descriptor, errors} = parse(files[file], {filename:file});
      if (errors.length) warnings.add('Vue 源码未完整解析');
      for (const block of [descriptor.script, descriptor.scriptSetup].filter(Boolean)) {
        if (block.src) {
          const imported = dependency(file, block.src, files);
          if (imported) dependencies.add(imported); else warnings.add('外部脚本需要核对');
        } else script(block.content, block.loc.start.line - 1);
      }
      template(descriptor.template?.ast);
    }
  } catch { warnings.add('源码未完整解析'); }
  // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
  for (const [path,names] of components) {
    if (names.some(name => renderedTags.has(name.toLowerCase()) || referenced.has(name))) dependencies.add(path);
  }
  for (const [name,line] of readBindings) if (referenced.has(name)) lines.add(line);
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  return {dependencies, literalAliases, chart, lines:[...lines].sort((a,b) => a-b), warnings:[...warnings]};
  // end
}

// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
export function workspaceOutline(files) {
  return Object.keys(files).filter(file => file.endsWith('.vue') && file !== 'src/KfLocalForm.vue').map(file => {
    const {dependencies, literalAliases} = inspectFile(file,files);
    const labels = [];
    function visit(node) {
      if (labels.length >= 12) return;
      if (node.type === 2 && node.content.trim()) labels.push(node.content.trim().slice(0,90));
      for (const child of node.children || []) visit(child);
    }
    const template = parse(files[file],{filename:file}).descriptor.template;
    if (template?.ast) visit(template.ast);
    return {file, labels:[...new Set(labels)], uses:[...dependencies], points:[...literalAliases].slice(0,32)};
  });
}
// end
export function pointNamesInFile(files, file) {
  return [...inspectFile(file, files).literalAliases];
}

export function historyEditTargets(files, entry, variables, message) {
  if (/(?:新增|新建|添加|再加|另加|add (?:another|a new)|create)/iu.test(message)) return [];
  const candidates = [], reachable = new Set([entry]);
  for (const file of reachable) {
    if (!/\.(vue|js)$/.test(file) || typeof files[file] !== 'string') continue;
    const info = inspectFile(file, files, undefined, 'usePoint');
    for (const dependency of info.dependencies) reachable.add(dependency);
    if (!file.endsWith('.vue') || !info.chart) continue;
    // A page that only mounts a chart component is not its implementation.
    if (info.dependencies.size && !info.literalAliases.size && !/<(?:svg|canvas)\b|\bqueryHistory\b/i.test(files[file])) continue;
    candidates.push({file, aliases:pointNamesInFile(files,file)});
  }
  const named = (variables || []).filter(({alias,tag}) => [alias,tag].some(name =>
    name && new RegExp('(?<![a-z0-9_])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9_])','iu').test(message)));
  const matching = candidates.filter(candidate => named.some(p => candidate.aliases.includes(p.alias)));
  return (matching.length ? matching : candidates).map(candidate => candidate.file);
}
// end

// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
export function hasPointRead(files, entry, alias, original, method) {
// end
  function reachableReads(sources) {
    const reads = new Set(), reachable = new Set([entry]);
    for (const file of reachable) {
      if (!/\.(vue|js)$/.test(file) || typeof sources[file] !== 'string') continue;
      // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
      const {lines, dependencies} = inspectFile(file, sources, alias, method);
      // end
      if (lines.length) reads.add(file);
      for (const dependency of dependencies) reachable.add(dependency);
    }
    return reads;
  }
  const reads = reachableReads(files);
  if (!original || !reads.size) return Boolean(reads.size);
  const previous = reachableReads(original);
  return [...reads].some(file => !previous.has(file) || original[file] !== files[file]);
}
// end

export function variableUsage(files, alias) {
  const inspected = new Map(), parents = new Map();
  for (const file of Object.keys(files).filter(path => /\.(vue|js)$/.test(path))) {
    const info = inspectFile(file, files, alias);
    inspected.set(file, info);
    for (const dep of info.dependencies) {
      if (!parents.has(dep)) parents.set(dep, new Set());
      parents.get(dep).add(file);
    }
  }
  function callers(seeds) {
    const reached = new Set(seeds);
    for (const file of reached) for (const parent of parents.get(file) || []) reached.add(parent);
    return reached;
  }
  const affected = callers([...inspected.keys()].filter(file => inspected.get(file).lines.length));
  const uncertain = callers([...inspected.keys()].filter(file => inspected.get(file).warnings.length));
  return [...inspected].flatMap(([file, {lines, warnings}]) => {
    const indirect = !lines.length && affected.has(file) && file.endsWith('.vue');
    const possible = uncertain.has(file) && (warnings.length || file.endsWith('.vue'));
    if (!lines.length && !indirect && !possible) return [];
    return [{file, lines, indirect, warning: warnings.join('、') || (possible ? '依赖的文件需要核对' : '')}];
  }).sort((a,b) => Number(!!b.lines.length) - Number(!!a.lines.length) || a.file.localeCompare(b.file));
}
// end
