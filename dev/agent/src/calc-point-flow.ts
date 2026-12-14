// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
import { parse } from 'acorn';
import { scriptBindings } from './js-bindings.ts';

type Node = any;
type Row = Record<string, any>;
export type PointUse = {
  alias: string;
  tag: string;
  direction: 'read' | 'write' | 'local';
  line: number;
  method: string;
  dictionary?: string;
};
const hostCall = /^(?:Asyn)?(?:KIO|KS)(?:Query|Update)Datas$/;
const ioTypes = new Set(['IO_Number', 'IO_String', 'IO_Boolean']);

// Parse the persisted module, including its formal parameters. Nobody executes customer code here.
export function calculationPointUses(source: string, dictionary: Row[] = []) {
  const uses: PointUse[] = [];
  const gaps = new Set<string>();
  const entries = new Map<string, Row | null>();
  for (const item of dictionary) {
    if (typeof item.name === 'string') entries.set(item.name, entries.has(item.name) ? null : item);
  }
  try {
    const tree = parse(source, { ecmaVersion: 'latest', allowReturnOutsideFunction: true,
      allowAwaitOutsideFunction: true, ranges: true, locations: true });
    const parents = new WeakMap<Node, Node>();
    const nodes: Node[] = [];
    function visit(node: Node, parent?: Node) {
      if (!node?.type || typeof node.type !== 'string') return;
      if (parent) parents.set(node, parent);
      nodes.push(node);
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) {
          for (const item of child) visit(item, node);
        } else if (child && typeof child === 'object') visit(child, node);
      }
    }
    visit(tree);
    const scope = scriptBindings(tree, parents);
    const external = (node: Node) => node?.type === 'Identifier' && !scope.declared(node) ? node.name : undefined;
    function literal(node: Node): string | undefined {
      const value = scope.resolve(node);
      if (value?.type === 'Literal' && typeof value.value === 'string') return value.value;
      if (value?.type === 'TemplateLiteral' && !value.expressions.length) return value.quasis[0].value.cooked;
    }
    function hostName(node: Node): string | undefined {
      if (node?.type !== 'MemberExpression') return external(node);
      if (!['global', 'globalThis'].includes(external(node.object))) return;
      return node.computed ? literal(node.property) : node.property.name;
    }
    // A const array/object can still be mutated. Only follow a uniquely consumed local initializer.
    function container(node: Node, type: string) {
      if (node?.type === type) return node;
      if (node?.type !== 'Identifier') return;
      const binding = scope.reference(node)?.resolved;
      if (!binding || binding.references.filter((ref: Node) => ref.isRead()).length !== 1) return;
      const value = scope.resolve(node);
      if (value?.type === type && binding.defs[0].node.init === value) return value;
    }
    function writeName(node: Node) {
      const row = container(node, 'ObjectExpression');
      if (!row || row.properties.some((p: Node) => p.type !== 'Property' || p.computed || p.kind !== 'init')) return;
      const names = row.properties.filter((p: Node) => (p.key.name ?? p.key.value) === 'N');
      return names.length === 1 ? literal(names[0].value) : undefined;
    }
    const replaced = new Set<string>();
    for (const node of nodes) {
      if (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression') {
        const name = hostName(node.left ?? node.argument);
        if (name && hostCall.test(name)) replaced.add(name);
      }
    }
    for (const node of nodes) {
      if (uses.length >= 96) { gaps.add('已达到单脚本点引用上限'); break; }
      const line = node.loc.start.line;
      if (node.type === 'CallExpression') {
        const method = hostName(node.callee);
        if (!method || !hostCall.test(method)) continue;
        const alias = literal(node.arguments[0]);
        const array = container(node.arguments[1], 'ArrayExpression');
        const direction = method.includes('Query') ? 'read' : 'write';
        if (!alias || !array || replaced.has(method)) {
          gaps.add('第 ' + line + ' 行的宿主调用、连接或点集合需动态确定');
          continue;
        }
        for (const element of array.elements) {
          if (uses.length >= 96) { gaps.add('已达到单脚本点引用上限'); break; }
          const tag = direction === 'read' ? literal(element) : writeName(element);
          if (tag) uses.push({alias, tag, direction, line, method});
          else gaps.add('第 ' + line + ' 行含动态点名或写入对象');
        }
        continue;
      }
      if (!entries.size || !['Identifier', 'MemberExpression'].includes(node.type)) continue;
      const name = hostName(node);
      if (!name || !entries.has(name)) continue;
      const row = entries.get(name);
      if (!row) { gaps.add('词典变量存在重名'); continue; }
      if (!ioTypes.has(row.type) || !row.dataSourceName || !row.TagName) continue;
      const parent = parents.get(node);
      const ref = scope.reference(node);
      if (node.type === 'Identifier' && !ref) continue;
      if (parent?.type === 'CallExpression' && parent.callee === node) continue;
      const assignment = parent?.type === 'AssignmentExpression' && parent.left === node;
      const update = parent?.type === 'UpdateExpression';
      const use = {alias: row.dataSourceName, tag: row.TagName, dictionary: name, line, method: 'IO 词典'};
      if (ref ? ref.isRead() : !assignment || parent.operator !== '=') uses.push({...use, direction: 'read'});
      // The KF dictionary mirrors subscribed samples. Assigning a JS global alone is not an adapter write.
      if (ref ? ref.isWrite() : assignment || update) uses.push({...use, direction: 'local'});
    }
  } catch {
    return {uses: [], gaps: ['脚本语法或作用域无法静态解析']};
  }
  return {uses, gaps: [...gaps]};
}
// end
