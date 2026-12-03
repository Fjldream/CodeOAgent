// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { parse } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

function locations(source, file) {
  const { descriptor, errors } = parse(source, {filename:file});
  if (errors.length) throw errors[0];
  const entries = [];
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  function visit(parent, path, loopKeys = [], parentMarked = false, loopRoot = false) {
  // end
    let index = 0;
    for (const child of parent?.children || []) {
      if (child.type !== 1) continue;
      const id = path + '.' + index++;
      // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      const marked = child.tagType === 0 || /^(?:el-[a-z]|El[A-Z])/.test(child.tag);
      const loop = child.props.find(prop => prop.type === 7 && prop.name === 'for');
      const loops = Boolean(loop);
      const binding = loops && child.props.find(prop => prop.name === 'bind' && prop.arg?.content === 'key');
      const expression = binding?.exp?.content.trim();
      const simplePath = /^[\p{ID_Start}_$][\p{ID_Continue}$]*(?:\.[\p{ID_Start}_$][\p{ID_Continue}$]*)*$/u;
      const iteratorNames = loop?.exp?.content.split(/\s+(?:in|of)\s+/)[0].replace(/[()]/g,'').split(',').slice(1).map(name=>name.trim()) || [];
      const positional = expression && iteratorNames.includes(expression.split('.')[0]);
      const keys = loops ? [...loopKeys, !positional && simplePath.test(expression || '') ? expression : ''] : loopKeys;
      if (marked) entries.push({node:child, id, keys, root:!parentMarked, repeat:loops || loopRoot});
      else if (child.tagType === 1 && positional) entries.push({node:child, positional:true});
      visit(child, id, keys, marked || parentMarked, !marked && (loops || loopRoot));
      // end
      // end
    }
  }
  visit(descriptor.template?.ast, 'vue');
  return entries;
}

export function instrumentElements(file, source) {
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  for (const {node,id,keys,root,repeat,positional} of locations(source,file).reverse()) {
    const pos = node.loc.start.offset + node.tag.length + 1;
    if (positional) {
      source = source.slice(0,pos) + ' data-kf-studio-positional' + source.slice(pos);
      continue;
    }
    let attrs = ' data-kf-studio-id="' + id + '" data-kf-studio-file="' + file + '"';
    if (root) attrs += ' data-kf-studio-root';
    if (repeat) attrs += ' data-kf-studio-repeat';
    if (root || repeat) {
      const expressions = ['$.vnode.key', ...keys];
      attrs += ' data-kf-studio-key-paths="' + expressions.join(',') + '"';
      attrs += ' :data-kf-studio-keys="JSON.stringify([' + expressions.map(key => key || 'null').join(',') +
        '].map(k => typeof k === \'string\' || typeof k === \'number\' ? k : null))"';
    }
    source = source.slice(0,pos) + attrs + source.slice(pos);
  }
  // end
  return source;
}

export function elementRange(file, source, selection) {
  if (!selection || !file.endsWith('.vue')) return undefined;
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const matches = locations(source,file).filter(({node,id}) => id && (id === selection ||
    node.props.some(p => ['data-kf-edit-id','data-kf-label'].includes(p.name) && p.value?.content === selection)));
  // end
  if (matches.length !== 1) throw Error('源码中的选中元素已变化，请重新点选预览。');
  const {loc} = matches[0].node;
  if (source.slice(loc.start.offset,loc.end.offset) !== loc.source) throw Error('选区与当前源码不一致。');
  return {start:loc.start.offset, end:loc.end.offset};
}
// end
