// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readdirSync,rmSync,utimesSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import test from 'node:test';
import {repairDocument,ModelDocumentError} from '../src/chat.mjs';
import {runMeteredEdit} from '../src/task-meter.mjs';

const id='a'.repeat(32);
const scope=['test','alice','project'];
const request={taskMeter:{id},message:'改标题',revision:'r1'};
const receipt={id:'part1',messageID:'one',tokens:{input:62,output:10,reasoning:25,cache:{read:39,write:2}}};
const patch=generate=>generate({file:'src/Page.vue',stage:'patch'});
const sample=async ({onUsage})=>{
  await onUsage(receipt);
  await onUsage(receipt);
  return {message:'完成'};
};
function setup(t,env={},model=sample) {
  const directory=mkdtempSync(join(tmpdir(),'kf-usage-'));
  t.after(()=>rmSync(directory,{force:true,recursive:true}));
  const call=(overrides={},runner=patch)=>runMeteredEdit({scope,directory,model,modelName:'fixture',env,
    input:request,...overrides},runner);
  return {directory,call};
}
const resume=continueFrom=>({input:{...request,taskMeter:{id,continueFrom}}});

test('分开统计五项，按模型估算费用；重复回执和结果重放不加账',async t=>{
  const env={KF_AI_TASK_CURRENCY:'CNY',KF_AI_TASK_PRICES:JSON.stringify({fixture:{input:2,output:4,cacheRead:0.5}})};
  const {call}=setup(t,env);
  const {usage}=await call();
  assert.equal(usage.total,138);
  assert.equal(usage.cost,(62*2+35*4+39*0.5+2*2)/1e6);
  assert.equal(usage.estimated,true);
  assert.equal(usage.currency,'CNY');
  assert.deepEqual((await call({model:assert.fail})).usage,usage);
  const other=await call({scope:['test','bob','project'],modelName:'unknown'});
  assert.equal(other.usage.cost,null);
  assert.equal(other.usage.unpriced,1);
});

test('金额到限等待用户追加，旧确认不能跨越下一次暂停',async t=>{
  let calls=0;
  const {call}=setup(t,{KF_AI_TASK_COST_BUDGET:'0.01'},async ({onUsage})=>{
    await onUsage({...receipt,id:String(++calls),cost:0.01});
    return {message:'完成'};
  });
  const steps=async generate=>{
    for (const file of ['one','two','three']) await generate({stage:'patch',file});
    return {};
  };
  let first,second;
  await assert.rejects(call({},steps),error=>{
    first=error.usage.pauseId;
    return error.taskPause==='budget' && error.usage.cost===0.01;
  });
  assert.equal(calls,1);
  await assert.rejects(call(resume(first),steps),error=>{
    second=error.usage.pauseId;
    return first!==second && error.usage.cost===0.02;
  });
  await assert.rejects(call(resume(first),steps),{taskPause:'budget'});
  assert.equal(calls,2);
  assert.equal((await call(resume(second),steps)).usage.cost,0.03);
  assert.equal(calls,3);
});

test('限流等待落盘，提前接回不调用模型，未知单价不冒充免费',async t=>{
  let calls=0;
  const {call}=setup(t,{},async ()=>{
    calls++;
    throw Object.assign(Error('429'),{status:429,retryAfterSeconds:19});
  });
  const start=Date.now();
  for (let i=0;i<2;i++) await assert.rejects(call(),e=>
    e.taskPause==='rate-limit' && e.usage.retryAt>=start+19000 && e.usage.cost===null && !e.usage.missing);
  assert.equal(calls,1);
  const other=await call({scope:['test','bob','project'],model:async ({onUsage})=>{
    await onUsage({id:'empty',tokens:{input:0,output:0},cost:0});
    return {message:'无用量'};
  }});
  assert.equal(other.usage.missing,1);
  assert.equal(other.usage.cost,null);
});

