// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import test from 'node:test';
import assert from 'node:assert/strict';
import {requestWorkbenchEdit} from '../../../devFront/src/ai-client/assistant-edit.js';
import {useStudioConversation} from '../../../devFront/src/ai-client/studio-conversation.js';
import {runStudioReply,canResumeTurn} from '../../../devFront/src/ai-client/studio-chat-progress.js';
import {taskCostLabel,taskMeterFor,taskPauseError,taskPauseReason,recordTaskUsage} from '../../../devFront/src/ai-client/studio-task-meter.js';

const id='a'.repeat(32),pauseId='b'.repeat(32),workspaceId='c'.repeat(32);
const usage={id,input:150,output:20,reasoning:10,cacheRead:80,cacheWrite:10,total:270,cost:0.0012,
  calls:2,missing:0,unpriced:0,currency:'CNY',stage:'patch',file:'src/App.vue',tokenBudget:250,tokenStep:250};
const paused={...usage,pause:'budget',pauseId};
const sample={token:'mock',projectId:'mock',file:'src/App.vue',revision:'r1',source:'<template>仪表</template>',
  message:'核对页签',taskMeter:{id},workspace:{taskId:workspaceId}};

test('同一任务跨追问、接回及前端修复稳定，用户主动续费只能发送一次确认',()=>{
  const round = '1234567890123-'+id;
  const nextRound = '1234567890125-'+workspaceId;
  assert.deepEqual(taskMeterFor(round).next(),{id});
  assert.deepEqual(taskMeterFor(nextRound,undefined,{meterId:id},paused).next(),{id});
  for (const pause of ['budget','interrupted']) {
    const meter = taskMeterFor(nextRound,{meterId:id,taskId:workspaceId},undefined,{...paused,pause});
    assert.deepEqual(meter.next(),{id,continueFrom:pauseId});
    assert.deepEqual(meter.next(),{id});
  }
  for (const changed of [{...paused,id:workspaceId},{...paused,pause:'rate-limit'},{...paused,pauseId:'bad'}])
    assert.deepEqual(taskMeterFor(nextRound,{meterId:id},undefined,changed).next(),{id});
});

test('用量按快照替换，未定价和估算有说明，忽略其他任务回执',()=>{
  const turn={};
  recordTaskUsage(turn,id,usage);
  recordTaskUsage(turn,id,usage);
  recordTaskUsage(turn,id,{...usage,id:workspaceId,total:9000});
  assert.deepEqual(turn.usage,usage);
  assert.equal(taskCostLabel(usage),'¥0.0012');
  assert.equal(taskCostLabel({...usage,cost:0,currency:'USD'}),'$0.00');
  assert.equal(taskCostLabel({...usage,cost:null}),'费用待核');
  assert.equal(taskCostLabel({...usage,estimated:true,unpriced:1}),'部分 估算 ¥0.0012');
  assert.match(taskPauseReason({...usage,tokenBudget:500,missing:1,pause:'budget'}),/无法核对剩余预算/);
  assert.match(taskPauseReason(paused),/已达到/);
  assert.match(taskPauseReason({...usage,pause:'interrupted'}),/供应商可能已计费/);
});

test('工程与共享助手的流回执都区分工作区任务、用量和超限暂停',async t=>{
  const events=[{type:'task-link',taskId:workspaceId},
    {type:'activity',state:'task-usage',usage:{...usage,id:workspaceId}},
    {type:'activity',state:'task-usage',usage},
    {type:'error',status:409,taskPause:'budget',message:'超过本档预算',usage:paused}];
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    assert.deepEqual(JSON.parse(options.body).taskMeter,{id});
    return new Response(events.map(event=>JSON.stringify(event)).join('\n'),{headers:{'Content-Type':'application/x-ndjson'}});
  });
  for (const viaAssistant of [false,true]) {
    const history=[];
    await assert.rejects(requestWorkbenchEdit({...sample,viaAssistant,onDelta:event=>history.push(event)}),
      error=>error.taskPause==='budget' && error.usage.pauseId===pauseId);
    assert.deepEqual(history,[{activity:'task-link',supported:true},{activity:'task-usage',usage}]);
  }
});

test('非流式限流、并发和重启暂停同样保留可恢复信息',async t=>{
  for (const [status,pause] of [[429,'rate-limit'],[409,'busy'],[503,'interrupted']]) {
    const reply = {taskPause:pause,message:'暂停',usage:{...usage,pause}};
    t.mock.method(globalThis,'fetch',async()=>Response.json(reply,{status}));
    await assert.rejects(requestWorkbenchEdit(sample),error=>error.taskPause===pause && error.usage.id===id);
    t.mock.restoreAll();
  }
  assert.equal(taskPauseError(Error('限流'),null,429).taskPause,'rate-limit');
  assert.equal(taskPauseError(Error('草稿版本变化'),null,409).taskPause,undefined);
});

test('暂停及刷新保留候选稿和用量，停止后关闭接回入口，不生成新调用',async()=>{
  const records=new Map();
  const store={page:async()=>({records:[...records.values()],before:null}),put:async record=>records.set(record.id,record)};
  const conversation=useStudioConversation(store);
  await conversation.load();
  const round=conversation.begin('保留首页');
  await assert.rejects(runStudioReply(conversation.turns.value,'保留首页',async(reply,step)=>{
    step('修改页面','src/App.vue');
    reply.taskId=workspaceId;
    reply.resume={taskId:workspaceId,meterId:id,candidateReview:{files:{'src/App.vue':'已完成'}}};
    reply.usage=paused;
    throw taskPauseError(Error('超过预算'),{usage:paused});
  },round),/超过预算/);
  const reopened=useStudioConversation(store);
  await reopened.load();
  const restored=reopened.turns.value.at(-1);
  assert.equal(restored.status,'interrupted');
  assert.equal(restored.usage.total,270);
  assert.equal(restored.resume.candidateReview.files['src/App.vue'],'已完成');
  assert.equal(restored.steps.at(-1).state,'paused');
  assert.ok(canResumeTurn(restored,reopened.turns.value));
  reopened.turns.value.push({role:'assistant',stoppedMeter:id});
  assert.equal(canResumeTurn(restored,reopened.turns.value),false);
});
// end
