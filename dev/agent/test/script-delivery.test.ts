// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
import test from 'node:test';
import assert from 'node:assert/strict';
import {completeScriptDelivery, readScriptDelivery} from '../src/script-delivery.ts';
import {checkDraft} from '../src/script-authoring.ts';

test('签名、未完成回包的正文依次重修，完整交付才通过', async () => {
  const spec = readScriptDelivery({host:'request', items:['写示例','说明调用'], http:true})!;
  const response = {code:'OutParam.value = InParam.value;\nendResponse(RequestID);',host:'request'};
  const drafts = ['sendHttpRequestwithUser(username, password)', JSON.stringify({drafts:[{...response,code:'return InParam.value;'}]}),
    JSON.stringify({drafts:[response],notes:'启用并发布示例。',call:{name:'Echo',input:{value:7},expected:{value:7}}})];
  const feedback:string[]=[];
  const result=await completeScriptDelivery(spec,async previous=>{feedback.push(previous?.issues.join(' ')??'');return drafts.shift()!;},
    async packet=>{const d=packet.drafts[0];const check=checkDraft(d.host,d.code,new Map());return {body:d.code,errors:check.errors};},
    async ()=>({bodyMatches:true,covered:[true,true]}));
  assert.match(feedback[1],/正文|JSON/);
  assert.match(feedback[2],/endResponse/);
  assert.match(result.answer,/OutParam.value/);
  assert.match(result.answer,/"RequestType": "normal"/);
  assert.match(result.answer,/POST.*Echo/);
  assert.equal(result.complete,true);
});

test('只缺验证步骤时保住已核对的正文，同时明确未完成项', async () => {
  const spec=readScriptDelivery({host:'period',items:['周期执行','验证方法']})!;
  const result=await completeScriptDelivery(spec,async()=>JSON.stringify({drafts:[{host:'period',code:'example',periodSetting:{interval:1,unit:'s'}}],notes:'配置周期。'}),
    async()=>({body:'通过的正文',errors:[]}),async()=>({bodyMatches:true,covered:[true,false],issues:['未说明如何在两个周期观测结果']}));
  assert.equal(result.complete,false);
  assert.match(result.answer,/通过的正文/);
  assert.match(result.answer,/验证方法/);
});
// end
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
import {coverRequestedOutputs} from '../src/task-memory.ts';
import {readTurnDecision} from '../src/authoring-intent.ts';
import {canUseTool,type ModelRun} from '../src/opencode.ts';