test('同一账号跨工程互斥，服务并发有界，异常释放名额',async t=>{
  const {call}=setup(t,{KF_AI_TASK_CONCURRENCY:'2'});
  const hold=Promise.withResolvers();
  const first=call({},()=>hold.promise);
  const second=call({scope:['test','bob','project']},()=>hold.promise);
  try {
    await assert.rejects(call({scope:['test','carol','project']}),{taskPause:'busy'});
  } finally {
    hold.resolve({});
    await Promise.all([first,second]);
  }
  await assert.rejects(call({},async ()=>{
    await assert.rejects(call({scope:['test','alice','other']}),{taskPause:'busy'});
    throw Error('failed');
  }),/failed/);
  assert.equal((await call()).usage.calls,1);
});

for (const received of [false,true]) test('服务在返回结果前退出，接回不自动重发，保留'+(received?'已计费回执':'待核记录'),async t=>{
  const {directory,call}=setup(t);
  const module=new URL('../src/task-meter.mjs',import.meta.url).href;
  const script=`
    import {runMeteredEdit} from ${JSON.stringify(module)};
    const options=${JSON.stringify({scope,directory,input:request,env:{}})};
    options.model=async ({onUsage})=>{
      if (${received}) await onUsage(${JSON.stringify({...receipt,cost:0.07})});
      process.exit(0);
    };
    await runMeteredEdit(options,generate=>generate({file:'src/Page.vue',stage:'patch'}));
    throw Error('worker did not stop');
  `;
  execFileSync(process.execPath,['--input-type=module','-e',script],{timeout:8000});
  let pauseId;
  for (let i=0;i<2;i++) await assert.rejects(call({model:assert.fail}),error=>{
    pauseId ||= error.usage.pauseId;
    return error.taskPause==='interrupted' && pauseId===error.usage.pauseId &&
      error.usage.calls===1 && error.usage.missing===(received?0:1) && error.usage.cost===(received?0.07:null);
  });
  const result=await call(resume(pauseId));
  assert.equal(result.usage.total,138);
  assert.equal(result.usage.calls,2);
  assert.equal(result.usage.pause,undefined);
});

test('回执过期或账本损坏时拒绝自动重发',async t=>{
  const {directory,call}=setup(t);
  await call();
  const list=readdirSync(directory,{recursive:true});
  const file=list.find(name=>name.endsWith('.reply'));
  utimesSync(join(directory,file),1,1);
  await assert.rejects(call({model:assert.fail}),{status:410});
  writeFileSync(join(directory,list.find(name=>name.endsWith(id+'.json'))),'{');
  await assert.rejects(call({model:assert.fail}),{status:503});
  await assert.rejects(call({input:{taskMeter:{id:'../'}}}),{status:400});
});

test('已计费的无效回复在追加预算后直接进入修复，第一版不重发',async t=>{
  let count=0,pauseId;
  const {call}=setup(t,{KF_AI_TASK_TOKEN_BUDGET:'100'},async ({onUsage,message})=>{
    count++;
    await onUsage({...receipt,id:'part-'+count});
    if (count===1) throw new ModelDocumentError('回复被截断');
    assert.match(message,/回复被截断/);
    return {message:'修复完成'};
  });
  const repair=generate=>repairDocument(generate,{message:'改标题',file:'src/App.vue',stage:'patch'});
  await assert.rejects(call({},repair),error=>{
    pauseId=error.usage.pauseId;
    return error.taskPause==='budget' && error.usage.total===138;
  });
  const result=await call(resume(pauseId),repair);
  assert.equal(count,2);
  assert.equal(result.message,'修复完成');
  assert.equal(result.usage.total,276);
});

test('旧请求分配服务端编号，全零用量回执需先核对再继续',async t=>{
  const {call}=setup(t,{},async ({onUsage})=>{
    await onUsage({tokens:{input:0,output:0},cost:0});
    return {message:'无用量'};
  });
  await assert.rejects(call({input:{}},async generate=>{
    await generate({stage:'plan'});
    return patch(generate);
  }),e=>e.taskPause==='budget' && e.usage.missing===1 && e.usage.calls===1 && /^[0-9a-f]{32}$/.test(e.usage.id));
});
// end
