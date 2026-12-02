// modified by jinlong.feng at 2026-11-23 KF计算工具计额与写入契约
import test from 'node:test';
import assert from 'node:assert/strict';
import { invokeQueryTool, relay, type ModelRun } from '../src/opencode.ts';
import { runtimeReference } from '../src/calc-runtime.ts';

function init(): ModelRun {
  return { question: '测试', contextKind: 'period', history: [], knownSelection: false,
    observations: {inspect_script_environment: {}}, read: async () => null,
    inspect: async (_name, args) => args, tools: 3, requests: 0, signal: new AbortController().signal };
}

test('并发和额度耗尽后重查同一运行接口只计一次，新一轮独立计费', async () => {
  const run = init();
  const read = () => invokeQueryTool(run, 'lookup_calc_runtime', {family:'sql'});
  assert.deepEqual(await Promise.all([read(),read()]), [{family:'sql'},{family:'sql'}]);
  assert.equal(run.tools,4);
  await invokeQueryTool(run,'lookup_calc_runtime',{symbol:'SQLExecute'});
  await read();
  await assert.rejects(invokeQueryTool(run,'lookup_calc_runtime',{family:'kio'}));
  assert.equal(run.tools,5);
  const second = init();
  await invokeQueryTool(second,'lookup_calc_runtime',{family:'sql'});
  assert.equal(second.tools,4);
});
test('适配器源码的写返回值可以随函数族获取', () => {
  const sql = runtimeReference('period',{family:'sql'}).cards!;
  assert.match(sql.find(c=>c.symbol==='SQLExecute')!.usage, /-2/);
  assert.match(runtimeReference('period',{family:'kio'}).cards!.find(c=>c.symbol==='KIOUpdateDatas')!.usage,/不填逐点结果/);
});
test('关闭工具的分片调用在派发前拦下，允许一次纠正，重复违规终止且不再访问供应商', async t => {
  let rejectedRounds = 2;
  const mock = t.mock.method(globalThis,'fetch', async () => {
    const parts = rejectedRounds-- > 0 ? ['kf_lookup_', 'calc_runtime'] : ['kf_check_', 'script_drafts'];
    const chunks = parts.map(name=>'data: '+JSON.stringify({choices:[{index:0,delta:{tool_calls:[{index:0,function:{name}}]}}]})+'\n\n');
    return new Response(chunks.join('')+'data: [DONE]\n\n');
  });
  const req={tools:[{function:{name:'kf_check_script_drafts'}}]};
  const settings={url:'http://localhost/test',model:'test',key:''};
  const received:string[]=[];
  const res={writeHead(){},end(s:string){received.push(s);}};
  const run=init();
  await assert.rejects(relay(run,req,res,settings),/停止重复/);
  await assert.rejects(relay(run,req,res,settings),/已停止/);
  assert.equal(mock.mock.callCount(),2);
  assert.deepEqual(received,[]);
  rejectedRounds=1;
  await relay(init(),req,res,settings);
  assert.equal(received.length,1);
  assert.equal(mock.mock.callCount(),4);
  assert.doesNotMatch(received[0],/kf_lookup_/);
});
// end

// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
test('写脚本时不同配置分项分别读取，相同参数并发复用，四次查询后仍能核对宿主和澄清业务',async()=>{
  const run:ModelRun={...init(),delivery:'script',requiredTool:undefined,tools:2,observations:{}};
  const read=(section:'globalVars'|'dataAccess')=>invokeQueryTool(run,'inspect_calc_config',{section});
  const [vars,connections,again]=await Promise.all([read('globalVars'),read('dataAccess'),read('globalVars')]);
  assert.deepEqual(vars,{section:'globalVars'});assert.deepEqual(again,vars);assert.deepEqual(connections,{section:'dataAccess'});
  assert.equal(run.tools,4);assert.equal(run.configurationResults?.size,2);
  await invokeQueryTool(run,'inspect_script_environment',{});
  await invokeQueryTool(run,'clarify_calculation_contract',{scope:'current',missing:['unit']});
  assert.equal(run.tools,6);await assert.rejects(invokeQueryTool(run,'inspect_calc_config',{section:'periods'}));
});

