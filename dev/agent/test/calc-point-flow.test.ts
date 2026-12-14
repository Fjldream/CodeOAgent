// modified by jinlong.feng at 2026-12-12 计算脚本读写追踪与运行核对
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { calculationPointUses } from '../src/calc-point-flow.ts';
import { savedCalculationModule } from '../src/calc-script-files.ts';
import { traceSmartClient } from '../src/smart-client-trace.ts';
import { inspectSmartClientRuntime } from '../src/smart-client-runtime.ts';
import { HttpError, type Context } from '../src/shared.ts';

test('宿主语法按作用域还原同步与异步读写、全局词典，保留真实调用行', () => {
  const dictionary = [{name:'Flow',type:'IO_Number',dataSourceName:'Feed',TagName:'F1'}];
  const body = [
    'module.exports = async function(InParam) {',
    'const a="Feed", b=a, input="P1", result="F2";',
    'const points=[input, "P2"];',
    'await global.KIOQueryDatas(b,points,[]);',
    'const values=[{N:result,V:0}];',
    'AsynKIOUpdateDatas(a,values,()=>{});',
    'AsynKSQueryDatas("SS",["SSin"],()=>{});',
    'KSUpdateDatas("SS",[{N:"SSout",V:false}],[]);',
    'const v=global.Flow; Flow=0;',
    'function f(Flow,KIOQueryDatas){ KIOQueryDatas("Feed",["wrong"],[]); return Flow; }',
    '};',
  ].join('\n');
  const facts = calculationPointUses(body,dictionary);
  assert.deepEqual(facts.gaps,[]);
  assert.deepEqual(facts.uses.map(use=>[use.alias,use.tag,use.direction,use.line]),[
    ['Feed','P1','read',4],['Feed','P2','read',4],['Feed','F2','write',6],
    ['SS','SSin','read',7],['SS','SSout','write',8],['Feed','F1','read',9],['Feed','F1','local',9],
  ]);
});

test('注释、字符串、别名遮蔽、可变点集合和动态键不能充当确定的读写', () => {
  const code = [
    'const tag="unknown"; // KIOUpdateDatas("A",[{N:"bad"}],[])',
    'const desc="KIOQueryDatas"; const list=["bad"]; list[0]=getTag();',
    'KIOQueryDatas("A",list,[]);',
    'KIOUpdateDatas("A",[{N:tag,...other},{[key]:tag},{N:"first",N:"second"}],[]);',
    'function shadow(global){ global.KIOUpdateDatas("A",[{N:tag,V:5}],[]); }',
    'other.KIOQueryDatas("A",[tag],[]);',
    'const v={N:"x",V:1}; v.N=dynamic(); KIOUpdateDatas("A",[v],[]);',
  ].join('\n');
  const facts = calculationPointUses(code);
  assert.deepEqual(facts.uses,[]);
  assert.ok(facts.gaps.length);
  assert.deepEqual(calculationPointUses('KIOQueryDatas("A",["X"],[]); KIOQueryDatas=replacement;').uses,[]);
  assert.ok(calculationPointUses('const =' ).gaps.length);
});

const saved = [
  'module.exports = async function()',
  '{',
  '  const alias="Feed", input="X", output="Y";',
  '  const rows=[];',
  '  await KIOQueryDatas(alias,[input],rows);',
  '  await KIOUpdateDatas("Back",[{N:output,V:rows[0].V*2}],[]);',
  '};',
].join('\n');

