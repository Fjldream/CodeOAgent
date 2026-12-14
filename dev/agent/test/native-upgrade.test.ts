// modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clientRead } from '../src/client-question.ts';
import { nativeUpgrade } from '../src/native-upgrade.ts';
import { HttpError, type Context } from '../src/shared.ts';

const selected: Context = {kind:'page', projectId:'hmi', object:'Fan', control:'target', dirty:false};
const plan = '接手这个旧工程，增加采集点、调整计算和报警、改原画面怎么做并验收？';
const verify = '请核对选中控件绑定的数采点、计算脚本写回和执行回执、报警阈值。';

test('原生改造和选区追溯保留原入口，普通指导不臆造选区，改稿和跨工程需求交给原规划器', () => {
  for (const question of [plan, verify, '现有画面如何加点并同时修改计算、报警？'])
    assert.equal(clientRead(question,selected)?.kind,'native-upgrade',question);
  const guide = clientRead(plan, {kind:'general', object:'', projectId:'', dirty:false});
  assert.ok(guide?.kind === 'guide' && guide.module === 'page');
  assert.match(guide.lines.join(' '), /未读取具体页面.*原生二维.*原点和原控件.*数采变量.*计算管理.*报警管理.*实时报警窗.*工程变量.*实装页面/);
  for (const question of ['给我代码，接手已有原生页面，新增采集点和报警计算脚本怎么做？',
    '帮我改旧工程，给我脚本示例，同时增加报警和计算。', '帮我查别的工程选中控件的执行回执和报警',
    '如何把原生画面迁移到智能客户端并改造报警与计算？'])
    assert.equal(clientRead(question, selected),undefined,question);
  assert.equal(clientRead(plan,{...selected,kind:'smart-client'}),undefined);
});

