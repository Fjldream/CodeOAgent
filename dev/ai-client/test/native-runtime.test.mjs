// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileHashes} from '../src/project-store.mjs';
import {listen} from '../src/http.mjs';
import {createInstanceHost,loadInstance} from '../runtime/host.mjs';
import {runtimeSessions} from '../runtime/native-identity.mjs';
import {runtimeData,sourceOrigin} from '../runtime/data.mjs';
import {freezeRuntimeSources} from '../runtime/freeze-sources.mjs';
import {createBindingCatalog} from '../center/binding-catalog.mjs';

const projectId = 'water', appId = 'app-2', releaseId = '1'.repeat(32);
const tenant = 'tenant';
const source = {sourceId:'hash1',appName:'KS-run',dataSourceName:'KS-project',appId:'ks-1',projectId:'ks',
  address:'10.0.0.10',port:14501,historyDriver:'v2',realtime:true};
const variable = {alias:'temp',sourceId:source.sourceId,tag:'T1',unit:'℃',appId:'ks-1',projectId:'ks'};

test('节点发布包单独校验；实例、工程、租户和入口权限均来自部署目录',async t=>{
  const tmp = await mkdtemp(join(tmpdir(),'kf-native-run-'));
  t.after(()=>rm(tmp,{recursive:true,force:true}));
  const appRoot = join(tmp,'sdb/kingaiclient',projectId,appId);
  const path = join(appRoot,'project'), release = join(path,'release');
  const put = (file,body)=>writeFile(file,JSON.stringify(body));
  await mkdir(join(release,'site'),{recursive:true});
  await put(join(appRoot,'project.json'),{guid:projectId});
  await put(join(path,'externalconfig.json'),{tenant:{tenantId:tenant}});
  await put(join(release,'project.json'),{name:'温度',projectId});
  await put(join(release,'bindings.json'),{schema:2});
  await put(join(release,'authManager.json'),{currentAuth:1,roleResourceList:[]});
  await put(join(release,'runtime-sources.json'),{schema:1,variables:[]});
  await writeFile(join(release,'site/index.html'),'<p>hello</p>');
  await put(join(release,'manifest.json'),{schema:1,tenant,projectId,releaseId,files:fileHashes(release)});
  const instance = loadInstance(path);
  assert.equal(instance.appId,appId);
  assert.equal(instance.projectId,projectId);
  assert.equal(instance.html,'<p>hello</p>');
  await put(join(path,'externalconfig.json'),{tenant:{tenantId:'other'}});
  assert.throws(()=>loadInstance(path),/身份不一致/);
  await put(join(path,'externalconfig.json'),{tenant:{tenantId:tenant}});
  await put(join(release,'authManager.json'),{currentAuth:0});
  assert.throws(()=>loadInstance(path),/校验失败/);
});

