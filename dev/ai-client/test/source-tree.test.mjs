// modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, stat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { changeSourceTree } from '../../../devFront/src/ai-client/source-tree.js';
import { createStore } from '../src/project-store.mjs';

const files = {
  'src/main.js':'import App from "./App.vue";',
  'src/App.vue':'<script setup>import Card from "@/parts/Card";</script><template><Card/></template>',
  'src/parts/Card.vue':'<script>export { a } from "./helper.js";</script><template><div data-kf-file="src/parts/Card.vue"/></template>',
  'src/parts/helper.js':'export const a = 1;',
  'src/外部.js':'const p = import("./parts/helper.js"); // ./parts/helper.js\nconst label="./parts/helper.js";',
};
test('目录和文件更名更新静态、动态、重导出和组件定位，保留普通文本与同前缀目录',()=>{
  const renamed = changeSourceTree(files,['src/parts/empty','src/parts2'],'rename','src/parts','控件');
  assert.ok(renamed.files['src/App.vue'].includes('@/控件/Card'));
  assert.ok(renamed.files['src/控件/Card.vue'].includes('data-kf-file="src/控件/Card.vue"'));
  assert.equal(renamed.files['src/外部.js'],'const p = import("./控件/helper.js"); // ./parts/helper.js\nconst label="./parts/helper.js";');
  assert.ok(renamed.folders.includes('src/控件/empty'));
  const edited = changeSourceTree(renamed.files,renamed.folders,'rename','src/控件/helper.js','values.js');
  assert.ok(edited.files['src/控件/Card.vue'].includes('from "./values.js"'));
  const removed = changeSourceTree(edited.files,edited.folders,'delete','src/控件');
  assert.ok(removed.folders.includes('src/parts2'));
  assert.equal(removed.moved['src/控件/values.js'],null);
  assert.throws(()=>changeSourceTree(files,[],'delete','src/main.js'));
  assert.throws(()=>changeSourceTree(files,[],'mkdir','src','PARTS'));
});
test('保留引用后缀、目录入口和相对地址，空目录更名允许未完成的源码',()=>{
  const imports = {
    'src/main.js':'import view from "./ui";',
    'src/ui/index.js':'export default 1;',
    'src/extra.js':'export default 2;',
    'src/Page.vue':'<script src="./extra.js"></script><template><div/></template>',
    'src/links.js':'const url = new URL("./extra.js?raw#top", import.meta.url); const path = require.resolve("/src/extra.js");',
  };
  const renamed = changeSourceTree(imports,[],'rename','src/extra.js','ui.js').files;
  assert.equal(renamed['src/main.js'],'import view from "./ui/index.js";');
  assert.ok(renamed['src/Page.vue'].includes('src="./ui.js"'));
  assert.ok(renamed['src/links.js'].includes('"./ui.js?raw#top"'));
  assert.ok(renamed['src/links.js'].includes('"/src/ui.js"'));
  const unfinished = {...imports,'src/Page.vue':'<template><'};
  assert.ok(changeSourceTree(unfinished,['src/empty'],'rename','src/empty','空目录').folders.includes('src/空目录'));
  assert.throws(()=>changeSourceTree(unfinished,[],'rename','src/extra.js','next.js'));
});
test('完整目录保存只更新预期草稿，支持空目录和实际删除，兼容旧增量保存',async t=>{
  const root = await mkdtemp(join(tmpdir(),'kf-tree-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store = createStore(root);
  const bindings = {schema:2,pressure:null,alarm:null};
  for (const id of ['first','other']) store.create('tenant',id,id,bindings,'default','test',2);
  const original = store.open('tenant','first');
  const other = store.read('tenant','other');
  const updated = store.save('tenant','first',original.revision,{files,folders:['src/parts/empty']});
  assert.equal(await stat(join(store.open('tenant','first').draftPath,'src/parts/empty')).then(s=>s.isDirectory()),true);
  const renamed = changeSourceTree(files,updated.folders,'rename','src/parts','panels');
  const second = store.save('tenant','first',updated.revision,renamed);
  const cut = changeSourceTree(renamed.files,renamed.folders,'delete','src/panels');
  store.save('tenant','first',second.revision,cut);
  assert.deepEqual(store.read('tenant','first').files,cut.files);
  assert.throws(()=>store.save('tenant','first',second.revision,renamed),{status:409});
  const head = store.open('tenant','first');
  assert.throws(()=>store.save('tenant','first',head.revision,{files,folders:['../other']}),{status:400});
  assert.equal(store.open('tenant','first').revision,head.revision);
  store.save('tenant','first',head.revision,{files:{'src/main.js':'// updated'}});
  assert.ok(store.read('tenant','first').files['src/App.vue']);
  assert.equal(typeof await readFile(join(original.draftPath,'src/App.vue'),'utf8'),'string');
  assert.deepEqual(store.read('tenant','other'),other);
});
// end
