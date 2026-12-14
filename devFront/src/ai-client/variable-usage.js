// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
export {unexpectedSelectedReads} from './data-read-diff.js';
// end
// modified by jinlong.feng at 2026-12-02 工程变量维护
import { babelParse, parse, walkIdentifiers } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
export {elementRange as selectedRegionRange} from './element-locations.js';

export function selectedSetupContext(file, source) {
  const { descriptor, errors } = parse(source, {filename:file});
  if (errors.length) throw Error('选中组件解析失败，请先构建预览。');
  if (descriptor.scriptSetup?.src || descriptor.script?.src) throw Error('选中组件使用外部脚本，请先在代码编辑器处理该脚本。');
  return {
    setupEnd:descriptor.scriptSetup?.loc.end.offset ?? -1,
    setup:descriptor.scriptSetup?.content ?? '',
    script:descriptor.script?.content ?? '',
  };
}
// end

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
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
export function hasSelectedAlarmRead(file, source, method, aggregate) {
  if (!['useAlarms', 'queryAlarmHistory'].includes(method)) return false;
  return inspectFile(file, {[file]:source}, undefined, method, Boolean(aggregate)).lines.length > 0;
}

function mayOmitSource(node) {
  if (!node || node.type === 'Identifier' && node.name === 'undefined') return true;
  if (node.type === 'LogicalExpression' && ['||','??'].includes(node.operator)) return mayOmitSource(node.right);
  if (node.type === 'ConditionalExpression') return mayOmitSource(node.consequent) || mayOmitSource(node.alternate);
  return false;
}

function inspectFile(file, files, alias, method, aggregate) {
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  const archive = method === 'queryAlarmHistory';
  const history = archive || method === 'queryHistory';
  // end
  const realtime = Boolean(method);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  const aliasArgument = {usePoint:0,queryHistory:0,usePoints:0,readFields:1,queryRawHistory:1,
    querySampledHistory:1,appendHistory:1,queryHistoryByCount:1,historyAtTimes:1,writePoint:1,writeField:1,acknowledgePointAlarm:1};
  const methods = method ? [method] : Object.keys(aliasArgument);
  const importedNames = new Map();
// end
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
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
          else if (binding.type === 'ImportSpecifier' && methods.includes(binding.imported.name)) {
            imports.add(binding.local.name);
            importedNames.set(binding.local.name,binding.imported.name);
          }
// end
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
        // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
        if (history) referenced.add(id.name);
        // end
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
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      if (!method) {
        const called = callee === id ? importedNames.get(id.name) :
          (callee.computed ? staticText(callee.property) : callee.property.name);
        const argument = call.arguments[aliasArgument[called]];
        const values = argument?.type === 'ArrayExpression' ? argument.elements : [argument];
        for (const value of values) {
          const key = staticText(value);
          if (key === undefined) warnings.add('变量名运行时确定');
          else {
            literalAliases.add(key);
            if (key === alias) lines.add(offset + id.loc.start.line);
          }
        }
        return;
      }
      const name = staticText(call.arguments[0]);
// end
      // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
      if (name !== undefined) literalAliases.add(name);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      if (method === 'queryHistory' && (![3, 4].includes(call.arguments.length) ||
          call.arguments.slice(1).some(arg => arg.type === 'NullLiteral' || arg.name === 'undefined' || staticText(arg) === ''))) return;
// end
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
      // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (archive && (![2, 3].includes(call.arguments.length) || call.arguments.slice(0, 2).some(arg => arg.type === 'NullLiteral' || arg.name === 'undefined' || staticText(arg) === ''))) return;
      if (archive && call.arguments[2] && (call.arguments[2].type === 'NullLiteral' || staticText(call.arguments[2]) === '' ||
          aggregate === undefined && call.arguments[2].name === 'undefined')) return;
      if (method === 'useAlarms' && call.arguments.length > 1) return;
      if (aggregate && !mayOmitSource(call.arguments[archive ? 2 : 0])) return;
      // end
// end
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (archive || method === 'useAlarms' || name === alias) {
      // end
      // end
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
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
    }, history);
    // end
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
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    if (node?.type === 1 && /^(Scene3D|scene-3d)$/.test(node.tag) && (!method || method === 'usePoint')) {
      const attr=node.props.find(p=>p.type===6 && ['part-bindings','partBindings'].includes(p.name));
      if (attr) {
        try {
          for (const row of JSON.parse(attr.value.content)) for (const field of row.fields || []) {
            if (!field.alias) continue;
            literalAliases.add(field.alias);
            if (field.alias === alias) lines.add(attr.loc.start.line);
          }
        } catch {warnings.add('三维部件绑定需要核对');}
      }
    }
