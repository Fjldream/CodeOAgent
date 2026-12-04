// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {operationTarget,invokeSource} from '../src/public-operation.mjs';
import {industrialRequest} from '../src/industrial-queries.mjs';
import {receiveHistory} from '../center/history-bridge.js';
import {operationSources} from '../center/operation-sources.mjs';
import {runtimeData} from '../runtime/data.mjs';

const require = createRequire(import.meta.url);
const {prepareSelect,readTable} = require('../connector/public-read-table.cjs');
const source = {ref:'frozen',sourceId:'frozen',appId:'DB1',projectId:'PR1',source:'台账',appName:'台账',
  address:'127.0.0.1',port:19001,projectType:3,dataSourceName:'维修数据库',driver:'mysql'};
const row = {source:'台账',appId:'DB1',projectId:'PR1',sql:{ref:source.ref}};
const bindings = {dataSources:[row]};
const query = {operation:'querySql',source:'台账',args:{sql:'SELECT device, hours FROM maintenance WHERE device = ?',params:['泵 A']}};

test('三个关系库驱动分别绑定值和保留空结果列',async ()=>{
  const sql = query.args.sql;
  for (const [driver,marker] of [['mysql','?'],['sqlserver','@p0'],['dm',':1']])
    assert.ok(prepareSelect(driver,sql,query.args.params).includes('= '+marker));
  assert.throws(()=>prepareSelect('mysql',sql,[]));
  assert.throws(()=>prepareSelect('mysql','SELECT * FROM foreign_schema.records',[],'plant'),/本数据源/);
  assert.ok(prepareSelect('mysql','SELECT r.hours FROM plant.records AS r',[],'plant').includes('AS `r`'));
  assert.throws(()=>prepareSelect('mysql','UPDATE maintenance SET hours = ?', [2]));
  assert.throws(()=>prepareSelect('sqlserver','SELECT * FROM m; DELETE FROM m',[]));
  let released=false;
  class DatasourceMysql {}
  class DatasourceSQLServer {}
  class DatasourceDM {}
  const pools=[
    [DatasourceMysql,{promise:()=>({execute:async (text,params)=>{
      assert.deepEqual(params,['泵 A']);assert(!text.includes('泵 A'));return [[],[{name:'device'},{name:'hours'}]];
    }})}],
    [DatasourceSQLServer,{request:()=>({input:(key,value)=>{assert.equal(key,'p0');assert.equal(value,'泵 A');},
      query:async()=>({recordset:Object.assign([],{columns:{device:{},hours:{}}})})})}],
    [DatasourceDM,{getConnection:async()=>({execute:async()=>({metaData:[{name:'device'},{name:'hours'}],rows:[]}),
      release:async()=>{released=true;}})}],
  ];
  for (const [Driver,pool] of pools) {
    const db = Object.assign(new Driver(),{connectionHandle:pool,getConnStatus:()=>true});
    assert.deepEqual(await readTable(db,sql,['泵 A']),{columns:['device','hours'],rows:[]});
  }
  assert(released);
});

test('用户、工程、当前来源及脚本清单共同限制目标',async ()=>{
  assert.equal(operationTarget(bindings,query).row,row);
  assert.throws(()=>operationTarget({dataSources:[row,{...row,appId:'DB2'}]},query),/同名/);
  assert.throws(()=>operationTarget({dataSources:[]},query),/未登记/);
  const runtime = runtimeData({bindings,sources:{variables:[],dataSources:[{...row,sql:source}]},discover:async()=>({unProxyedURL:'127.0.0.1:19001'}),
    permitOperation:async()=>{throw Error('已撤权');},request:()=>assert.fail('撤权后不可访问数据库')});
  await assert.rejects(runtime.invoke('user',query),/已撤权/);
  await assert.rejects(invokeSource('user',{...source,scripts:['estimate']},'http://localhost',
    {operation:'callCalculation',args:{script:'other',input:{}}},()=>assert.fail()),/未登记/);
  const calls=[];
  const native = await invokeSource('user',{...source,scripts:['estimate']},'http://localhost',
    {operation:'callCalculation',args:{script:'estimate',input:{hours:0}}},async(url,params)=>{
      const data=JSON.parse(params.body);calls.push(url);assert.equal(data.RequestType,'normal');
      assert.deepEqual(data.InParam,{hours:0});return Response.json({total:0});
    });
  assert.deepEqual(native,{total:0});assert.deepEqual(calls,['http://localhost/estimate']);
  const catalog = await operationSources({nodeId:'node',nodeAddress:'127.0.0.1'},{token:'user'},
    async (_,route)=>route.includes('opsResource')?{nodeResource:[{nodeId:'node',address:'127.0.0.1'}],appResource:[
      {appId:'DB1',projectId:'PR1',appName:'台账',projectType:3,canOperate:true,port:19001}],
      nodeProApp:[{nodeId:'node',appPros:[{appId:'DB1'}]}]}:route.includes('getAll')?[{guid:'PR1',type:'MySQL',name:'DB'}]:
      {items:[{projectId:'PR1',projectType:3,hasProjectPermission:false}]});
  assert.deepEqual(catalog,[]);
});