async function setup(t: test.TestContext) {
  const root = await mkdtemp(join(tmpdir(),'kf-calc-trace-'));
  const former = {...process.env};
  process.env.KF_AGENT_CENTER_SDB = join(root,'center');
  process.env.KF_AGENT_CALC_NODE_SDB = join(root,'node');
  process.env.KF_AGENT_CALC_NODE_ID = 'edge';
  t.after(async () => {
    for (const key of ['KF_AGENT_CENTER_SDB','KF_AGENT_CALC_NODE_SDB','KF_AGENT_CALC_NODE_ID']) {
      if (former[key] === undefined) delete process.env[key];
      else process.env[key] = former[key];
    }
    await rm(root,{force:true,recursive:true});
  });
  const center = join(root,'center','plant','kingcalculation','calc','project');
  const node = join(root,'node','kingcalculation','calc','worker','project');
  await mkdir(center,{recursive:true});
  await mkdir(join(node,'Common'),{recursive:true});
  const script = {GUID:'logic',name:'双倍',file:'周期_双倍.js',whetherenable:'是'};
  const scripts = [script,{GUID:'disabled',name:'停用',file:'停用.js',whetherenable:'否'},
    {GUID:'noise',name:'注释',file:'注释.js'}];
  await writeFile(join(center,script.file),saved);
  await writeFile(join(center,'注释.js'),'// X Y\nconst tag="X";');
  await writeFile(join(node,script.file),saved);
  await writeFile(join(node,'Common/period.json'),JSON.stringify({periods:scripts}));
  const aliases = [{name:'Feed',connectName:'input',type:'KingIOServerLinux',serverName:'Raw'},
    {name:'Back',connectName:'result',type:'KingIOServerLinux',serverName:'Scaled'}];
  await writeFile(join(node,'Common/dataAccess.json'),JSON.stringify({dataAccess:aliases}));
  const context: Context = {kind:'smart-client',projectId:'ui',dirty:false,object:'',smartClient:{file:'src/App.vue',revision:'current'}};
  const draft = {projectId:'ui',kind:'kf-ai-client',revision:'current',
    files:{'src/App.vue':'<script setup>import {usePoint} from "@kf/client"; const shown=usePoint("显示值");</script>'},
    bindings:{dataSources:[
      {projectId:'raw',appId:'in',source:'Raw',point:{ref:'feed'}},
      {projectId:'scaled',appId:'out',source:'Scaled',point:{ref:'back'}},
    ],variables:[
      {projectId:'raw',appId:'in',sourceId:'feed',tag:'X',alias:'原值'},
      {projectId:'scaled',appId:'out',sourceId:'back',tag:'Y',alias:'显示值'},
    ]}};
  const apps = [['ui','target','Screen',7,9000],['raw','in','Raw',3,9100],['scaled','out','Scaled',3,9200],
    ['io','plc','Edge',2,9400],['calc','worker','Calc',0,9500]].map(([projectId,appId,appName,projectType,port])=>({
      projectId,appId,appName,projectType,port,tenantId:'plant',canOperate:true,appStatus:'running',appDeployStatus:1,projectVersion:'v',
    }));
  const inventory = {appResource:apps,nodeResource:[{nodeId:'edge',address:'127.0.0.1',nodeStatus:'running',nodeName:'边缘节点'}],
    nodeProApp:[{nodeId:'edge',appPros:apps.map(row=>({appId:row.appId}))}]};
  const denied = new Set<string>();
  const reader = {
    async identity(){return JSON.stringify(['plant','13']);},
    async allowed(_token:string,ctx:Context){return !denied.has(ctx.projectId);},
    async require(token:string,ctx:Context){if (!await this.allowed(token,ctx)) throw new HttpError(403,'已撤权');},
    async call(_token:string,path:string,query?:Record<string,string>) {
      if (path==='/ai-client/projects/ui') return structuredClone(draft);
      if (path==='/ai-client/projects/ui/version-status') return {projectId:'ui',revision:'current',release:{releaseId:'v',revision:'current'}};
      if (path==='/opscenter/api/v1/opsResourceData') return structuredClone(inventory);
      if (path==='/projectGroup') return [{guid:'g'}];
      if (path==='/calculation/project') return [{guid:'calc',name:'换算'}];
      if (path==='/calculation/projectJsonData') return query?.type==='periods' ? scripts : query?.type==='dataAccess' ? aliases : [];
      if (path==='/dataSource/getAllDataSource') return aliases.map((alias,i)=>({guid:i?'scaled':'raw',name:alias.connectName,
        type:alias.type,config:{engineeringId:'io',getVariableListMethod:'restful',restful_port:9400,restful_ip:'localhost'}}));
      if (path==='/collect/variables') return [{tagName:'X',deviceName:'Meter',regAddress:0},{tagName:'Y',deviceName:'Meter',regAddress:20}];
      throw Error('意外调用 '+path);
    },
  };
  const sourceTime = new Date().toISOString();
  const observation = {accountId:'13',at:Date.now(),projectId:'ui',appId:'target',nodeId:'edge',origin:'http://127.0.0.1:9000',releaseId:'v',
    snapshot:{mode:'kf',projectId:'ui',appId:'target',releaseId:'v',variables:[
      {alias:'原值',value:0,sourceTime,quality:192},{alias:'显示值',value:0,sourceTime,quality:192}]}};
  const runtime = async () => (await inspectSmartClientRuntime(reader,'actor',context,undefined,observation)).lines.join('\n');
  return {center,node,context,reader,denied,observation,runtime,script,apps,draft};
}

