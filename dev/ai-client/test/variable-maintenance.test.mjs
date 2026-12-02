// modified by jinlong.feng at 2026-12-02 工程变量维护
import assert from 'node:assert/strict';
import test from 'node:test';
import { variableUsage } from '../../../devFront/src/ai-client/variable-usage.js';

test('变量引用区分页面、共享组件和 JS 依赖，排除注释和同名局部函数', () => {
  const files = {
    'src/pages/A.vue': '<script setup>import Card from "../Card.vue"</script><template><Card/></template>',
    'src/pages/B.vue': '<script setup>import {read} from "@/helper.js"; read();</script><template/>',
    'src/Card.vue': '<script setup>import {read} from "./helper.js"; read();</script><template/>',
    'src/helper.js': "import {usePoint as get} from '@kf/client';\nexport const read = () => get('进水');",
    'src/Other.vue': '<script setup>import { usePoint } from "@kf/client";\n// usePoint("进水")\nfunction run(usePoint) {usePoint("进水")}\nconst label="进水"; usePoint("进水2");</script><template/>',
  };
  const rows = variableUsage(files,'进水');
  assert.deepEqual(rows.find(r => r.file === 'src/helper.js').lines,[2]);
  assert.deepEqual(rows.filter(r => r.indirect).map(r => r.file).sort(),['src/Card.vue','src/pages/A.vue','src/pages/B.vue']);
  assert.equal(rows.some(r => r.file === 'src/Other.vue'),false);
});
test('模板、命名空间、动态变量及未完成源码给出独立提示', () => {
  const files = {
    'src/View.vue': '<script setup>import * as sdk from "@kf/client";\nsdk.usePoint(which);</script>\n<template>{{ sdk.usePoint(`进水`) }}</template>',
    'src/Bad.vue': '<script setup>import {</script><template/>',
    'src/Empty.vue': '<template><button>进水</button></template>',
  };
  const rows = variableUsage(files,'进水');
  assert.deepEqual(rows.find(r => r.file === 'src/View.vue').lines,[3]);
  assert.match(rows.find(r => r.file === 'src/View.vue').warning,/运行时/);
  assert.ok(rows.find(r => r.file === 'src/Bad.vue').warning);
  assert.equal(rows.some(r => r.file === 'src/Empty.vue'),false);
});
test('编辑器尚未保存的改动和已保存版本可分别分析', () => {
  const before = {'src/A.vue':'<script setup>import {usePoint} from "@kf/client"; usePoint("A")</script><template/>'};
  const after = {'src/A.vue':before['src/A.vue'].replace('("A")','("B")')};
  assert.equal(variableUsage(before,'A').length,1);
  assert.equal(variableUsage(after,'A').length,0);
});
// end