// end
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
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
// Include visible list items in the existing planner outline without forwarding scripts or live values.
function repeatedLabels(descriptor) {
  const collections = new Set(), groups = [];
  function findLoops(node) {
    for (const prop of node.props || []) {
      if (prop.type !== 7 || prop.name !== 'for') continue;
      const name = /\s+(?:in|of)\s+([\w$]+)\s*$/.exec(prop.exp?.content || '')?.[1];
      if (name) collections.add(name);
    }
    for (const child of node.children || []) findLoops(child);
  }
  if (descriptor.template?.ast) findLoops(descriptor.template.ast);
  if (!collections.size || !descriptor.scriptSetup) return groups;
  let body;
  try { body = babelParse(descriptor.scriptSetup.content,moduleOptions).program.body; } catch { return groups; }
  for (const statement of body) {
    if (statement.type !== 'VariableDeclaration') continue;
    for (const {id,init} of statement.declarations) {
      if (!collections.has(id.name)) continue;
      const list = init?.type === 'CallExpression' && ['ref','shallowRef','reactive'].includes(init.callee.name) ? init.arguments[0] : init;
      if (list?.type !== 'ArrayExpression') continue;
      const labels = [];
      for (const entry of list.elements) {
        const prop = entry?.properties?.find(p => !p.computed && ['name','label','title','caption'].includes(p.key?.name || p.key?.value));
        const name = prop && staticText(prop.value);
        if (name?.trim() && name.length <= 80 && !labels.includes(name)) labels.push(name);
        if (labels.length === 12) break;
      }
      if (labels.length > 1) groups.push(labels);
      if (groups.length === 4) return groups;
    }
  }
  return groups;
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
export function mountedVueFiles(files, entry) {
  const visited = new Set([entry]);
  for (const file of visited) {
    if (typeof files[file] !== 'string' || !/\.(?:js|vue)$/.test(file)) continue;
    for (const child of inspectFile(file, files, undefined, 'usePoint').dependencies) visited.add(child);
  }
  return visited;
}

// modified by jinlong.feng at 2026-12-11 智能客户端候选稿自动消重
// Only omit newly generated composables when the mounted page already calls its own implementation.
export function redundantNewComposables(files, additions, reachable, goal = '') {
  const missing = Object.keys(additions).filter(path => !reachable.has(path) &&
    /^src\/composables\/(?:[\w-]+\/)*use[A-Z]\w*\.js$/.test(path) && !goal.includes(path.split('/').pop()));
  if (!missing.length) return [];
  const dependencies = new Set(), usedLocals = new Set();
  for (const [path, source] of Object.entries(files)) {
    if (!/\.(?:vue|js)$/.test(path) || typeof source !== 'string') continue;
    const usage = inspectFile(path, files);
    if (usage.warnings.some(note => /未完整解析|动态导入|外部脚本/.test(note)) ||
        /import\s*\.\s*meta|\brequire\s*\(/.test(source)) return [];
    for (const dependency of usage.dependencies) dependencies.add(dependency);
    if (!reachable.has(path) || !path.endsWith('.vue')) continue;
    const setup = parse(source, {filename:path}).descriptor.scriptSetup;
    if (!setup) continue;
    const program = babelParse(setup.content, moduleOptions).program;
    const functions = program.body.filter(node => node.type === 'FunctionDeclaration' && node.id);
    for (const fn of functions) {
      if (!/^use[A-Z]/.test(fn.id.name)) continue;
      walkIdentifiers(program, (id, parent) => {
        if (isCall(parent) && parent.callee === id && id.name === fn.id.name &&
            (id.start < fn.start || id.start >= fn.end)) usedLocals.add(id.name);
      }, true);
    }
  }
  return missing.filter(path => {
    if (dependencies.has(path)) return false;
    const name = path.split('/').pop().slice(0,-3);
    if (!usedLocals.has(name)) return false;
    const exports = babelParse(files[path], moduleOptions).program.body.filter(node => node.type.startsWith('Export'));
    return exports.length === 1 && exports[0].declaration?.type === 'FunctionDeclaration' &&
      exports[0].declaration.id?.name === name;
  });
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
import { applicationModule } from '../../../dev/ai-client/src/project-assets.mjs';

function registeredPages(files, entry, descriptor) {
  const script = descriptor.scriptSetup || descriptor.script;
  if (!script) return;
  const body = babelParse(script.content,moduleOptions).program.body;
  const registration = body.find(node => node.type === 'ImportDeclaration' &&
    node.specifiers.some(spec => spec.imported?.name === 'pages') &&
    node.specifiers.some(spec => spec.imported?.name === 'defaultPageId'));
  if (!registration) return;
  const registry = dependency(entry, registration.source.value, files);
  if (!registry) return;
  const definitions = babelParse(files[registry],moduleOptions).program.body;
  const declarations = definitions.flatMap(node => node.type === 'ExportNamedDeclaration' ? node.declaration?.declarations || [] : []);
  const list = declarations.find(decl => decl.id.name === 'pages')?.init;
  const defaultLiteral = declarations.find(decl => decl.id.name === 'defaultPageId')?.init;
  const defaultId = defaultLiteral?.value;
  if (list?.type !== 'ArrayExpression') return;
  const components = new Map();
  for (const node of definitions.filter(node => node.type === 'ImportDeclaration')) {
    const file = dependency(registry, node.source.value, files);
    for (const spec of node.specifiers) if (spec.type === 'ImportDefaultSpecifier' && file?.endsWith('.vue')) components.set(spec.local.name,file);
  }
  const pages = [];
  for (const item of list.elements) {
    if (item?.type !== 'ObjectExpression') return;
    const field = key => item.properties.find(prop => (prop.key?.name || prop.key?.value) === key)?.value;
    const id = field('id')?.value, title = field('title')?.value, file = components.get(field('component')?.name);
    if (!file || typeof id !== 'string' || !id.trim() || typeof title !== 'string' || !title.trim() || pages.some(page => page.id === id)) return;
    pages.push({id,title,file});
  }
  const home = pages.find(page => page.id === defaultId)?.file;
  if (home) return {entry,home,registry,defaultId,pages,defaultRange:[defaultLiteral.start,defaultLiteral.end]};
}
// end

// Resolve conventional Vue startup and a pure single-page shell. A business App remains its own page.
export function projectPageLayout(files) {
  let entry = 'src/App.vue';
  try {
    const program = babelParse(files['src/main.js'] || '',moduleOptions).program.body;
    const imports = program.filter(node=>node.type === 'ImportDeclaration');
    const factories = new Set(imports.filter(node=>node.source.value === 'vue').flatMap(node=>node.specifiers)
      .filter(spec=>spec.imported?.name === 'createApp').map(spec=>spec.local.name));
    const roots = new Set();
    for (const statement of program) {
      const expressions = statement.type === 'VariableDeclaration' ? statement.declarations.map(decl=>decl.init) : [statement.expression];
      for (let expr of expressions) {
        while (isCall(expr) && isMember(expr.callee)) expr = expr.callee.object;
        if (isCall(expr) && factories.has(expr.callee.name)) roots.add(expr.arguments[0]?.name);
      }
    }
    if (roots.size === 1) {
      const source = imports.find(node=>node.specifiers.some(spec=>spec.type === 'ImportDefaultSpecifier' && roots.has(spec.local.name)));
      const path = dependency('src/main.js',source?.source.value,files);
      if (path?.endsWith('.vue')) entry = path;
    }
    if (typeof files[entry] === 'string') {
      const {descriptor,errors} = parse(files[entry],{filename:entry});
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
      const registered = !errors.length && registeredPages(files,entry,descriptor);
      if (registered) return registered;
      // end
      if (!errors.length && descriptor.scriptSetup && !descriptor.script && !descriptor.styles.length) {
        const body = babelParse(descriptor.scriptSetup.content,moduleOptions).program.body;
        const children = descriptor.template?.ast?.children.filter(node=>node.type !== 3 && !(node.type===2 && !node.content.trim())) || [];
        const root = children[0];
        if (children.length===1 && root.type===1 && root.tagType===1 && !root.props.length && !root.children.length &&
            body.length===1 && body[0].type==='ImportDeclaration') {
          const spec = body[0].specifiers[0];
          const local = root.tag.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
          const path = dependency(entry,body[0].source.value,files);
          if (spec?.type==='ImportDefaultSpecifier' && spec.local.name.toLowerCase()===local.toLowerCase() &&
              path?.endsWith('.vue') && path!==entry) return {entry,home:path};
        }
      }
    }
  } catch { /* A draft may contain an incomplete edit. Keep its entry available. */ }
  return {entry,home:entry};
}
// end
// modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
function navigationOutline(template) {
  const landmarks = [];
  let hasNavigation = false;
  function visit(node) {
    if (!node || landmarks.length >= 8) return;
    if (node.props?.some(prop => prop.name === 'if' && prop.exp?.content?.trim() === 'false')) return;
    const isNav = node.tag === 'nav' || node.props?.some(prop => prop.name === 'role' && prop.value?.content === 'navigation');
    if (isNav) {
      hasNavigation = true;
      const attributes = node.props.filter(prop => ['class','aria-label'].includes(prop.name)).map(prop => prop.loc.source);
      const buttons = node.children.filter(child => ['button','el-button','a','router-link'].includes(child.tag));
      const controls = buttons.slice(0,2).map(child => [child.tag,child.props.find(prop => prop.name === 'for')?.loc.source].filter(Boolean).join(' '));
      landmarks.push([node.tag,...attributes,...controls].join(' ').slice(0,240));
    } else if (node.tag === 'slot') landmarks.push('slot');
    for (const child of node.children || []) visit(child);
  }
  visit(template);
  return hasNavigation ? landmarks : [];
}
// end
// modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
export function workspaceOutline(files, styleFiles = []) {
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
  return Object.keys(files).filter(file => applicationModule(file) || (file.endsWith('.vue') && file !== 'src/KfLocalForm.vue')).map(file => {
    if (applicationModule(file)) {
      const info = file.endsWith('.js') ? inspectFile(file,files) : null;
      return {file,labels:[],uses:[...(info?.dependencies || [])],points:[...(info?.literalAliases || [])].slice(0,32)};
    }
    // end
    const {dependencies, literalAliases} = inspectFile(file,files);
    const labels = [];
    function visit(node) {
      if (labels.length >= 12) return;
      if (node.type === 2 && node.content.trim()) labels.push(node.content.trim().slice(0,90));
      for (const child of node.children || []) visit(child);
    }
    // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
    const descriptor = parse(files[file],{filename:file}).descriptor;
    if (descriptor.template?.ast) visit(descriptor.template.ast);
    const visibleLabels = [...new Set(labels)];
    const choiceGroups = repeatedLabels(descriptor);
    // modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
    const navigation = navigationOutline(descriptor.template?.ast);
    // modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
    const styleSample = styleFiles.includes(file) && descriptor.styles.find(block => block.content.trim())?.content.trim().slice(0,1000);
    return {file, labels:visibleLabels, ...(styleSample && {styleSample}), ...(navigation.length && {navigation}), ...(choiceGroups.length && {choiceGroups}), uses:[...dependencies], points:[...literalAliases].slice(0,32)};
    // end
    // end
    // end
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
