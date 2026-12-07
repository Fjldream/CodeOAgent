// modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('聊天入口排版失败后重启仍能改条件，历史隐藏内部清单且撤权后不可查看',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'kf-engineering-read-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const context={kind:'client',projectId:'Workshop',object:'',dirty:false};
  const first='先给我北组的变量表', second='换成南组，只留变量名';
  // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
  const third='两组各取最大值，各两份，列出小计和合计';
  // end
  let variableReads=0, allowed=true;
  const inputs:any[]=[];
  // modified by jinlong.feng at 2026-12-07 开发助手长对话中断修复
  let delayedModelReply = false;
  // end
  const endpoint=createServer(async(req,res)=>{
    const path=new URL(req.url!,'http://localhost').pathname;
    res.setHeader('content-type','application/json');
    if (path.endsWith('/chat/completions')) {
      const chunks:Buffer[]=[];
      for await (const chunk of req) chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString()), input=JSON.parse(body.messages.at(-1).content);
      inputs.push(input);
      // modified by jinlong.feng at 2026-12-07 开发助手长对话中断修复
      if (process.env.KF_TEST_LONG_TURN === '1' && input.question === second && !delayedModelReply) {
        delayedModelReply = true;
        await new Promise(resolve => setTimeout(resolve, 122_000));
      }
      // end
      // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
      const response=input.outline ? {items:input.items.map(()=>input.question===third && input.outline.quantity===1 ? '每项应为两份' : 'ok'),additional:[]} :
        input.question===third ? (input.metadata ? {scope:'inventory',groupBy:'group',field:'defaultValue',pick:'max',
          quantity:input.correction?2:1,show:['rows','subtotal','total']} : {mode:'read',dataset:'variables',from:'previous',action:'list',
          aggregate:true,checks:[{quote:'最大值',kind:'max'},{quote:'小计',kind:'subtotal'},{quote:'合计',kind:'total'}]}) : input.metadata ?
      // end
        (input.question===first ? {mode:'work',views:[{ids:[1]}],template:'{{1.badColumn}}'} :
          {mode:'work',scope:'inventory',template:'{{r2.name}}'}) :
        {mode:'read',dataset:'variables',action:'list',from:input.question===first?'saved':'previous'};
      res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(response)}}]}));return;
    }
    let data:unknown=[];
    if (path==='/api/user/userInfo') data={tenantId:1,userId:1};
    if (path==='/api/project/permissions') data={items:[{projectId:'Workshop',projectType:1,hasProjectPermission:allowed}]};
    if (path==='/api/client/getVariableList') {
      variableReads++;
      // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
      data={message:[{北组:{Variables:[{name:'PrivateNorth',defaultValue:3}]}},{南组:{Variables:[{name:'PrivateSouth',defaultValue:7}]}}]};
      // end
    }
    res.end(JSON.stringify({errorCode:0,data}));
  });
  endpoint.listen(0,'127.0.0.1'); await once(endpoint,'listening');
  t.after(()=>{endpoint.closeAllConnections();endpoint.close();});
  const origin='http://127.0.0.1:'+(endpoint.address() as {port:number}).port;
  async function start() {
    const service=spawn(process.execPath,[fileURLToPath(new URL('../src/server.ts',import.meta.url))],{
      env:{...process.env,KF_AGENT_PORT:'0',KF_AGENT_ENABLE_MODEL:'true',KF_AGENT_DATA_DIR:dir,
        KF_CENTER_ORIGIN:origin,KF_MODEL_BASE_URL:origin+'/v1',KF_MODEL_ID:'fixture',KF_MODEL_API_KEY:''},
      stdio:['ignore','pipe','ignore']});
    const stop=async()=>{if (service.exitCode===null && !service.signalCode) {
      const closed=once(service,'exit'); service.kill(); await closed;
    }};
    t.after(stop);
    const [line]=await once(service.stdout,'data');
    const base=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)![0]+'/api/assistant/';
    const api=async(path:string,data?:object)=>{
      const response=await fetch(base+path,{method:data?'POST':'GET',
        headers:{authorization:'Bearer synthetic','content-type':'application/json'},body:data && JSON.stringify(data)});
      assert.equal(response.ok,true,path+' '+response.status);
      return response;
    };
    return {api,stop};
  }
  let service=await start();
  const {chatId}=await (await service.api('plans',{title:'工程核对'})).json();
  async function turn(question:string) {
    const requestId=randomUUID();
    await service.api('chats/'+chatId+'/turns',{requestId,question,context,intent:'ask'});
    await (await service.api('runs/'+requestId+'/events')).text();
    return (await (await service.api('chats/'+chatId)).json()).turns.at(-1);
  }
  const failed=await turn(first);
  assert.match(failed.answer,/已保留符合条件的 1 项/);
  assert.doesNotMatch(JSON.stringify(failed),/Private|badColumn|engineering_read/);
  assert.equal(variableReads,1);
  await service.stop();
  service=await start();
  const recovered=await turn(second);
  // modified by jinlong.feng at 2026-12-07 开发助手长对话中断修复
  if (process.env.KF_TEST_LONG_TURN === '1') {
    assert.ok(delayedModelReply);
    const elapsed = recovered.completedAt - Date.parse(recovered.created);
    assert.ok(elapsed >= 122_000);
    assert.equal(recovered.status, 'done');
    t.diagnostic('慢模型回合成功完成，用时 ' + elapsed + ' 毫秒');
  }
  // end
  assert.equal(recovered.answer,'PrivateSouth');
  assert.equal(variableReads,1);
  const metadata=inputs.find(input=>input.question===second && input.metadata)?.metadata;
  assert.equal(metadata.pending.stage,'filtered');assert.deepEqual(metadata.pending.questions,[first]);
  assert.doesNotMatch(JSON.stringify(inputs),/PrivateNorth|PrivateSouth/);
  const db=new DatabaseSync(join(dir,'assistant.sqlite'),{readOnly:true});
  try {
    assert.equal(JSON.parse(String(db.prepare('SELECT engineering_read FROM runs WHERE id=?').get(failed.id)!.engineering_read)).rows.length,2);
    assert.equal(db.prepare('SELECT engineering_read FROM runs WHERE id=?').get(recovered.id)!.engineering_read,null);
  } finally {db.close();}
  // modified by jinlong.feng at 2026-11-30 工程分组计算与逐项核对
  const computed=await turn(third);
  assert.match(computed.answer,/合计 20/);
  assert.equal(variableReads,1);
  assert.equal(inputs.filter(input=>input.question===third && input.outline).length,2);
  assert.doesNotMatch(JSON.stringify(inputs),/PrivateNorth|PrivateSouth/);
  // end
  allowed=false;
  const hidden=await (await service.api('chats/'+chatId)).json();
  assert.ok(hidden.turns.every((item:any)=>item.status==='hidden'));
});
// end
