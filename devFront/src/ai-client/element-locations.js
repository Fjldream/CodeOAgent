// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { parse } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

function locations(source, file) {
  const { descriptor, errors } = parse(source, {filename:file});
  if (errors.length) throw errors[0];
  const entries = [];
  function visit(parent, path) {
    let index = 0;
    for (const child of parent?.children || []) {
      if (child.type !== 1) continue;
      const id = path + '.' + index++;
      // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
      if (child.tagType === 0 || /^(?:el-[a-z]|El[A-Z])/.test(child.tag)) entries.push({node:child, id});
      // end
      visit(child, id);
    }
  }
  visit(descriptor.template?.ast, 'vue');
  return entries;
}

export function instrumentElements(file, source) {
  for (const {node,id} of locations(source,file).reverse()) {
    const pos = node.loc.start.offset + node.tag.length + 1;
    const attrs = ' data-kf-studio-id="' + id + '" data-kf-studio-file="' + file + '"';
    source = source.slice(0,pos) + attrs + source.slice(pos);
  }
  return source;
}

export function elementRange(file, source, selection) {
  if (!selection || !file.endsWith('.vue')) return undefined;
  const matches = locations(source,file).filter(({node,id}) => id === selection ||
    node.props.some(p => ['data-kf-edit-id','data-kf-label'].includes(p.name) && p.value?.content === selection));
  if (matches.length !== 1) throw Error('源码中的选中元素已变化，请重新点选预览。');
  const {loc} = matches[0].node;
  if (source.slice(loc.start.offset,loc.end.offset) !== loc.source) throw Error('选区与当前源码不一致。');
  return {start:loc.start.offset, end:loc.end.offset};
}
// end
