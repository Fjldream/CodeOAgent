// modified by jinlong.feng at 2026-12-14 智能客户端改稿进度连续显示
import test from 'node:test';
import assert from 'node:assert/strict';
import {runStudioReply} from '../../../devFront/src/ai-client/studio-chat-progress.js';
import {generationSteps} from '../../../devFront/src/ai-client/studio-turn-changes.js';

test('文件开始后，首段代码前的处理、正文、校验和复核不会清空进度', async () => {
  const turns = [];
  await runStudioReply(turns,'调整首页',async (turn,step) => {
    step('核对工程草稿');
    step('等待模型回复');
    turn.editAnnouncement = '确认后调整首页';
    turn.preview = {currentFile:'src/App.vue',blocks:[]};
    assert.deepEqual(generationSteps(turn),[]);
    step('调整首页','src/App.vue','running','write');
    const expected = [
      {label:'已核对工程草稿',state:'done'},
      {label:'正在生成文件',position:'',state:'running'},
      {label:'构建预览',state:'waiting'},
    ];
    assert.deepEqual(generationSteps(turn),expected);
    for (const label of ['修改文件','接收模型回复','校验文件草稿','复核工程草稿']) {
      step(label);
      assert.deepEqual(generationSteps(turn),expected,label);
    }
    step('构建预览文档','','running','preview');
    assert.equal(generationSteps(turn)[1].label,'已生成文件');
    step('布局检查说明');
    assert.equal(generationSteps(turn)[2].label,'构建预览文档');
    step('验证候选画面可以运行','','running','preview');
    assert.equal(generationSteps(turn)[2].state,'running');
  });
  assert.deepEqual(generationSteps(turns.at(-1)),[]);
});

test('接回文件进度、切换文件、补充要求和重新修正沿用本轮进度', async () => {
  await runStudioReply([],'继续改稿',async (turn,step) => {
    turn.fileProgress = {count:1,total:3};
    step('读取当前工程');
    assert.equal(generationSteps(turn)[0].position,'2 / 3');
    step('创建组件','src/Card.vue','running','write');
    turn.fileProgress = {count:2,total:3};
    step('保留已生成文件，核对补充要求');
    assert.equal(generationSteps(turn)[0].position,'3 / 3');
    turn.fileProgress = {count:3,total:3};
    assert.equal(generationSteps(turn)[0].state,'done');
    step('校验候选画面','','running','preview');
    step('自动修正 · 第 1 轮','','running','preview');
    step('等待模型修正文件');
    step('修改组件','src/Card.vue','running','write');
    step('校验文件草稿');
    assert.equal(generationSteps(turn)[0].state,'running');
    assert.equal(generationSteps(turn)[1].state,'waiting');
    step('验证候选画面可以运行','','running','preview');
    assert.deepEqual(generationSteps(turn).map(item=>item.state),['done','running']);
  });
});

test('兼容只有代码的流，普通问答、只读核对和已结束的轮次不显示生成进度', () => {
  const turn = {status:'active',steps:[{label:'读取源码',category:'read',state:'done'}]};
  assert.deepEqual(generationSteps(turn),[]);
  turn.preview = {blocks:[{code:'<template />'}]};
  assert.equal(generationSteps(turn)[0].state,'running');
  for (const status of ['waiting','completed','failed','interrupted'])
    assert.deepEqual(generationSteps({...turn,status}),[]);
});
// end
