// modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
import test from 'node:test';
import assert from 'node:assert/strict';
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
import {checkpointCandidate,restoreCandidate,verifyWithRepairs} from '../../../devFront/src/ai-client/candidate-repair.js';
// end
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
import {draftCodeChanges,restoreDraftCode} from '../../../devFront/src/ai-client/candidate-repair.js';

test('刷新后接回只恢复开工时未保存的源码，排除二进制并保护新的手工编辑', () => {
  const saved = {'src/App.vue':'首页','src/keep.js':'keep','src/old.js':'旧模块','src/assets/site.png':'图'};
  const local = {...saved,'src/App.vue':'编辑中的首页','src/new.js':'新模块','src/assets/site.png':'新图'};
  delete local['src/old.js'];
  const changes = draftCodeChanges(saved,local);
  assert.deepEqual(changes,{'src/App.vue':'编辑中的首页','src/old.js':null,'src/new.js':'新模块'});
  const restored = restoreDraftCode(saved,saved,changes);
  assert.deepEqual(restored,{...local,'src/assets/site.png':'图'});
  assert.throws(() => restoreDraftCode(saved,{...saved,'src/App.vue':'后来手改'},changes),/已有新的编辑/);
});
// end

test('模拟模型收到当前候选源码和行号，修正同一文件后继续验证且保留上一份改动', async () => {
  const file = 'src/components/Counter.vue', other = 'src/components/Footer.vue';
  const broken = '<script setup>const n = ;</script><template>{{n}}</template>';
  const files = {[file]:broken,[other]:'<template>保留页脚改动</template>'};
  const project = {template:2,name:'计数',files:{[file]:'<template>旧版</template>',[other]:'<template>旧页脚</template>'},bindings:{variables:[]}};
  const repairs = [];
  await verifyWithRepairs({
    signal:new AbortController().signal, checkCurrent() {}, canRepair:path => path === file,
    inspect:async () => files[file].includes('= ;') ? [{file,line:1,message:'Unexpected token'}] :
      files[file].includes('missing()') ? [{file,line:1,message:'missing is not defined'}] : [],
    repair:async (target,feedback,round) => {
      assert.match(feedback,/Counter.vue 第 1 行/);
      const input = {file:target,source:files[target],message:feedback,paths:Object.keys(files),history:[],
        workspace:{repairFile:target,outline:Object.keys(files).map(file => ({file,labels:[],uses:[],points:[]})),overrides:{[other]:files[other]}}};
      const result = await generateWorkspaceEdit(async request => {
        assert.equal(request.stage,'patch');
        assert.equal(request.file,file);
        assert.equal(request.source,files[file]);
        repairs.push(round);
        return {changes:[round === 1 ? {before:'= ;',after:'= missing();'} : {before:'missing()',after:'42'}]};
      },input,project);
      files[file] = result.source;
    },
  });
  assert.deepEqual(repairs,[1,2]);
  assert.match(files[file],/n = 42/);
  assert.equal(files[other],'<template>保留页脚改动</template>');
});

// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
test('超过上限、用户停止、草稿变化和范围外诊断均结束自动修正', async () => {
  const issue = {file:'src/App.vue',message:'仍未通过'};
  let calls = 0;
  const base = {inspect:async () => [issue], repair:async () => { calls++; },
    canRepair:() => true, checkCurrent() {}, signal:new AbortController().signal};
  await assert.rejects(verifyWithRepairs(base), /同一问题已尝试修复 3 次/);
  assert.equal(calls,3);
  await assert.rejects(verifyWithRepairs({...base,canRepair:() => false}), /仍未通过/);
  const stop = new AbortController();
  await assert.rejects(verifyWithRepairs({...base,signal:stop.signal, inspect:async () => { stop.abort(); return [issue]; }}),{name:'AbortError'});
  await assert.rejects(verifyWithRepairs({...base,checkCurrent:() => {throw Error('草稿已变化')}}),/草稿已变化/);
  await assert.rejects(verifyWithRepairs({...base,repair:async () => {throw Error('API额度不足')}}),/API额度不足/);
  assert.equal(calls,3);
});
// end

