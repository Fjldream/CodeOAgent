// modified by jinlong.feng at 2026-11-09 运维中心权限改造
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
// modified by jinlong.feng at 2026-11-11 权限版本回退
const base = path.resolve(process.env.KF_TEST_CENTER || path.join(__dirname, '../kf-reference/KingFusion3.6_Center')) + path.sep;
// end
const shared = require(base+'common/project-permissions');
const service = require(base+'kingdevopscenter/kingopsserver/exe/lib/services/permissions');
const {createGuard} = require(base+'kingdevopscenter/kingopsserver/exe/core/middlewares/project-permissions');
test('five types: creator and share only, no directory creation, revocation without publishing', () => {
 const root = fs.mkdtempSync(path.join(os.tmpdir(),'kf-ops-perms-'));
 try {
  shared.folders.forEach((folder,type) => {
   const dir = path.join(root,'tenant',folder,'project');fs.mkdirSync(dir,{recursive:true});
   const file = path.join(dir,'project.json');
   const project = {guid:'project',createBy:'7',shareUserIds:['8'],projectGroupId:'default'};
   fs.writeFileSync(file,JSON.stringify(project));
   const targets=[{projectType:type,projectId:'project'}];
   assert.equal(shared.query(root,'tenant',7,targets)[0].hasProjectPermission,true);
   assert.equal(shared.query(root,'tenant',8,targets)[0].hasProjectPermission,true);
   assert.equal(shared.query(root,'tenant',9,targets)[0].hasProjectPermission,false);
   project.shareUserIds=[];fs.writeFileSync(file,JSON.stringify(project));
   assert.equal(shared.query(root,'tenant',8,targets)[0].hasProjectPermission,false);
   assert.equal(shared.query(root,'tenant',8,[{projectType:type,projectId:'missing'}])[0].reason,'PROJECT_NOT_FOUND');
   assert.equal(fs.existsSync(path.join(root,'tenant',folder,'missing')),false);
  });
  assert.throws(() => shared.query(root,'../other',7,[]));
  assert.throws(() => shared.query(root,'tenant',7,[{projectType:1,projectId:'../other'}]));
  assert.throws(() => shared.query(root,'tenant',7,Array(201).fill({projectType:1,projectId:'p'})));
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});
test('response annotation never writes per-user fields to shared resources',()=>{
 const data={apps:[{appId:'a',tenantId:'t',projectType:1,projectId:'p'}]};
 assert.equal(service.annotate({tenantId:'t',userId:2,userType:'02'},data).apps[0].canOperate,true);
 assert.equal(data.apps[0].canOperate,undefined);
 assert.equal(service.access({tenantId:'other',userId:2,userType:'02'},data.apps[0]),false);
});
function response(){return {statusCode:200,status(code){this.statusCode=code;return this;},sendErr(code,msg,status){this.statusCode=status || 400;this.error={code,msg};},sendOk(data){this.data=data;}};}
const identity=type=>({tenantId:'t',userId:7,userType:type});
test('secondary cannot manage system/delete nodes; ordinary cannot access redundancy or nginx',async()=>{
 const guard=createGuard({}, {}, {});
 for(const [type,url] of [['05','/delNodes'],['05','/saveRetainTime'],['05','/system/setOEMConfig'],['03','/balancer'],['03','/redundancies']]){
  const res=response();let calls=0;
  await guard({oauthInfo:identity(type),path:url,method:'POST',body:{}},res,()=>calls++);
  assert.equal(calls,0);assert.equal(res.statusCode,403);
 }
 for(const type of ['02','05']){
  const res=response();let calls=0;
  await guard({oauthInfo:identity(type),path:'/redundancies',method:'GET',query:{}},res,()=>calls++);
  assert.equal(calls,1);
 }
});
test('mixed or forged batch is rejected before any command side effect',async()=>{
 const guard=createGuard({app:{getAppBaseList(tenant,cb){cb(0,[{appId:'a',tenantId:'t',projectId:'p',projectType:1}]);}}},{},{});
 for(const body of [{apps:[{appId:'forged'}]}, {appId:'a',projectId:'forged',projectType:1}, {project:{projectId:'p',projectType:10}}]){
  let commands=0;const res=response();
  await guard({oauthInfo:identity('03'),path:'/apps/start',method:'POST',body},res,()=>commands++);
  assert.equal(commands,0);assert.equal(res.statusCode,403);
 }
});
test('new project list field respects current user while retaining existing route guards',()=>{
 const config={get:{'/projectList':[(req,res,next)=>next(),(req,res)=>res.sendOk([{guid:'p',createBy:7,shareUserIds:[8]}])]},post:{}};
 shared.attachRoutes(config,'unused',1);
 const res=response();const req={userInfo:{userId:8}};const handlers=config.get['/projectList'];let index=0;const next=()=>handlers[index++](req,res,next);next();
 assert.equal(res.data[0].hasProjectPermission,true);
});
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('authorized ordinary batch executes once; mixed batch executes nothing',async()=>{
 const apps=[{appId:'allowed',projectId:'p',tenantId:'t',projectType:1},{appId:'denied',projectId:'q',tenantId:'t',projectType:1}];
 const guard=createGuard({app:{getAppBaseList(tenant,cb){cb(0,apps);}}},{},{},(user,app)=>app.appId==='allowed');
 for(const [ids,expected] of [[['allowed'],1],[['allowed','denied'],0],[['allowed','missing'],0]]){
  let calls=0;const res=response();
  await guard({oauthInfo:identity('03'),path:'/apps/list/start',method:'POST',body:{apps:ids.map(appId=>({appId}))}},res,()=>calls++);
  assert.equal(calls,expected);
 }
});
test('redundancy provider denies ordinary VIEW and retains existing runtime readers',()=>{
 const {LegacyUserTypePermissionProvider}=require(base+'kingdevopscenter/kingopsserver/exe/lib/services/redundancy/permission_service');
 const {PERMISSION}=require(base+'kingdevopscenter/kingopsserver/exe/lib/services/redundancy/constants');
 const provider=new LegacyUserTypePermissionProvider();
 assert.equal(provider.hasPermission(identity('03'),PERMISSION.VIEW),false);
 for(const type of ['02','05'])assert.equal(provider.hasPermission(identity(type),PERMISSION.VIEW),true);
 assert.equal(provider.hasPermission(identity('01'),PERMISSION.VIEW),true);
});
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('target extraction covers raw and nested batches without treating versions as application IDs',()=>{
 const {appIds}=require(base+'kingdevopscenter/kingopsserver/exe/core/middlewares/project-permissions');
 assert.deepEqual([...appIds(['a','b'])],['a','b']);
 assert.deepEqual([...appIds({apps:['a',{appId:'b'}],project:{projectTypeVersion:['1.0.0.1']}})],['a','b']);
});
test('gateway aggregate storage location and every development service route resolve to Center storage',()=>{
 // modified by jinlong.feng at 2026-11-11 权限版本回退
 const root=path.resolve(base);
 // end
 for(const [name,type] of [['kingcalculation',0],['kingclient',1],['kingioserver',2],['kingdbmanager',3],['kingalarm',4]]){
  const file=path.join(root,'kingdevopscenter',name,'exe/lib/routers/api/v1/project_router_config.js');
  const source=fs.readFileSync(file,'utf8');
  const match=source.match(/resolve\(__dirname, "([^"]+)"\), (\d)\)/);
  assert.ok(match);assert.equal(Number(match[2]),type);
  assert.equal(path.resolve(path.dirname(file),match[1]),path.join(root,'sdb'));
 }
});
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('privileged operation cannot use a known application from another tenant',async()=>{
 const models={app:{getAppBaseById(id,cb){cb(0,{appId:id,tenantId:'other'});}}};
 for(const type of ['02','05']){
  let calls=0;const res=response();
  await createGuard(models,{},{} )({oauthInfo:identity(type),path:'/apps/stop',method:'POST',body:{appId:'foreign',tenantId:'t'}},res,()=>calls++);
  assert.equal(calls,0);assert.equal(res.statusCode,403);
 }
});
test('monitor authenticates token, binds deployed target, and rechecks revoked sharing',async()=>{
 const vm=require('node:vm'),{EventEmitter}=require('node:events');
 let granted=true;
 const resource={nodeResource:[{nodeId:'n',address:'10.0.0.1'}],nodeProApp:[{nodeId:'n',appPros:[{appId:'a'}]}],appResource:[{appId:'a',projectId:'p',projectType:2,appName:'app',wsPort:1234}]};
 const fakeHttp={get(options,callback){const request=new EventEmitter();request.setTimeout=()=>{};request.destroy=()=>{};process.nextTick(()=>{const response=new EventEmitter();response.statusCode=200;callback(response);response.emit('data',JSON.stringify({code:0,data:resource}));response.emit('end');});return request;}};
 const module={exports:{}};
 const filename=path.resolve(__dirname,base+'kingdevopscenter/gateway/lib/services/CollectService/monitorPermissions.js');
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),{module,__dirname:path.dirname(filename),require(name){
  if(name==='http')return fakeHttp;
  if(name==='path')return path;
  if(name.includes('common/project-permissions'))return {query(){return [{hasProjectPermission:granted}];}};
  if(name==='../oauthService')return {async userInfo(token){if(token!=='valid')throw new Error('invalid');return identity('03');}};
  if(name.includes('config_app'))return {appPort:{OpsCenter:12000}};
  throw new Error(name);
 }});
 const monitor=module.exports;
 await assert.rejects(()=>monitor.check('c',{operation:'connect_monitor'},null));
 const packet={accessToken:'valid',projectId:'p',operation:'connect_monitor',msg:{ip:'10.0.0.1',appName:'app',port:1234}};
 await monitor.check('c',packet,null);
 assert.equal(await monitor.recheck('c'),true);
 await assert.rejects(()=>monitor.check('other',{...packet,msg:{...packet.msg,appName:'foreign'}},null));
 granted=false;
 assert.equal(await monitor.recheck('c'),false);
 await assert.rejects(()=>monitor.check('c',{accessToken:'valid',operation:'update_variables'},null));
 monitor.remove('c');
});
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('ordinary password and SSO login return ordinary identity without promoting to administrator',async()=>{
 const vm=require('node:vm');const module={exports:{}};
 const filename=path.resolve(__dirname,base+'kingdevopscenter/kingopsserver/exe/lib/services/oauth/user_manager.js');
 const auth={async getUserToken(){return {access_token:'token',expires_in:3600};},async queryUserInfo(){return JSON.stringify({userType:'03',userId:7,tenantId:'t',userName:'user',oauth:{expires_in:Date.now()+3600000}});},async getUserpwd(){return [true,{data:{msg:'synthetic'}}];}};
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),{module,global:{},__dir:'/synthetic',logger:{log(){}},require(name){
  if(name.includes('user_authentic_interface'))return auth;
  if(name.includes('common/public'))return {enumUserType:{ORDINARY_USER:'03',SYSTEM_ADMINISTRATOR:'02',SUPER_ADMINISTRATOR:'01',SYSTEM_SECONDARY_TYPE:'05'}};
  return {};
 }});
 const manager=module.exports;
 const password=await new Promise((resolve,reject)=>manager.getAccessToken({username:'user'},(error,data)=>error?reject(error):resolve(data)));
 const sso=await new Promise((resolve,reject)=>manager.getSDAccessToken('user','agent',(error,data)=>error?reject(error):resolve(data)));
 assert.equal(password.userType,'03');assert.equal(sso.userType,'03');
});
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('new development endpoint registers through the real spread-based route loader',()=>{
 const config={get:{},post:{}};
 shared.attachRoutes(config,'unused',1);
 let registered;
 const router={post(route,...handlers){registered={route,handlers};}};
 for(const [route,handlers] of Object.entries(config.post))router.post(route,...handlers);
 assert.equal(registered.route,'/projectPermissions');assert.equal(registered.handlers.length,1);assert.equal(typeof registered.handlers[0],'function');
});
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('ordinary users can poll visible application status and performance without operation grants',async()=>{
 for(const route of ['/apps/displayPerformance','/displayAppListStatus']){
  let calls=0;const res=response();
  const guard=createGuard({}, {}, {}, ()=>false);
  await guard({oauthInfo:identity('03'),path:route,method:'POST',body:{appIds:['visible-without-operation-grant']}},res,()=>calls++);
  assert.equal(calls,1);assert.equal(res.error,undefined);
 }
});
test('status/performance exception does not allow an ordinary user to operate the same application',async()=>{
 const models={app:{getAppBaseList(tenant,cb){cb(0,[{appId:'a',tenantId:'t',projectId:'p',projectType:1}]);}}};
 for(const route of ['/apps/start','/apps/stop','/apps/deploy','/apps/delete']){
  let calls=0;const res=response();
  await createGuard(models,{}, {},()=>false)({oauthInfo:identity('03'),path:route,method:'POST',body:{appId:'a'}},res,()=>calls++);
  assert.equal(calls,0);assert.equal(res.statusCode,403);
 }
});
// end
// modified by jinlong.feng at 2026-11-11 JSON权限完整联调
test('ordinary UI batch start, stop and restart can poll every returned cmdIds entry', async () => {
  const apps = ['a', 'b'].map(appId => ({appId, tenantId:'t', projectId:'p', projectType:1}));
  for (const action of ['multiStart', 'multiStop', 'multiRestart']) {
    const guard = createGuard(
      {app:{getAppBaseList(tenantId, callback){callback(0,apps);}}},
      {getExecutingCommandById(){return null;}}, {getCommandResult(){return null;}}, () => true,
    );
    const started = response();
    await guard({oauthInfo:identity('03'),path:'/apps/'+action,method:'POST',body:apps.map(app=>({appId:app.appId}))}, started,
      () => started.sendOk({cmdIds:[action+'-a', action+'-b']}));
    assert.deepEqual(started.data.cmdIds,[action+'-a',action+'-b']);
    let polls = 0;
    const polled = response();
    await guard({oauthInfo:identity('03'),path:'/apps/multiCmds/status',method:'GET',query:{cmdIds:action+'-a,'+action+'-b'}},polled,()=>polls++);
    assert.equal(polled.error,undefined);
    assert.equal(polls,1);
  }
});