async function setup(t: test.TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'kf-native-read-'));
  const keys = ['KF_AGENT_CENTER_SDB','KF_AGENT_CALC_NODE_ID','KF_AGENT_CALC_NODE_SDB','KF_AGENT_CALC_NODES',
    'KF_AGENT_CALC_DIAGNOSTICS'];
  const previous = {...process.env};
  t.after(async () => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    await rm(root, {recursive:true,force:true});
  });
  process.env.KF_AGENT_CENTER_SDB = join(root,'center');
  process.env.KF_AGENT_CALC_NODE_ID = 'edge';
  process.env.KF_AGENT_CALC_NODE_SDB = join(root,'node');
  process.env.KF_AGENT_CALC_DIAGNOSTICS = 'true';
  delete process.env.KF_AGENT_CALC_NODES;
  const center = join(root,'center','plant','kingcalculation','calc','project');
  const node = join(root,'node','kingcalculation','calc','worker','project');
  const source = ['module.exports=async function(){','const x=[]; await KIOQueryDatas("Supply",["Rate"],x);',
    'await KIOUpdateDatas("Supply",[{N:"Volume",V:x[0].V*60}],[]);','};'].join('\n');
  const scripts = [{GUID:'job',name:'每时风量',file:'Volume.js',whetherenable:'是'}];
  const aliases = [{name:'Supply',connectName:'PlantRT',type:'KingIOServerLinux',serverName:'WestRT'}];
  await mkdir(center,{recursive:true});
  await mkdir(join(node,'Common'),{recursive:true});
  await writeFile(join(center,'Volume.js'),source);
  await writeFile(join(node,'Volume.js'),source);
  await writeFile(join(node,'Common/period.json'),JSON.stringify({periods:scripts}));
  await writeFile(join(node,'Common/dataAccess.json'),JSON.stringify({dataAccess:aliases}));
  const history = join(root,'node','assistant-calculation','calc','worker');
  const hash = (value:string) => createHash('sha256').update(value).digest('hex');
  const receipt = {schema:1, project:'calc',app:'worker',file:hash('Volume.js'),digest:hash(source),
    access:hash(JSON.stringify({dataAccess:aliases})),id:'123456789abcdef0-1',start:Date.now()-3000,end:Date.now()-2000,
    state:'returned',partial:false,calls:[
      {method:'KIOQueryDatas',points:[hash(JSON.stringify(['Supply','Rate']))],state:'returned',code:0},
      {method:'KIOUpdateDatas',points:[hash(JSON.stringify(['Supply','Volume']))],state:'returned',code:-1},
    ]};
  await mkdir(history,{recursive:true});
  await writeFile(join(history,'executions.jsonl'), JSON.stringify(receipt) + '\n');
  const resources = [
    ['io','acq','FanIO',2,9400],['rt','monitor','WestRT',3,9001],['calc','worker','Calc',0,9002],
    ['event','eventApp','Events',3,9003],['alarm','alarmApp','Limits',4,9004],
  ].map(([projectId,appId,appName,projectType,port])=>({
    projectId,appId,appName,projectType,port,tenantId:'plant',canOperate:true,appStatus:'running',appDeployStatus:1,
  }));
  const label = {guid:'target',name:'Flow',prototypeName:'Label',uiModelType:6,readOnly:true,type:'文本'};
  const alarm = {guid:'alarmTab',name:'Warning',prototypeName:'AlarmWindow',dateSource:'Events'};
  const cycle = {linkId:2,enable:true,script:'Flow.setText(String($System.每小时));',intervalMs:2000};
  const page = {guid:'replacement',pageProperty:{name:'Fan'},objects:[label,alarm],linkMng:{linkList:[cycle]}};
  const viewer = {status:true,name:'privateRole',user:['privateUser'],resourceAuthInfo:['originalv']};
  const variable = {name:'每小时',isMap:true,isSub:true,projectDataSourceId:'local',
    dataSourceItem:{appName:'WestRT',tagName:'Volume'}};
  const alarmLink = {name:'FanSource',dm_guid:'rt',dm_name:'PlantRT'};
  const denied = new Set<string>();
  const calls: string[] = [];
  const reader = {
    async identity() {return JSON.stringify(['plant','8']);},
    async allowed(_token:string,ctx:Context) {return !denied.has(ctx.projectId);},
    async require(token:string,ctx:Context) {
      if (!await this.allowed(token,ctx)) throw new HttpError(403,'权限已撤销');
    },
    async call(_token:string,path:string,params?:Record<string,string>) {
      calls.push(path);
      if (path === '/client/getPages') return {message:{Pages:[page.pageProperty]}};
      if (path === '/client/getResource') return {message:[{children:[
        {name:'Fan',children:[{name:'访问权限',id:'replacementv'}]},
      ]}]};
      if (path === '/client/getRoleList') return {message:{roleResourceList:[viewer]}};
      if (path === '/client/batchGetPageFile') return {success:[structuredClone(page)]};
      if (path === '/client/getVariableList') return {message:[{group:{Variables:[structuredClone(variable)]}}]};
      if (path === '/client/getDataSourceList') return {message:[
        {name:'Local',id:'local',dataSourceName:'PlantRT',appName:'WestRT'},
        {name:'Events',id:'events',dataSourceName:'AlarmDS',appName:'Events',type:'AlarmEngineering'},
      ]};
      if (path === '/dataSource/getAllDataSource') return [
        {name:'PlantRT',guid:'rt',type:'KingIOServerLinux',config:{engineeringId:'io',
          getVariableListMethod:'restful',restful_ip:'localhost',restful_port:9400}},
        {name:'AlarmDS',guid:'event',type:'AlarmEngineering',config:{alarmProject:'Limits'}},
      ];
      if (path === '/opscenter/api/v1/opsResourceData') return {
        appResource:structuredClone(resources),nodeProApp:[{nodeId:'edge',appPros:resources.map(({appId})=>({appId}))}],
        nodeResource:[{nodeId:'edge',nodeName:'A站',address:'127.0.0.1',nodeStatus:'running'}],
      };
      if (path === '/collect/variables') return [
        {tagName:'Rate',deviceName:'FanPLC',regAddress:0,accessType:0},
        {tagName:'Volume',deviceName:'FanPLC',regAddress:10,accessType:2},
      ];
      if (path === '/projectGroup') return [{guid:'g'}];
      if (path === '/calculation/project') return [{guid:'calc',name:'风量计算'}];
      if (path === '/calculation/projectJsonData')
        return params?.type === 'periods' ? scripts : params?.type === 'dataAccess' ? aliases : [];
      if (path === '/alarm/allProjects') return [{guid:'alarm',name:'Limits'}];
      if (path === '/alarm/dataSource') return {source:alarmLink};
      if (path === '/alarm/group') return [{groupId:'root'}];
      if (path === '/alarm/tags') return [{ID:'a1',Name:'Rate',groupId:'root',Type:2,DataSourceName:'FanSource',AlarmEnable:true,
        AlarmItem:{ID:'a1',AlarmEnable:true,LimitEnable:true,HiEnable:true,HiLimit:50,LoEnable:false,
          LoLoEnable:false,HiHiEnable:false,LimitAlarmDelayEnable:false,LimitAlarmDeadEnable:false}}];
      throw Error('非预期读取 ' + path);
    },
  };
  const dependencies: Context[] = [];
  const run = (context = selected, question = plan) =>
    nativeUpgrade(reader,'ordinary',context,dep => dependencies.push(dep),question);
  return {reader,run,dependencies,variable,cycle,denied,alarmLink,resources,calls,node,viewer};
}