test('批量变量与 KH 采样绑定真实点名、时间范围及来源',()=>{
  const point = {alias:'测温',tag:'Tag1',appId:'DB1',projectId:'PR1',sourceId:'frozen'};
  const saved = {variables:[point]}, target={...source,historyDriver:'kh4'};
  const args={aliases:['测温'],start:'2026-12-03T00:00:00Z',end:'2026-12-03T01:00:00Z',mode:1,interval:60000,calculationMode:3};
  const req=industrialRequest(saved,target,'querySampledHistory',args);
  assert.equal(req.body.start,'2026-12-03 08:00:00.000');assert.deepEqual(req.body.tag,['Tag1']);
  assert.equal(req.body.calculatemode,3);assert.throws(()=>industrialRequest(saved,{...target,appId:'other'},'querySampledHistory',args));
  const fields=industrialRequest(saved,target,'readFields',{aliases:['测温'],fields:['Value','Comment']});
  assert.deepEqual(new URL('http://local'+fields.path).searchParams.getAll('field[]'),['Value','Comment']);
});

test('公共调用丢弃旧 iframe 和构建切换后的结果',async ()=>{
  const frame={contentWindow:{}},out=[];
  const host={frame,revision:'one',appId:'page',invoke:async()=>{host.revision='two';return {revision:'one',appId:'page',value:42};}};
  const event={source:{},ports:[{postMessage:r=>out.push(r),close(){}}],data:{channel:'kf-public-operation',revision:'one',appId:'page'}};
  const receive=receiveHistory(()=>host);
  await receive(event);assert.deepEqual(out,[]);await receive({...event,source:frame.contentWindow});
  assert.match(out[0].error,/切换/);
});

test('连接器独立核对当前账号、运行端口、数据库工程与写入权限',async()=>{
  const {authorizeSourceRead}=require('../connector/public-read-table.cjs');
  let grant='SHARED';
  const call=async(path)=>path.includes('Resource') ? {appResource:[{projectType:3,projectId:'p',appName:'台账',port:12345,canOperate:true}]}
    : path.includes('permissions') ? {items:[{projectId:'p',projectType:3,hasProjectPermission:true,reason:grant}]}
    : [{guid:'p',name:'维修库'}];
  const run=(port=12345,source='维修库',mode='read')=>authorizeSourceRead('viewer','台账',port,source,call,mode);
  await run();
  await assert.rejects(run(12346),{status:403});
  await assert.rejects(run(12345,'其他库'),{status:403});
  await assert.rejects(run(12345,'维修库','write'),{status:403});
  await assert.rejects(authorizeSourceRead('','台账',12345,'维修库',call),{status:401});
  grant='CREATOR';
  await run(12345,'维修库','write');
});

test('租户目录沿用 KF 授权，仅交付标识和名称',async()=>{
  const {readIdentityDirectory}=await import('../runtime/native-identity.mjs');
  let calls=0;
  const native=async op=>{calls++;assert.equal(op,'getUserList');return {errorCode:0,data:[{userId:12,userName:'维修员',phone:'internal'}]};};
  await assert.rejects(readIdentityDirectory({userType:'03'},'users',native),{status:403});
  assert.equal(calls,0);
  assert.deepEqual(await readIdentityDirectory({userType:'02'},'users',native),[{id:'12',name:'维修员'}]);
  await assert.rejects(readIdentityDirectory({userType:'02'},'roles',async()=>({errorCode:-1})),{status:403});
});