test('batch command status rechecks grants and denies a different user, tenant or unknown command', async () => {
  let granted = true;
  const app = {appId:'a',tenantId:'t',projectId:'p',projectType:1};
  const guard = createGuard(
    {app:{getAppBaseList(tenantId,callback){callback(0,[app]);}}},
    {getExecutingCommandById(){return null;}}, {getCommandResult(){return null;}}, () => granted,
  );
  const started = response();
  await guard({oauthInfo:identity('03'),path:'/apps/multiStart',method:'POST',body:[{appId:'a'}]},started,
    ()=>started.sendOk({cmdIds:['owned-batch-command']}));
  for (const actor of [{...identity('03'),userId:8},{...identity('03'),tenantId:'other'}]) {
    const denied = response(); let calls = 0;
    await guard({oauthInfo:actor,path:'/apps/multiCmds/status',method:'GET',query:{cmdIds:'owned-batch-command'}},denied,()=>calls++);
    assert.equal(denied.statusCode,403);assert.equal(calls,0);
  }
  const mixed = response(); let mixedCalls = 0;
  await guard({oauthInfo:identity('03'),path:'/apps/multiCmds/status',method:'GET',query:{cmdIds:'owned-batch-command,unknown-command'}},mixed,()=>mixedCalls++);
  assert.equal(mixed.statusCode,403);assert.equal(mixedCalls,0);
  granted = false;
  const revoked = response(); let revokedCalls = 0;
  await guard({oauthInfo:identity('03'),path:'/apps/multiCmds/status',method:'GET',query:{cmdIds:'owned-batch-command'}},revoked,()=>revokedCalls++);
  assert.equal(revoked.statusCode,403);assert.equal(revokedCalls,0);
});

test('single-command status remains readable by its authorized initiator', async () => {
  const app = {appId:'a',tenantId:'t',projectId:'p',projectType:1};
  const guard = createGuard(
    {app:{getAppBaseList(tenantId,callback){callback(0,[app]);}}},
    {getExecutingCommandById(){return null;}}, {getCommandResult(){return null;}}, () => true,
  );
  const started = response();
  await guard({oauthInfo:identity('03'),path:'/apps/start',method:'POST',body:{appId:'a'}},started,
    ()=>started.sendOk({cmdId:'single-command'}));
  const polled = response(); let calls = 0;
  await guard({oauthInfo:identity('03'),path:'/apps/cmds/status',method:'GET',query:{cmdId:'single-command'}},polled,()=>calls++);
  assert.equal(polled.error,undefined);assert.equal(calls,1);
});
// end