test('独立脚本与配套结果跨入口共用交付清单，项目内查询不受影响', () => {
  for (const host of ['period','request'] as const) {
    const quote='完成这份示例，然后教我怎么试';
    const spec=readScriptDelivery({host,items:['示例','操作']})!;
    const routed=coverRequestedOutputs({parts:[{kind:'script',turns:[]},{kind:'concept',turns:[]}]},
      [{quote,result:'示例和操作',example:true,scriptDelivery:spec}],'alarm');
    const decision=readTurnDecision(routed,quote,[],s=>s);
    assert.deepEqual(decision.scriptDelivery,spec);
    const run={contextKind:'general',referenceOnly:true,standaloneScript:spec,observations:{lookup_reference:{}},tools:1} as unknown as ModelRun;
    assert.ok(canUseTool(run,'check_script_drafts'));
    assert.equal(canUseTool(run,'inspect_calc_config'),false);
    assert.equal(canUseTool(run,'plan_solution'),false);
  }
});
test('调用输入与已核对正文使用的字段不一致时退回重写', async () => {
  const spec=readScriptDelivery({host:'request',items:['脚本与调用'],http:true})!;
  const issues:string[]=[];let rounds=0;
  const result=await completeScriptDelivery(spec,async feedback=>{
    if(feedback) issues.push(...feedback.issues);
    return JSON.stringify({drafts:[{host:'request',code:'OutParam.x=InParam.y; endResponse(RequestID);'}],
      call:{name:'Measure',input:++rounds===1 ? {other:1}:{y:1},expected:{x:1}}});
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  },async packet=>({body:packet.drafts[0].code,errors:[]}),async()=>({bodyMatches:true,covered:[true]}));
// end
  assert.ok(result.complete);
  assert.equal(rounds,2);
  assert.match(issues.join(''),/隔离宿主/);
});
// end
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
test('从已验证的传输报文取业务入参，业务本身使用同名字段时保留原值', async () => {
  const spec=readScriptDelivery({host:'request',items:['实现与调用'],http:true})!;
  for (const domainEnvelope of [false,true]) {
    const input={RequestType:'normal',RequestID:555,InParam:{amount:3}};
    const code='OutParam.sum = '+(domainEnvelope?'InParam.InParam':'InParam')+'.amount * 2; endResponse(RequestID);';
    const packet={drafts:[{host:'request',code}],call:{name:'TripleCheck',input,expected:{sum:6}}};
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    let attempts=0;
    const reply=await completeScriptDelivery(spec,async feedback=>{
      attempts++;
      if(feedback){
        assert.match(feedback.issues.join(' '),/重复/);
        return JSON.stringify({...packet,call:{...packet.call,input:input.InParam}});
      }
      return JSON.stringify(packet);
    },async()=>({body:code,errors:[]}),async()=>({bodyMatches:true,covered:[true]}));
    assert.equal(attempts,domainEnvelope?1:2);
// end
    assert.equal(reply.complete,true);
    assert.equal(reply.answer.includes('"RequestID": 555'),domainEnvelope);
  }
});
// end
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
test('配套说明与已替换的变量名不一致，只重修说明并按实际正文复核', async () => {
  const spec=readScriptDelivery({host:'period',items:['周期脚本','验证方法']})!;
  let drafts=0;
  const result=await completeScriptDelivery(spec,async()=>{drafts++;return JSON.stringify({drafts:[{host:'period',code:'example',periodSetting:{interval:1,unit:'s'}}],notes:'监视 @variable:new1'});},
    async()=>({body:'global["Ticks"] += 1;',errors:[]}),async (answer,canRepair)=>{
      if(canRepair) return {bodyMatches:true,covered:[true,false],issues:['用了内部引用'],replacementNotes:'监视 Ticks，连续两次触发应分别递增 1。'};
      assert.doesNotMatch(answer,/@variable/);return {bodyMatches:true,covered:[true,true]};
    });
  assert.equal(result.complete,true);
  assert.equal(drafts,1);
  assert.match(result.answer,/监视 Ticks/);
});
// end
// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
test('示例回包取自执行结果，回显请求编号须与所示传输报文的数值和类型一致', async()=>{
  const spec=readScriptDelivery({host:'request',items:['实现','调用'],http:true})!;
  const code='OutParam.id=RequestID; endResponse(RequestID);';
  const packet={drafts:[{host:'request',code}],call:{name:'Receipt',input:{},expected:{id:'1001'},dynamic:true}};
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  let attempts=0;
  const r=await completeScriptDelivery(spec,async feedback=>{
    if (++attempts===2) {assert.match(feedback?.issues.join(' ')??'',/实际回包/);return JSON.stringify({...packet,call:{...packet.call,expected:{id:1001}}});}
    return JSON.stringify(packet);
  },async()=>({body:code,errors:[]}),async()=>({bodyMatches:true,covered:[true,true]}));
  assert.equal(attempts,2);
// end
  assert.match(r.answer,/"id": 1001/);
  assert.doesNotMatch(r.answer,/"id": "1001"/);
});
test('校验后的正文和调用已逐项满足原话时直接交付', async()=>{
  const spec=readScriptDelivery({host:'request',items:['回显','外部调用'],http:true})!;
  const code='OutParam.id=RequestID; endResponse(RequestID);';
  const packet={drafts:[{host:'request',code}],call:{name:'Receipt',input:{},expected:{id:1001}}};
  const r=await completeScriptDelivery(spec,async()=>JSON.stringify(packet),async()=>({body:code,errors:[]}),
    async answer=>({bodyMatches:answer.includes(code),covered:[true,answer.includes('/Receipt')]}),
    async()=>{throw new Error('已满足要求的成品不需要额外说明');});
  assert.equal(r.complete,true);
});
// end
