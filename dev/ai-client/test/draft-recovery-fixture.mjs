// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../src/project-store.mjs';
import {createDevelopment} from '../src/services.mjs';
import {listen} from '../src/http.mjs';

export async function startDraftFixture() {
  const path = mkdtempSync(join(tmpdir(),'kf-draft-recovery-test-'));
  const store = createStore(path);
  const tenant='test', id='draft-recovery', owner='editor';
  const draft = store.create(tenant,id,'草稿保护测试',{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},'default',owner,2);
  const service = createDevelopment({
    store, node:{read:()=>null}, authorize:req=>({tenant,userId:req.headers['x-fixture-user'] || owner}),
    center:{serveShell:()=>false},
  });
  const origin = await listen(service,0);
  const url = origin+'/api/ai-client/projects/'+id;
  async function request(action='',body,user=owner) {
    const response = await fetch(url+action,{method:body?'PUT':'GET',
      headers:{'content-type':'application/json','x-fixture-user':user},body:body && JSON.stringify(body)});
    return {status:response.status,data:await response.json()};
  }
  async function close() {
    await new Promise(resolve=>{service.close(resolve);service.closeAllConnections();});
    rmSync(path,{recursive:true,force:true});
  }
  return {store,tenant,id,draft,request,close};
}
// end
