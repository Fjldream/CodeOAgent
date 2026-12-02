// modified by jinlong.feng at 2026-12-02 智能客户端代码补全
import { parse } from '@vue/compiler-dom';

const directives = ['v-if','v-else','v-else-if','v-for','v-model','v-show','v-bind','v-on','v-slot','v-text','v-html'];
const builtins = ['template','slot','component','Transition','TransitionGroup','KeepAlive','Teleport','Suspense'];

export function vueDocument(source) {
  // Only block offsets are used. The browser compiler's default entity decoder needs a DOM.
  const root = parse(source, {parseMode:'sfc', decodeEntities:text=>text, onError() {}});
  const blocks = root.children.filter(node => node.innerLoc).map(node => ({
    tag:node.tag, start:node.innerLoc.start.offset,
    end:node.innerLoc.end.offset === node.innerLoc.start.offset && !node.isSelfClosing &&
      !node.loc.source.endsWith('</' + node.tag + '>') ? source.length : node.innerLoc.end.offset,
  }));
  // Pad non-script regions so TypeScript and Monaco use the same UTF-16 offsets.
  let script = '', previous = 0;
  for (const block of blocks.filter(block => block.tag === 'script')) {
    script += source.slice(previous, block.start).replace(/[^\n\r]/g, ' ') + source.slice(block.start, block.end);
    previous = block.end;
  }
  return {blocks, script:script + '\nexport {};\n'};
}

function runtimeKeys(ts, checker, argument) {
  if (argument && ts.isArrayLiteralExpression(argument)) return argument.elements.filter(ts.isStringLiteral).map(item => item.text);
  if (argument && ts.isObjectLiteralExpression(argument)) return checker.getTypeAtLocation(argument).getProperties().map(p => p.name);
  return [];
}

function keysOfDeclaration(ts, checker, call) {
  if (call.arguments.length) return runtimeKeys(ts,checker,call.arguments[0]);
  const typeNode = call.typeArguments?.[0];
  if (!typeNode) return [];
  const type = checker.getTypeFromTypeNode(typeNode);
  const names = type.getProperties().map(p => p.name);
  for (const signature of type.getCallSignatures()) {
    const first = signature.getParameters()[0];
    if (!first) continue;
    const parameterType = checker.getTypeOfSymbolAtLocation(first, typeNode);
    for (const item of parameterType.types || [parameterType]) if (item.isStringLiteral()) names.push(item.value);
  }
  return names;
}

export function componentInterface(ts, program, filename) {
  const props = new Set(), events = new Set();
  const file = program.getSourceFile(filename);
  if (!file) return {props,events};
  const checker = program.getTypeChecker();
  function visit(node) {
    if (ts.isExportAssignment(node)) {
      const options = ts.isCallExpression(node.expression) ? node.expression.arguments[0] : node.expression;
      if (options && ts.isObjectLiteralExpression(options)) {
        for (const entry of options.properties) {
          if (!ts.isPropertyAssignment(entry)) continue;
          const target = entry.name.text === 'props' ? props : entry.name.text === 'emits' ? events : null;
          if (target) for (const name of runtimeKeys(ts,checker,entry.initializer)) target.add(name);
        }
      }
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const target = node.expression.text === 'defineProps' ? props : node.expression.text === 'defineEmits' ? events : null;
      if (target) for (const name of keysOfDeclaration(ts, checker, node)) target.add(name);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return {props,events};
}

export function templateContext(source, start, offset) {
  const before = source.slice(start, offset);
  const interpolation = before.lastIndexOf('{{');
  if (interpolation > before.lastIndexOf('}}')) return {expression:before.slice(interpolation + 2)};
  const tag = /<([\w.-]+)(\s+(?:[^<>"']|"[^"]*"|'[^']*')*)?$/.exec(before);
  const directive = /(?:^|\s)(?:[:@]|v-[\w-]+(?::[\w.-]+)?)[\w.:-]*\s*=\s*(["'])([^"']*)$/.exec(before);
  if (directive && before.slice(0, directive.index).lastIndexOf('<') > before.slice(0, directive.index).lastIndexOf('>')) return {expression:directive[2]};
  if (tag?.[2]) {
    const attribute = /(?:^|\s)([:@]?(?:[\w.:-]*))$/.exec(tag[2]);
    if (attribute) return {tag:tag[1],attribute:attribute[1]};
  }
  const partialTag = /<([\w.-]*)$/.exec(before);
  if (partialTag) return {partialTag:partialTag[1]};
  return {};
}

function kebab(name) { return name.replace(/([a-z0-9])([A-Z])/g,'$1-$2').toLowerCase(); }

export function templateSuggestions(ts, program, filename, context, resolveFile) {
  const file = program.getSourceFile(filename);
  if (!file) return [];
  const components = new Map();
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause?.name) continue;
    const target = resolveFile(statement.moduleSpecifier.text, filename);
    if (target?.endsWith('.vue.ts')) components.set(statement.importClause.name.text, target);
  }
  if (context.partialTag !== undefined) {
    const tags = [...builtins, ...components.keys()];
    return tags.map(tag => ({label:context.partialTag.includes('-') ? kebab(tag) : tag,kind:'class',detail:'Vue 组件或标签'}));
  }
  const component = [...components].find(([name]) => kebab(name) === kebab(context.tag));
  const contract = component ? componentInterface(ts, program, component[1]) : {props:[],events:[]};
  const prefix = /^(v-on:|v-bind:|@|:)/.exec(context.attribute)?.[0] || '';
  const event = prefix === '@' || prefix === 'v-on:';
  const names = event ? contract.events : contract.props;
  const entries = [...names].map(name => ({label:prefix+kebab(name),kind:event?'event':'property',detail:context.tag}));
  if (!prefix) entries.push(...directives.map(label => ({label,kind:'keyword',detail:'Vue 指令'})));
  return entries;
}
// end