test('已部署实例只认自己的进程会话，KF 原生登录、席位、资源授权及撤权同时生效',async t=>{
  const app = {appId,projectId,releaseId,tenant,project:{name:'档案'},html:'<h1>档案</h1>'};
  const users = {login(options,done) { assert.equal(options.password,'encrypted'); done(null,JSON.stringify({access_token:'native-credential'})); },
    logoff(_options,done){done(null,true);},getPublicKey(done){done(null,{publicKey:'native'});}};
  let allowed = false, seat = true;
  const oauth = {async getUserInfoByToken(token) {
    assert.equal(token,'native-credential');
    return {errorCode:0,data:{userId:27,userType:'03',tenantId:tenant}};
  }};
  const seats = {ensureLoginAddressEpoch:()=>1,loginInfoIsExist:()=>seat,getUserLoginAddress:()=>({}),
    deleteClosedLoginAddress:()=>true};
  const permissions = {authResource(params,done) {
    assert.deepEqual(params,{kp_projectGUID:projectId,userInfo:{userType:'03',userID:27}});
    done(null,allowed ? [projectId+'v'] : ['unrelatedv']);
  }};
  const identity = runtimeSessions(app,{oauth,users,seats,checker:{requestPermission:true},permissions});
  const host = createInstanceHost(app,identity,{snapshot:async token=>{assert.equal(token,'native-credential');return {variables:{}};}});
  const origin = await listen(host,0);
  t.after(()=>new Promise(resolve=>{host.close(resolve);host.closeAllConnections();}));
  const call = (route,{token,body,appHeader}={})=>fetch(origin+'/'+route,{method:body ? 'POST':'GET',headers:{
    ...(token && {Authorization:'Bearer '+token}),...(appHeader && {'X-KF-App-Id':appHeader}),
    ...(body && {'Content-Type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  assert.deepEqual(await (await call('health')).json(),{ok:true,appId,releaseId});
  assert.equal((await call('installed',{token:'native-credential'})).status,401);
  assert.equal((await call('installed',{appHeader:'other'})).status,409);
  const body={username:'member',password:'encrypted',runtimeAccess:true,owner:true};
  assert.equal((await call('login',{body})).status,403);
  allowed = true;
  const {token} = await (await call('login',{body})).json();
  assert.match(token,/^[a-f0-9]{64}$/);
  assert.equal((await (await call('installed',{token})).json()).appId,appId);
  assert.equal((await (await call('snapshot',{token,body:{}})).json()).projectId,projectId);
  assert.equal((await call('history',{token,body:{revision:'old'}})).status,409);
  seat = false;
  assert.equal((await call('installed',{token})).status,401);
  seat = true; allowed = false;
  assert.equal((await call('installed',{token})).status,403);
  assert.equal((await call('logout',{token,body:{}})).status,200);
  assert.equal((await call('installed',{token})).status,401);
});

test('冻结来源走访问者的 KF 服务发现，拒绝换址；实时、趋势、报警使用部署绑定',async()=>{
  const range={start:'2026-12-02T02:00:00.000Z',end:'2026-12-02T02:05:00.000Z'};
  const bindings={variables:[variable],alarmArchive:{ref:source.sourceId}};
  const seen=[];
  const data=runtimeData({bindings,sources:{variables:[source],archive:source},
    discover:async(token,name)=>{assert.equal(token,'run-user');assert.equal(name,'KS-run');return {unProxyedURL:'10.0.0.10:14501'};},
    request:async(url,opts)=>{
      assert.equal(url.origin,'http://10.0.0.10:14501');
      assert.equal(opts.headers.Authorization,'Bearer run-user');
      assert.equal(opts.headers.datasourcename,'KS-project');
      seen.push(url.pathname);
      const row={N:'T1',V:4.2,Q:192,T:'2026-12-02 10:02:03.123'};
      const result=url.pathname.endsWith('/realtimedata') ? [row] : url.pathname.endsWith('/historydata') ?
        [{N:'T1',records:row}] : [{TagName:'T1',EventType:3,AlarmTime:row.T,EventTime:row.T}];
      return Response.json({errorCode:0,data:result});
    }});
  assert.equal((await data.snapshot('run-user')).variables.temp.sourceTime,'2026-12-02T02:02:03.123Z');
  assert.equal((await data.history('run-user',{alias:'temp',...range})).points[0].value,4.2);
  const alarm = (await data.alarmHistory('run-user',range)).events[0];
  assert.equal(alarm.eventType,'删除');
  assert.equal(alarm.recovery,null);
  assert.deepEqual(seen,['/api/v2/realtimedata','/api/v2/historydata','/api/v2/historyalarmdata']);
  assert.throws(()=>sourceOrigin({unProxyedURL:'other:14501'},source),{status:409});
  assert.throws(()=>sourceOrigin({publicAccessURL:'10.0.0.10:14501'},source),{status:503});
  await assert.rejects(data.history('run-user',{alias:'unknown',...range}),{status:404});
});

test('空白工程发布可冻结空来源，已有工程变量在来源被撤回后拒绝发布',async()=>{
  const settings={nodeAddress:'10.0.0.10',nodeId:'node',bindingSources:[]};
  const calls = [];
  const catalog = createBindingCatalog(settings,null,async (_token,path)=>{
    calls.push(path);
    return path.includes('opsResource') ? {nodeResource:[{nodeId:'node',address:'10.0.0.10'}],appResource:[],nodeProApp:[]} : [];
  });
  assert.deepEqual(await freezeRuntimeSources({token:'developer'},{schema:2},catalog),{schema:1,variables:[]});
  assert.equal(calls.length,0);
  await assert.rejects(freezeRuntimeSources({token:'developer'},{variables:[variable]},catalog),{status:403});
});

test('已登录页面的一个来源离线时清除该变量读数，其余来源继续刷新，恢复后回到新样本',async()=>{
  const second = {...source,sourceId:'other',appName:'other-node',appId:'other-1'};
  const otherPoint = {...variable,alias:'otherTemp',sourceId:second.sourceId,appId:second.appId};
  let available = true;
  const data = runtimeData({bindings:{variables:[variable,otherPoint]},sources:{variables:[source,second]},
    discover:async(_token,name)=>{
      if (name === source.appName && !available) throw Error('upstream refused');
      return {accessUrl:'10.0.0.10:14501'};
    },request:async()=>Response.json({errorCode:0,data:[{N:'T1',V:22,Q:192,T:'2026-12-02 10:02:03'}]})});
  assert.equal((await data.snapshot('visitor')).variables.temp.value,22);
  available = false;
  const missing = await data.snapshot('visitor');
  assert.deepEqual(missing.variables.temp,{value:null,error:'KF 来源暂不可读。'});
  assert.equal(missing.variables.otherTemp.value,22);
  available = true;
  assert.equal((await data.snapshot('visitor')).variables.temp.value,22);
});
// end

// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
test('运行实例并发续租一次，仍校验账号与工程权限，退出后不能恢复',async ()=>{
  let renewals = 0, permitted = true;
  const runtime = runtimeSessions({tenant,projectId,appId},{
    users:{login:(_body,done)=>done(null,JSON.stringify({access_token:'first',refresh_token:'rotate',expires_in:0.001})),logoff:(_body,done)=>done(null,true)},
    seats:{getUserLoginAddress:()=>[],loginInfoIsExist:()=>true,deleteClosedLoginAddress:async()=>{}},
    permissions:{authResource:(_params,done)=>done(null,permitted ? [projectId+'v'] : [])},
    checker:{requestPermission:true},
    oauth:{getUserInfoByToken:async()=>({errorCode:0,data:{userId:1,userType:'03',tenantId:tenant}})},
    renewCredential:async (access,refresh)=>{
      assert.equal(access,'first'); assert.equal(refresh,'rotate'); renewals++;
      await new Promise(resolve=>setTimeout(resolve,5));
      return {access_token:'second',refresh_token:'next',expires_in:600};
    },
  });
  const req={socket:{remoteAddress:'127.0.0.1'},headers:{}};
  const {token}=await runtime.login(req,{username:'viewer',password:'fixture'});
  req.headers.authorization='Bearer '+token;
  await new Promise(resolve=>setTimeout(resolve,5));
  const actors=await Promise.all([runtime.authorize(req),runtime.authorize(req)]);
  assert.equal(renewals,1);
  assert.deepEqual(actors.map(actor=>actor.token),['second','second']);
  permitted=false;
  await assert.rejects(runtime.authorize(req),{status:403});
  await runtime.logout(req);
  await assert.rejects(runtime.authorize(req),{status:401});
});
// end