test('新诊断单独计数，已解决的诊断重新出现时沿用计数，行号移动不重置', async () => {
  const sequence = ['A','B','C','D','A','A','A'];
  const handled = [];
  await assert.rejects(verifyWithRepairs({
    inspect:async round => [{file:'src/A.vue',line:round,message:sequence[round-1]+' ('+round+':12)'}],
    repair:async (file,feedback) => handled.push(feedback),
    canRepair:() => true, checkCurrent() {}, signal:new AbortController().signal
  }), /同一问题已尝试修复 3 次/);
  assert.equal(handled.length,6);
});

test('重复诊断去重，有其他可修改文件时仍然修复', async () => {
  const a = {file:'src/A.vue',message:'未声明 x'};
  const b = {...a,file:'src/B.vue'};
  const touched = [];
  await assert.rejects(verifyWithRepairs({
    inspect:async round => round === 4 ? [a,b] : [a,a],
    repair:async file => touched.push(file),
    canRepair:() => true, checkCurrent() {}, signal:new AbortController().signal
  }), /未声明 x/);
  assert.deepEqual(touched,[a.file,a.file,a.file,b.file]);
});

// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
test('同一入口反复错跳累计次数，另一个入口独立修正', async () => {
  const destinations = ['设备','告警','用户','用户','首页'];
  const repaired = [];
  await assert.rejects(verifyWithRepairs({
    inspect:async round => {
      const id = round === 3 ? 'device' : 'analysis';
      return [{file:'src/layouts/AppLayout.vue',signature:'navigation/'+id+'/destination',
        message:'点击 '+id+' 后打开了'+destinations[round-1]+'。'}];
    },
    repair:async (file,feedback) => repaired.push(feedback),
    canRepair:() => true, checkCurrent() {}, signal:new AbortController().signal
  }), /同一问题已尝试修复 3 次/);
  assert.equal(repaired.length,4);
  assert.match(repaired[2],/device/);
});
// end

test('恢复保留的修正、新文件及未保存的原始编辑，拒绝覆盖另外修改的文件', () => {
  const saved = {'a.vue':'original','b.vue':'old','keep.js':'untouched'};
  const original = {...saved,'b.vue':'unsaved'};
  const edits = {'a.vue':'fixed','b.vue':'still failing','new.vue':'generated'};
  const record = JSON.parse(JSON.stringify(checkpointCandidate({file:'a.vue',workspaceResult:true},
    edits,original,saved,'{}',[{file:'b.vue',message:'missing'}])));
  const reply = restoreCandidate(record,original,saved,'{}');
  assert.deepEqual({...reply.updated,...reply.files,[reply.file]:reply.source},edits);
  assert.equal(JSON.stringify(record).includes('untouched'),false);
  assert.throws(()=>restoreCandidate(record,{...original,'b.vue':'changed'},saved,'{}'),/已变化/);
  assert.throws(()=>restoreCandidate(record,{...original,'new.vue':'user code'},saved,'{}'),/已变化/);
  assert.throws(()=>restoreCandidate(record,original,saved,'different bindings'),/已变化/);
});

test('同文件四个位置先后报同种语法错误，各从当前代码修正', async () => {
  const lines = ['const a = ;','const b = ;','const c = ;','const d = ;'];
  const file = 'src/A.vue', calls = [];
  await verifyWithRepairs({
    inspect:async () => {
      const index = lines.findIndex(line => line.endsWith('= ;'));
      return index < 0 ? [] : [{file,line:index+1,message:'Unexpected token'}];
    },
    repair:async () => {
      const index = lines.findIndex(line => line.endsWith('= ;'));
      calls.push(index);
      lines[index] = lines[index].replace('= ;','= 0;');
    },
    sourceFor:() => lines.join('\n'), canRepair:() => true, checkCurrent() {}, signal:new AbortController().signal
  });
  assert.deepEqual(calls,[0,1,2,3]);
});

test('插入空行后同一处的语法错误继续计数', async () => {
  const lines = ['<script setup>', 'const a = ;', '</script>'];
  await assert.rejects(verifyWithRepairs({
    inspect:async () => [{file:'src/A.vue',line:lines.length-1,message:'Unexpected token'}],
    repair:async () => { lines.unshift(''); },
    sourceFor:() => lines.join('\n'), canRepair:() => true, checkCurrent() {}, signal:new AbortController().signal
  }),/已尝试修复 3 次/);
  assert.equal(lines.length,6);
});
// end
