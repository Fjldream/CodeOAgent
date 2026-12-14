// modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeStudioQuestion,runQuestionTurn} from '../src/studio-question.mjs';
import {withStudioDialogue} from '../src/studio-dialogue.mjs';

test('第三个文件等待选择，保留候选文件。刷新和并发答复只恢复一次。',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'kf-studio-question-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const input={revision:'1',file:'Page.vue',selection:'',message:'新增页面',conversation:{topic:'initial',text:'新增页面',questionPanel:true}};
  const files={'Page.vue':'draft'};
  const project={tenant:'tenant'};
  const checkpoints={dialogueDirectory:()=>directory};
  const continuation={goal:'新增页面',plan:{tasks:['A','B','C']},completed:{A:'first',B:'second'}};
  const title='第三页要使用哪一路点位？';
  const ask=()=>({...makeStudioQuestion({kind:'choice',question:title,choices:['东区','西区']}),continuation});
  const waiting=await withStudioDialogue(ask,input,project,files,checkpoints);
  assert.equal(waiting.continuation,undefined);
  const unexpected=()=>assert.fail('等待期间不应调用模型');
  assert.deepEqual((await withStudioDialogue(unexpected,input,project,files,checkpoints)).clarification,waiting.clarification);
  const answer={...input,conversation:{...input.conversation,text:'东区',response:{id:waiting.clarification.id,action:'answer'}}};
  await assert.rejects(withStudioDialogue(unexpected,answer,project,{'Page.vue':'changed'},checkpoints),/已变化/);
  let resumed=0;
  const reply=()=>withStudioDialogue(unexpected,answer,project,files,checkpoints,null,null,async (goal,signal,announcement,saved)=>{
    resumed++;
    assert.deepEqual(saved,continuation);
    return {message:'已完成第三页。'};
  });
  const results=await Promise.allSettled([reply(),reply()]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(resumed,1);
  await assert.rejects(reply(),/已处理/);
});

test('操作许可绑定到当前问题和限定的工具；拒绝、停止和旧答复均无写入',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'kf-studio-permission-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const input={revision:'abc',file:'X.vue',conversation:{}};
  assert.throws(()=>makeStudioQuestion({kind:'permission',question:'执行操作',operation:'other'}));
  const request=()=>makeStudioQuestion({kind:'permission',question:'修改 X.vue 的标题',operation:'edit_draft'});
  const run=(response,work)=>runQuestionTurn(directory,{...input,conversation:{response}},{},work);
  const {clarification}=await run(undefined,request);
  const respond=action=>run({id:clarification.id,action},()=>assert.fail('拒绝或无效答复不能触发写入'));
  await assert.rejects(respond('start'),/不匹配/);
  assert.match((await respond('deny')).message,/已拒绝/);
  await assert.rejects(respond('allow'),/已处理/);
});
// end
