// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const tenant='evaluation', owner='101';
const load=(root,file)=>import(pathToFileURL(join(root,file)));
const sha=value=>createHash('sha256').update(value).digest('hex');
const result=(status,body,type='application/json')=>({status,body,headers:{'content-type':type}});
const digestFiles=files=>sha(JSON.stringify(Object.entries(files).sort(([a],[b])=>a.localeCompare(b))));

async function send(url,method='GET',payload,headers={}) {
  const target=new URL(url);
  assert.equal(target.hostname,'127.0.0.1');
  const response=await fetch(target,{method,headers:{'Content-Type':'application/json',...headers},
    redirect:'error',signal:AbortSignal.timeout(60000),
    ...(payload!=null && {body:JSON.stringify(payload)})});
  const type=response.headers.get('content-type') || '';
  const bytes=Buffer.from(await response.arrayBuffer());
  const reply=result(response.status,undefined,type);
  if (type.includes('application/json')) reply.body=JSON.parse(bytes.toString());
  else if (type.includes('application/x-ndjson')) reply.body=bytes.toString().split('\n').filter(Boolean).map(line=>JSON.parse(line));
  else if (type.startsWith('text/')) reply.body=bytes.toString();
  else Object.assign(reply,{body:bytes.toString('base64'),base64:true});
  const task=response.headers.get('x-kf-edit-task');
  if (task) reply.headers['x-kf-edit-task']=task;
  return reply;
}

// Replace only the directory, OAuth, seat and permission dependencies of the node session manager.
function services(projectId) {
  const policy={allowed:false};
  const users={
    login:(_,done)=>done(null,JSON.stringify({access_token:'evaluation-user'})),
    logoff:(_,done)=>done(null,true),
  };
  const oauth={getUserInfoByToken:async token=>{
    assert.equal(token,'evaluation-user');
    return {errorCode:0,data:{userId:101,userType:'03',tenantId:tenant}};
  }};
  const seats={ensureLoginAddressEpoch:()=>1,loginInfoIsExist:()=>true,getUserLoginAddress:()=>({}),
    deleteClosedLoginAddress:()=>true};
  const permissions={authResource(query,done){
    assert.equal(query.kp_projectGUID,projectId);
    done(null,policy.allowed ? [projectId+'v'] : []);
  }};
  return {policy,options:{users,oauth,seats,permissions,checker:{requestPermission:true}}};
}