test('按条数查 KH 保留原生版本、数量和点名，拒绝跨源别名',()=>{
  const bindings={variables:[{tag:'T01',alias:'温度',appId:'a',sourceId:'s',projectId:'p'}]};
  const target={appId:'a',sourceId:'s',projectId:'p',historyDriver:'kh4'};
  const query={start:'2026-12-03T00:00:00Z',count:12,aliases:['温度'],version:-1};
  const made=industrialRequest(bindings,target,'queryHistoryByCount',query);
  assert.equal(made.path,'/api/v1/historydata/recordNumbers');
  assert.deepEqual(made.body,{start:'2026-12-03 08:00:00.000',recordNumbers:12,version:-1,dataVersion:-1,filter:'',quality:0,tag:['T01']});
  assert.throws(()=>industrialRequest(bindings,{...target,sourceId:'other'},'queryHistoryByCount',query));
});

test('管理目录对普通账号拒绝，更名和取消不下发，管理员沿用原生服务',async()=>{
  const {manageIdentityDirectory}=await import('../runtime/native-identity.mjs');
  const directory=async()=>[{id:'24',name:'夜班'}];
  const q={args:{kind:'groups',action:'update',id:24,expectedName:'夜班',name:'中班'}};
  let calls=0;
  const send=async(method,body)=>{calls++;assert.equal(method,'changeGroup');assert.deepEqual(body,{groupId:24,groupName:'中班'});return {errorCode:0}};
  const run=(type='02')=>manageIdentityDirectory({userType:type},q,directory,send);
  await assert.rejects(run('03'),{status:403});assert.equal((await run()).simulated,true);
  q.args.apply=true;await assert.rejects(run(),{status:403});
  q.confirmed=true;q.args.expectedName='旧组';await assert.rejects(run(),{status:409});
  q.args.expectedName='夜班';assert.equal((await run()).accepted,true);assert.equal(calls,1);
});

test('本人改密、管理员创建和重置只在宿主中操作，普通账号撤权先于查目录',async()=>{
  const {accountCredential}=await import('../runtime/native-identity.mjs');
  const actor={userId:'7',userName:'tester',userType:'03'};
  const directory=async()=>[{id:'12',name:'临时账号'}];
  let count=0;
  const send=async(method,options)=>{
    count++;
    if(method==='changePassword'){assert.equal(options.userId,'7');return {errorCode:0,data:{}};}
    assert.equal(method,'resetPassword');assert.equal(options.userId,'12');return {errorCode:0,data:{password:'temporary-test-data'}};
  };
  for (const action of ['create','reset']) await assert.rejects(accountCredential(actor,{action,phase:'check'},directory,send),{status:403});
  assert.deepEqual(await accountCredential(actor,{action:'password',phase:'check'},directory,send),{target:'tester',action:'password'});
  assert.equal(count,0);
  const change={action:'password',phase:'apply',confirmed:true,id:'12',previous:btoa('test-old'),next:btoa('test-new')};
  assert.equal((await accountCredential(actor,change,directory,send)).completed,true);
  await assert.rejects(accountCredential({...actor,userType:'02'},{action:'reset',phase:'apply',id:'12',name:'已更名',confirmed:true},directory,send),{status:409});
  assert.equal((await accountCredential({...actor,userType:'02'},{action:'reset',phase:'apply',id:'12',name:'临时账号',confirmed:true},directory,send)).completed,true);
  const frame={contentWindow:{}},result=[];
  const receive=receiveHistory(()=>({frame,appId:'p',revision:'r',invoke:()=>{throw Error('不能转发内部账号请求')}}));
  const port={postMessage:r=>result.push(r),close(){}};
  await receive({source:frame.contentWindow,ports:[port],data:{channel:'kf-public-operation',operation:'hostAccountCredential',appId:'p',revision:'r',args:change}});
  assert.match(result[0].error,/运行宿主/);
});
// end
