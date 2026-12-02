// modified by jinlong.feng at 2026-11-27 调用续问按本轮交付
import test from 'node:test';
import assert from 'node:assert/strict';
import {callMaterials,priorCallAnswer} from '../src/call-answer.ts';
const body='OutParam.year=global["$Year"];endResponse(RequestID);';
test('同一回读材料按本轮指定客户端交付，CMD 的 JSON 参数还原后逐字段相等',async()=>{
  for (const form of ['cmd','powershell']) {
    const out=await priorCallAnswer('换一种写法',[],body,undefined,async(_,d:any)=>d.markers?{answer:d.markers[0]}:{previous:true,forms:[form]});
    assert.match(out!,form==='cmd'?/curl\.exe .*"%KF_URL%"/:/Invoke-RestMethod .*\$env:KF_URL/);
    if (form==='cmd') {
      const escaped=out!.match(/--data-binary "(.*)"\n/);
      assert.deepEqual(JSON.parse(escaped![1].replaceAll('\\"','"')),{RequestType:'normal',RequestID:1001,InParam:{}});
    }
  }
});
test('特殊字段走 JSON 文件，保留原名与嵌套外壳',()=>{
  const material=callMaterials('OutParam.x=InParam["%PATH%"];endResponse(RequestID);');
  assert.match(material.blocks.cmd,/--data-binary "@kf-request.json"/);
  assert.ok(Object.hasOwn(material.envelope.InParam,'%PATH%'));
});
test('一般解释不强加报文，不相关任务继续走原流程',async()=>{
  assert.equal(await priorCallAnswer('解释一下',[],body,undefined,async(_,d:any)=>d.markers?{answer:'每次调用换一个请求编号。'}:{previous:true,forms:['other']}),'每次调用换一个请求编号。');
  assert.equal(await priorCallAnswer('查实例',[],body,undefined,async()=>({previous:false})),undefined);
});
test('零入参的调用说明出现多余业务字段时退回修订',async()=>{
  let attempts=0;
  const answer=await priorCallAnswer('给个 CMD 调用',[],body,undefined,async(_,d:any)=>{
    if (!d.markers) return {previous:true,forms:['cmd']};
    attempts++;
    return {answer:d.markers[0]+(attempts===1?' 传入 SAMPLE_VALUE':'')};
  });
  assert.equal(attempts,2);
  assert.match(answer!,/curl\.exe/);
  assert.doesNotMatch(answer!,/SAMPLE_VALUE/);
});
// end