// Each instance owns its complete project tree. No live store, discovery endpoint or model route is used.
export async function start({native,assistant,runtime=join(native,'../runtime'),entry,project,generate}) {
  assert.ok(['native','assistant'].includes(entry));
  assert.equal(typeof generate,'function');
  const {projectId,name}=project;
  const {createStore,atomicJson,resourceKey,publishedRelease,verifiedRelease}=await load(native,'project-store.mjs');
  resourceKey(projectId);
  const {createDevelopment}=await load(native,'services.mjs');
  const {createNativePublication}=await load(native,'../center/native-publication.mjs');
  const {buildCenterClient}=await load(native,'../center/build.mjs');
  const {listen,http,body,json}=await load(native,'http.mjs');
  const root=mkdtempSync(join(tmpdir(),'kf-independent-'));
  const servers=[];
  async function open(server) {
    servers.push(server);
    return listen(server,0);
  }
  async function close() {
    await Promise.all(servers.splice(0).map(server=>server.listening && new Promise(resolve=>{
      server.close(resolve);
      server.closeAllConnections();
    })));
    rmSync(root,{recursive:true,force:true});
  }
  try {
    const sdbRoot=join(root,'sdb');
    const store=createStore(join(root,'drafts'),{sdbRoot});
    // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
    const bindings=generate.fixture?.bindings ?? {schema:2,pressure:null,alarm:null,variables:[],dataSources:[]};
    const initial=store.create(tenant,projectId,name,bindings,
      'default',owner,2,'',true);
    // end
    const folder=join(sdbRoot,tenant,'kingaiclient',projectId);
    atomicJson(join(folder,'project.json'),{guid:projectId,name,createBy:owner});
    const registrations=new Map();
    const nativePublication=createNativePublication({
      sdbRoot,solution:{GUID:'isolated',solutionName:'独立验收'},
      sources:async(_,bindings)=>{
        // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
        if (generate.fixture?.sources) return generate.fixture.sources(bindings);
        // end
        assert.equal(bindings.variables?.length || 0,0,'未提供模拟的工程点位冻结接口');
        return {schema:1,variables:[]};
      },
      register:async(actor,row)=>{
        assert.equal(actor.userId,owner);
        assert.equal(row.tenantId,tenant);
        assert.equal(row.projectType,7);
        assert.equal(row.projectId,projectId);
        assert.equal(row.projectDir,['sdb',tenant,'kingaiclient',projectId,row.projectVersion].join('/'));
        registrations.set(row.projectVersion,row);
      },
    });
    let installed;
    const node={read:()=>installed && {deployment:installed}};
    const center={nativePublication,serveShell:()=>false,
      redeployment:{runningVersions:async()=>[]}};
    const development=createDevelopment({center,node,store,generateEdit:generate,build:buildCenterClient,
      authorize:req=>({tenant,userId:req.headers['x-editor'] || owner,userType:'03'})});
    const base=await open(development)+'/api/ai-client/projects/'+projectId;
    let editURL;
    if (entry==='assistant') {
      const {editSmartClient}=await load(assistant,'../../agent/src/smart-client-edit.ts');
      const {HttpError}=await load(assistant,'../../agent/src/shared.ts');
      const {serveEdit,editRequestByteLimit}=await load(assistant,'edit-stream.mjs');
      const bridge={call:async(token,path,query)=>{
        assert.equal(token,owner);
        const prefix='/ai-client/projects/'+projectId;
        assert.ok([prefix,prefix+'/reference-image'].includes(path));
        const response=await send(base+path.slice(prefix.length)+'?'+new URLSearchParams(query));
        if (response.status!==200) throw new HttpError(response.status,response.body.error);
        return response.body;
      }};
      const shared=http(async(req,res,url)=>{
        assert.equal(url.pathname,'/api/assistant/smart-client/'+projectId+'/edit');
        const input=await body(req,editRequestByteLimit);
        try {
          await serveEdit(req,res,input,[owner,projectId],json,(onDelta,signal)=>{
            // The adapter resolves its private directory synchronously before reading the draft.
            const previous=process.env.KF_AGENT_DATA_DIR;
            process.env.KF_AGENT_DATA_DIR=join(root,'assistant');
            try {return editSmartClient(bridge,owner,owner,projectId,input,'simulation',generate,onDelta,signal);}
            finally {
              if (previous===undefined) delete process.env.KF_AGENT_DATA_DIR;
              else process.env.KF_AGENT_DATA_DIR=previous;
            }
          });
        } catch (error) {
          if (!error.status) throw error;
          json(res,{error:error.message},error.status);
        }
      });
      editURL=await open(shared)+'/api/assistant/smart-client/'+projectId+'/edit';
    }

    let origin,session,probes;
    async function checkDraft(revision) {
      const before=await send(base);
      assert.equal(before.status,200);
      assert.equal(before.body.revision,revision);
      assert.notEqual(revision,initial.revision);
      const home='src/views/home/HomePage.vue';
      const stale=await send(base,'PUT',{revision:initial.revision,files:{[home]:'<template>过期覆盖</template>'}});
      const other=await send(base,'GET',undefined,{'x-editor':'102'});
      const after=await send(base);
      assert.equal(after.status,200);
      assert.equal(after.body.revision,revision);
      assert.deepEqual(after.body.files,before.body.files);
      assert.equal(stale.status,409);
      assert.equal(other.status,404);
      return {conflict:stale.status,otherEditor:other.status,sourceHash:digestFiles(after.body.files)};
    }

    // The registration and the copy into a private node directory replace the fleet scheduler.
    // loadInstance, host, authorization, release manifest and actual HTML are from the frozen installation.
    async function deploy({releaseId,expected=null}) {
      if (installed || expected!==null || !registrations.has(releaseId)) return result(409,{error:'未登记或目标版本已变更'});
      const {release}=publishedRelease(store,tenant,projectId,releaseId);
      const source=join(root,registrations.get(releaseId).projectDir);
      assert.deepEqual(verifiedRelease(join(source,'project/release')),release);
      const target=join(root,'node','kingaiclient',projectId,projectId);
      mkdirSync(join(target,'..'),{recursive:true});
      cpSync(source,target,{recursive:true});
      atomicJson(join(target,'project/externalconfig.json'),{tenant:{tenantId:tenant}});
      const {loadInstance,createInstanceHost}=await load(runtime,'host.mjs');
      const {runtimeSessions}=await load(runtime,'native-identity.mjs');
      const instance=loadInstance(join(target,'project'));
      assert.equal(instance.projectId,projectId);
      assert.equal(instance.releaseId,releaseId);
      const {policy,options}=services(projectId);
      const identity=runtimeSessions(instance,options);
      origin=await open(createInstanceHost(instance,identity,{snapshot:async()=>({events:[],variables:{}})}));
      const unauthenticated=await send(origin+'/installed');
      const login=()=>send(origin+'/login','POST',{username:'reviewer',password:'mock-ciphertext'});
      const denied=await login();
      assert.equal(unauthenticated.status,401);
      assert.equal(denied.status,403);
      policy.allowed=true;
      const grant=await login();
      assert.equal(grant.status,200);
      session={Authorization:'Bearer '+grant.body.token};
      const page=await send(origin+'/installed','GET',undefined,session);
      assert.equal(page.status,200);
      assert.equal(page.body.releaseId,releaseId);
      assert.equal(page.body.html,instance.html);
      policy.allowed=false;
      const revoked=await send(origin+'/installed','GET',undefined,session);
      assert.equal(revoked.status,403);
      policy.allowed=true;
      installed={projectId,appId:instance.appId,status:'running',revision:release.revision,releaseId,
        registered:true,siteHash:sha(page.body.html),unauthenticated:unauthenticated.status,
        denied:denied.status,revoked:revoked.status,...probes};
      // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
      if (generate.fixture?.roles) installed.roles=await generate.fixture.roles(load,native,instance.bindings);
      // end
      return result(200,installed);
    }

    async function request(path,method='GET',payload) {
      if (path==='/deploy' && method==='POST') return deploy(payload);
      if (path.startsWith('/__runtime/')) {
        if (!installed) return result(404,{error:'未部署'});
        if (path==='/__runtime/api/status') return result(200,installed);
        if (path!=='/__runtime/' && path!=='/__runtime/index.html') return result(404,{error:'无此资源'});
        const response=await send(origin+'/installed','GET',undefined,session);
        if (response.status!==200) return response;
        assert.equal(response.body.releaseId,installed.releaseId);
        assert.equal(sha(response.body.html),installed.siteHash);
        return result(200,response.body.html,'text/html; charset=utf-8');
      }
      assert.match(path,/^\/[a-z-]*(?:\?[^#]*)?$/);
      const stream=path==='/chat' || path==='/edit';
      if (stream) assert.equal(path,entry==='native'?'/chat':'/edit');
      const url=path==='/edit' ? editURL : base+path.replace(/^\/(?=\?|$)/,'');
      const reply=await send(url,method,payload,stream?{Accept:'application/x-ndjson'}:{});
      if (path==='/publish' && reply.status===201) {
        assert.equal(reply.body.revision,payload.revision);
        assert.ok(registrations.has(reply.body.releaseId));
        probes=await checkDraft(reply.body.revision);
      }
      return reply;
    }
    return {request,close};
  } catch (error) {
    await close();
    throw error;
  }
}
// end