test('旧页同名导入后先核对访问资源，重新关联仍须实际登录，不返回角色和账号明细', async t => {
  const {run,viewer,calls} = await setup(t);
  const question = '导入替换后原生首页登录提示页面无权限，查一下当前页面访问权限';
  assert.equal(clientRead(question,selected)?.kind,'native-upgrade');
  const before = await run(selected,question);
  assert.match(before.lines.join(''),/未发现启用的角色/);
  assert.doesNotMatch(JSON.stringify(before),/privateRole|privateUser|originalv/);
  viewer.resourceAuthInfo = ['replacementv'];
  const after = await run(selected,question);
  assert.match(after.lines.join(''),/已有启用的角色.*重新登录/);
  assert.doesNotMatch(JSON.stringify(after),/privateRole|privateUser/);
  assert.equal(calls.includes('/opscenter/api/v1/opsResourceData'),false);
  viewer.status = false;
  assert.match((await run(selected,question)).lines.join(''),/未发现启用的角色/);
});

test('由原生标签的保存映射追到源 App、计算输入输出及同源报警，保留权限依赖', async t => {
  const {run, dependencies, calls} = await setup(t);
  const result = await run({...selected,dirty:true});
  const lines = result.lines.join('\n');
  assert.deepEqual(result.tools,['inspect_control_binding','trace_refs','inspect_alarm_rule']);
  assert.match(lines,/未保存改动/);
  assert.match(lines,/Flow.setText ← 每小时 · 刷新间隔 2000 ms/);
  assert.match(lines,/每小时 → Local → WestRT.*Volume.*FanPLC.*地址 10/);
  assert.match(lines,/风量计算.*每时风量.*节点脚本、登记和点连接与保存版一致/);
  assert.match(lines,/读取 · 第 2 行 KIOQueryDatas.*Rate.*地址 0/);
  assert.match(lines,/写回 · 第 3 行 KIOUpdateDatas.*Volume.*地址 10/);
  assert.match(lines,/执行回执.*脚本正常返回/);
  assert.match(lines,/读取 · KIOQueryDatas.*Rate.*返回码 0/);
  assert.match(lines,/写回 · KIOUpdateDatas.*Volume.*返回码 -1/);
  assert.match(lines,/已保存报警词条 · Rate[\s\S]*高报警 · 限值 50/);
  assert.match(lines,/原工程改造和验收步骤/);
  assert.doesNotMatch(lines,/智能客户端|已成功写回/);
  for (const project of ['io','rt','calc','event','alarm'])
    assert.ok(dependencies.some(dep => dep.projectId === project));
  assert.ok(!calls.includes('/calculation/scriptData'));
  const page = await run({...selected,control:undefined},verify);
  assert.match(page.lines.join('\n'),/每时风量/);
  assert.doesNotMatch(page.lines.join('\n'),/原工程改造和验收步骤/);
});

test('已保存版本相同但计算节点实装漂移时，屏蔽旧回执', async t => {
  const {run,node} = await setup(t);
  await writeFile(join(node,'Volume.js'),'module.exports=async()=>{};');
  const lines = (await run(selected,verify)).lines.join('\n');
  assert.match(lines,/节点脚本或登记配置与保存版不同/);
  assert.match(lines,/未取得该脚本的执行回执/);
  assert.doesNotMatch(lines,/123456789abcdef0|返回码 -1/);
});

test('断订阅、同名实例、同名异源报警和撤权都不能成为已核实依据', async t => {
  const {run,variable,resources,denied,alarmLink} = await setup(t);
  variable.isSub=false;
  assert.doesNotMatch((await run()).lines.join('\n'),/FanPLC|每时风量|限值 50/);
  variable.isSub=true;
  alarmLink.dm_guid = 'another';
  assert.doesNotMatch((await run()).lines.join('\n'),/限值 50/);
  alarmLink.dm_guid = 'rt';
  denied.add('calc');
  assert.doesNotMatch((await run()).lines.join('\n'),/风量计算|每时风量|地址 0/);
  denied.clear();
  resources.push({...resources[1],appId:'another'});
  assert.doesNotMatch((await run()).lines.join('\n'),/每时风量|限值 50/);
  resources.pop();
  denied.add('io');
  assert.doesNotMatch((await run()).lines.join('\n'),/FanPLC|每时风量|限值 50/);
  denied.add('hmi');
  await assert.rejects(run(),{status:403});
});

test('取证中页面事件漂移、切账号或撤回上游权限均中断回传', async t => {
  const {run,cycle,reader,denied} = await setup(t);
  const read = reader.call.bind(reader);
  reader.call = async (...args) => {
    if (args[1] === '/alarm/tags') cycle.intervalMs=5000;
    return read(...args);
  };
  await assert.rejects(run(),{status:409});
  reader.call = async (...args) => {
    if (args[1] === '/alarm/tags') denied.add('rt');
    return read(...args);
  };
  await assert.rejects(run(),{status:403});
  denied.clear();
  reader.call = read;
  let identity=0;
  reader.identity=async()=>JSON.stringify(['plant',++identity]);
  await assert.rejects(run(),{status:403});
});
// end
