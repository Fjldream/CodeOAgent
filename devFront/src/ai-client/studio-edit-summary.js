// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
import { parse } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';
import { pointNamesInFile } from './variable-usage.js';

function collectText(block, titles, labels) {
  function visit(node) {
    if (node.type === 1 && node.children.length && node.children.every(child => child.type === 2)) {
      const label = node.children.map(child => child.content).join('').trim();
      if (label && label.length <= 80) {
        const set = /^h[1-6]$/i.test(node.tag) ? titles : labels;
        set.add(label);
      }
    }
    for (const child of node.children || []) visit(child);
  }
  if (block?.ast) visit(block.ast);
}

function nonStyleBlocks(descriptor) {
  return JSON.stringify([descriptor.template, descriptor.script, descriptor.scriptSetup, ...descriptor.customBlocks]
    .map(block => block && [block.type, block.attrs, block.content]));
}

function listNames(names) {
  return names.slice(0, 3).map(name => '「' + name + '」').join('、') +
    (names.length > 3 ? '等 ' + names.length + ' 项' : '');
}

export function summarizeAppliedVue(before, after, paths, variables) {
  const oldTitles = new Set(), newTitles = new Set(), oldLabels = new Set(), newLabels = new Set();
  const registered = new Set((variables || []).map(variable => variable.alias));
  const addedPoints = new Set();
  let styleOnly = paths.length > 0;
  for (const file of paths) {
    if (!file.endsWith('.vue')) { styleOnly = false; continue; }
    const old = before[file] === undefined ? null : parse(before[file], {filename:file}).descriptor;
    const next = parse(after[file], {filename:file}).descriptor;
    collectText(old?.template, oldTitles, oldLabels);
    collectText(next.template, newTitles, newLabels);
    if (registered.size) {
      const existing = new Set(old ? pointNamesInFile(before, file) : []);
      for (const name of pointNamesInFile(after, file)) {
        if (registered.has(name) && !existing.has(name)) addedPoints.add(name);
      }
    }
    if (!old || !(old.styles.length || next.styles.length) || nonStyleBlocks(old) !== nonStyleBlocks(next)) styleOnly = false;
  }
  const titles = [...newTitles].filter(title => !oldTitles.has(title));
  const labels = [...newLabels].filter(label => !oldLabels.has(label));
  const details = [];
  if (titles.length) details.push('页面现在显示标题' + listNames(titles) + '。');
  else if (labels.length) details.push('页面现在显示' + listNames(labels) + '。');
  if (addedPoints.size) details.push('已在改动的组件中引用工程变量' + listNames([...addedPoints]) + '。');
  if (details.length) return details.join('');
  if (styleOnly) return '已更新页面样式。';
  return paths.length === 1 ? '已更新 ' + paths[0].split('/').at(-1) + ' 的内容。' : '本次共更新 ' + paths.length + ' 个工程文件。';
}
// end