test('脚本轮重复请求关闭的工具后用保留的一次无工具回复说明业务缺项',async t=>{
  const question='模拟输入是累计读数还是瞬时流量？';
  const mock=t.mock.method(globalThis,'fetch', async(_url,opts)=>{
    const input=JSON.parse(String(opts?.body));
    const delta=input.tools ? (run.requests===1 ? {content:'<｜｜DSML｜｜ calls>'} :
      {tool_calls:[{index:0,function:{name:'kf_read_runtime'}}]}) :
      {content:JSON.stringify({kind:'clarify_goal',question})};
    return new Response('data: '+JSON.stringify({choices:[{index:0,delta}]})+'\n\ndata: [DONE]\n\n');
  });
  const run={...init(),delivery:'script' as const};
  const received:string[]=[];
  await relay(run,{tools:[{function:{name:'kf_check_script_drafts'}}]},
    {writeHead(){},end(s:string){received.push(s)}},{url:'http://localhost/test',model:'test',key:''});
  assert.equal(mock.mock.callCount(),3);assert.equal(run.requests,3);
  assert.match(received[0],/累计读数/);assert.doesNotMatch(received[0],/tool_calls/);
});
// end
// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
import {exclusiveScriptHost,extractMemory} from '../src/task-memory.ts';
test('单一宿主约束只在用户明确排他指定时覆盖模型建议',()=>{
  assert.equal(exclusiveScriptHost('模拟输入，只需周期性脚本、本时段及上时段结果。'),'period');
  assert.equal(exclusiveScriptHost('只要一个请求式脚本。'),'request');
  assert.equal(exclusiveScriptHost('本次只要完整的周期脚本和内存变量配置。'),'period');
  assert.equal(exclusiveScriptHost('只要周期性脚本和系统脚本。'),undefined);
  assert.equal(exclusiveScriptHost('不只要周期性脚本。'),undefined);
});
// end

// modified by jinlong.feng at 2026-11-25 计算取证分项与任务收尾
test('新脚本有已核对的本轮引用时，错误的记忆写入不能吞掉业务追问',async t=>{
  const question='按小时统计。输入先模拟。';
  const decision={delivery:{kind:'script',questionRef:'current',turns:[]},clauses:[],
    replyScope:'script',localMemoryDraft:false,businessQuestion:'输入代表累计读数还是瞬时速率？'};
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify(decision)}}]}));
  const result=await extractMemory({url:'http://localhost/fixture',key:'',model:'fixture'},
    new AbortController().signal,question,[],undefined,undefined,undefined,true,[],undefined,undefined,{entry:'calculation',history:[]});
// modified by jinlong.feng at 2026-11-25 同句多参数与独立答复
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(result.delivery?.kind,'script');
// end
  assert.equal(result.memoryDeferred,true);
  assert.deepEqual(result.changes,[]);
  assert.equal(result.businessQuestion,decision.businessQuestion);
});
// end

// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
test('正文已静态通过后仍可补齐本轮其余交付，不用工具签名提前结束', async t=>{
  const run=init();
  run.standaloneScript={host:'request',items:['实现接口','说明调用'],http:true};
  run.referenceOnly=true;
  run.contextKind='general';
  run.exampleMessages=[{role:'system',content:'补全调用样例'}];
  run.observations.check_script_drafts={status:'checked'};
  let sent='';
  t.mock.method(globalThis,'fetch',async (_url,options)=>{
    const request=JSON.parse(String(options?.body));
    assert.deepEqual(request.messages,run.exampleMessages);
    assert.equal(request.response_format.type,'json_object');
    const delta={content:'{"notes":"操作步骤"}'};
    return new Response('data: '+JSON.stringify({choices:[{index:0,delta,finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  });
  await relay(run,{}, {writeHead(){},end(s:string){sent=s;}},{url:'http://localhost/test',model:'test',key:''});
  assert.match(sent,/操作步骤/);
  assert.doesNotMatch(sent,/\[\[check_script_drafts\]\]/);
});
// end