test('只选结果点也能追到另一数据源的输入、脚本调用行和实装文件，关联同一运行快照', async t => {
  const {reader,context,denied,runtime,observation,node,script} = await setup(t);
  const trace = await traceSmartClient(reader,'actor',context);
  assert.equal(trace.flows.length,1);
  assert.deepEqual(trace.flows[0].uses.map(point=>[point.appId,point.direction,point.tag,point.address]),
    [['in','read','X','0'],['out','write','Y','20']]);
  assert.match(trace.lines.join('\n'),/双倍.*第 6 行写回此点/);
  const result = await runtime();
  assert.match(result,/节点脚本、登记和点连接与保存版一致/);
  assert.match(result,/读取 · 第 5 行 KIOQueryDatas.*原值，值 0/);
  assert.match(result,/写回 · 第 6 行 KIOUpdateDatas.*显示值，值 0/);
  assert.match(result,/有效读数/);
  observation.snapshot.variables[0].quality=0;
  assert.doesNotMatch(await runtime(),/有效读数/);
  observation.snapshot.variables[0].quality=192;
  observation.snapshot.variables[0].sourceTime='2001-01-01T00:00:00Z';
  assert.match(await runtime(),/源时间待核对/);
  observation.snapshot.variables.pop();
  assert.match(await runtime(),/运行快照缺少此点/);
  await writeFile(join(node,script.file),saved+'// drift');
  const drift = await runtime();
  assert.match(drift,/节点脚本或登记配置与保存版不同/);
  assert.doesNotMatch(drift,/写回 · 第 6 行/);
  denied.add('raw');
  const hidden = await traceSmartClient(reader,'actor',context);
  assert.doesNotMatch(hidden.lines.join('\n'),/Feed|Raw|原值/);
  denied.add('calc');
  assert.doesNotMatch((await traceSmartClient(reader,'actor',context)).lines.join('\n'),/双倍|KIOUpdate/);
});

test('目录穿越、符号链接、同名连接漂移和错误实装版本不能产生计算验证', async t => {
  const {center,node,observation,runtime,script} = await setup(t);
  await symlink(join(center,script.file),join(center,'redirect.js'));
  for (const file of ['../project/'+script.file,'redirect.js','Common/dataAccess.json'])
    assert.equal(await savedCalculationModule('plant','calc',file),undefined);
  assert.equal(await savedCalculationModule('..','calc',script.file),undefined);
  await writeFile(join(node,'Common/dataAccess.json'),JSON.stringify({dataAccess:[]}));
  assert.match(await runtime(),/节点脚本或登记配置与保存版不同/);
  observation.releaseId=observation.snapshot.releaseId='previous';
  assert.doesNotMatch(await runtime(),/计算核对 · 换算|有效读数/);
});

test('页面只调用请求式脚本时，按实际来源和函数名追到输入及结果点', async t => {
  const {reader,context,draft,node,runtime,script} = await setup(t);
  draft.files['src/App.vue'] = '<script setup>import {callCalculation} from "@kf/client"; callCalculation("Calc","scale",{});</script>';
  const method = {...script,GUID:'request',functionName:'scale'};
  const original = reader.call;
  const sources = [...draft.bindings.dataSources,{projectId:'calc',appId:'worker',source:'Calc',calculation:{ref:'calc-api'}}];
  reader.call = async (token,path,query) => {
    if (path === '/ai-client/projects/ui')
      return {...draft,bindings:{...draft.bindings,dataSources:sources}};
    if (path === '/calculation/projectJsonData' && query?.type === 'periods') return [];
    if (path === '/calculation/projectJsonData' && query?.type === 'APIs') return [method];
    return original(token,path,query);
  };
  await writeFile(join(node,'Common/RESTfulAPI.json'),JSON.stringify({APIs:[method]}));
  const report = await traceSmartClient(reader,'actor',context);
  assert.deepEqual(report.flows.map(flow => [flow.host,flow.script,flow.installed]),[['请求式脚本','scale','same']]);
  assert.deepEqual(report.flows[0].uses.map(use=>[use.direction,use.tag]),[['read','X'],['write','Y']]);
  assert.match(await runtime(),/有效读数/);
  method.whetherenable='否';
  assert.equal((await traceSmartClient(reader,'actor',context)).flows.length,0);
});

test('条件事件按进入、存在、离开分别列出，不把其他阶段的写入拼成完整输入输出', async t => {
  const {center,node,reader,context,runtime} = await setup(t);
  const event = {GUID:'event',name:'切换',in:'进入.js',exist:'存在.js',out:'离开.js',whetherenable:'是'};
  const original = reader.call;
  reader.call = async (token,path,query) => {
    if (path === '/calculation/projectJsonData' && query?.type === 'periods') return [];
    if (path === '/calculation/projectJsonData' && query?.type === 'conditions') return [event];
    return original(token,path,query);
  };
  await writeFile(join(node,'Common/condition.json'),JSON.stringify({conditions:[event]}));
  for (const directory of [center,node]) {
    await writeFile(join(directory,event.in),'KIOQueryDatas("Back",["Y"],[]);');
    await writeFile(join(directory,event.exist),'KIOQueryDatas("Feed",["X"],[]);');
    await writeFile(join(directory,event.out),'KIOUpdateDatas("Back",[{N:"Y",V:false}],[]);');
  }
  const trace = await traceSmartClient(reader,'actor',context);
  assert.deepEqual(trace.flows.map(flow => [flow.script,flow.installed,flow.uses[0].direction]),
    [['切换 / 进入','same','read'],['切换 / 离开','same','write']]);
  assert.doesNotMatch(await runtime(),/有效读数/);
});
// end
