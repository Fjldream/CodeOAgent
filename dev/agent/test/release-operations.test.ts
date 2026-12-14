// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync,statSync,symlinkSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {idleSeconds,serviceCapacity,watchModelProgress} from '../src/service-capacity.ts';

test('问答有新进展则继续，停滞才中断，正常结束和手动取消不被覆盖',t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  assert.throws(()=>idleSeconds('-1'));
  const controller=new AbortController();
  let sequence=1;
  const stop=watchModelProgress(controller,()=>sequence,idleSeconds('10'));
  t.mock.timers.tick(5000);
  sequence++;
  t.mock.timers.tick(5000);
  assert.equal(controller.signal.aborted,false);
  t.mock.timers.tick(10000);
  assert.equal(controller.signal.reason.status,504);
  stop();
  const other=new AbortController();
  watchModelProgress(other,()=>0,10)();
  t.mock.timers.tick(20000);
  assert.equal(other.signal.aborted,false);
  watchModelProgress(other,()=>1,5);
  other.abort('user');
  t.mock.timers.tick(5000);
  assert.equal(other.signal.reason,'user');
});
import {DatabaseSync} from 'node:sqlite';
import {offlineData} from '../ops/offline-data.mjs';

test('整目录冷备及恢复保留映射和对话，拒绝占用、覆盖、链接和篡改', t=>{
  const base=fixture(t), home=join(base,'service'), backup=join(base,'snapshot'), restored=join(base,'restored');
  mkdirSync(home);
  const db=new DatabaseSync(join(home,'assistant.sqlite'));
  db.exec("CREATE TABLE runs(status TEXT); INSERT INTO runs VALUES('done')");
  db.close();
  mkdirSync(join(home,'sessions'));
  writeFileSync(join(home,'sessions','mapping'),'synthetic');
  writeFileSync(join(home,'drain'),'');
  const lock = new DatabaseSync(join(home,'service-lock.sqlite'));
  lock.exec('BEGIN EXCLUSIVE');
  assert.throws(()=>offlineData('backup',home,backup),/locked/);
  lock.close();
  assert.equal(offlineData('backup',home,backup).verified,true);
  assert.throws(()=>offlineData('restore',backup,home),{code:'EEXIST'});
  assert.ok(offlineData('restore',backup,restored).verified);
  assert.equal(readFileSync(join(restored,'sessions','mapping'),'utf8'),'synthetic');
  assert.throws(()=>statSync(join(restored,'drain')),{code:'ENOENT'});
  writeFileSync(join(backup,'data','sessions','mapping'),'changed');
  assert.throws(()=>offlineData('restore',backup,join(base,'new')),/清单/);
  symlinkSync(restored,join(home,'alias'),'dir');
  assert.throws(()=>offlineData('backup',home,join(base,'unsafe')),/链接/);
});
import {extensionConfig} from '../ops/prepare-release.mjs';

test('站点扩展限定 HTTPS 来源、端口和消息能力，拒绝通配符与隐式来源',()=>{
  for (const url of ['http://site.example','https://*','https://*.example','https://a@b','https://test:0',
    'https://test/abc','https://test/?name=a','https://test/#hash','https://127.1','https://test:8080/path'])
    assert.throws(()=>extensionConfig(url));
  const {sites,manifest}=extensionConfig('https://KF.example:8443/');
  assert.deepEqual(sites,[{origin:'https://kf.example:8443',native:false}]);
  assert.deepEqual(manifest.externally_connectable.matches,['https://kf.example/*']);
  assert.equal(extensionConfig('https://kf.example',true).sites[0].native,true);
});
import {calculationRoot,recentCalculationFault,installedCalculationStatus} from '../src/calc-script-files.ts';

function fixture(t:import('node:test').TestContext) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(),'kf-assistant-ops-')));
  const original = {...process.env};
  t.after(()=>{
    rmSync(dir,{recursive:true,force:true});
    for (const key of ['KF_AGENT_CALC_NODES','KF_AGENT_CALC_DIAGNOSTICS']) {
      if (original[key] === undefined) delete process.env[key]; else process.env[key] = original[key];
    }
  });
  return dir;
}

test('模型任务入口共享并发、排空和耗时统计，重复释放不计数',t=>{
  const dir = fixture(t);
  assert.throws(()=>serviceCapacity(dir,'0'));
  const capacity = serviceCapacity(dir,'2');
  const first=capacity.acquire(), second=capacity.acquire();
  assert.throws(()=>capacity.acquire(),{status:429});
  first(true);
  first(false);
  writeFileSync(join(dir,'drain'),'');
  assert.throws(()=>capacity.acquire(),{status:503});
  assert.equal(capacity.snapshot().active,1);
  second(false);
  const file = join(dir,'service-status.json');
  const {completed,failed,active,draining,rejected,sampleCount,p95Ms} = JSON.parse(readFileSync(file,'utf8'));
  assert.deepEqual([completed,failed,active,draining,rejected,sampleCount],[1,1,0,true,1,2]);
  assert.ok(p95Ms>=0);
  assert.equal(statSync(file).mode & 0o777,0o600);
});

test('不同节点独立取证，拒绝相同挂载路径与错配目录，核对实际调度配置',async t=>{
  const dir = fixture(t);
  const other = join(dir,'second');
  mkdirSync(other);
  process.env.KF_AGENT_CALC_NODES=JSON.stringify({A:dir,B:other,C:join(dir,'offline')});
  assert.equal(calculationRoot('A'),dir);
  assert.equal(calculationRoot('B'),other);
  assert.equal(calculationRoot('C'),undefined);
  const project = join(dir,'kingcalculation','project','app','project');
  mkdirSync(join(project,'Common'),{recursive:true});
  const row = {GUID:'script',file:'main.js',interval:60};
  const compare = (node:string,interval:number)=>installedCalculationStatus('project','app',node,'main.js',
    createHash('sha256').update('test').digest('hex'),{host:'periods',row:{...row,interval},uses:[],aliases:[],dictionary:[]});
  writeFileSync(join(project,'main.js'),'test');
  writeFileSync(join(project,'Common','period.json'),JSON.stringify({periods:[row]}));
  writeFileSync(join(project,'Common','dataAccess.json'),'{"dataAccess":[]}');
  assert.equal(await compare('A',60),'same');
  assert.equal(await compare('A',30),'different');
  assert.equal(await compare('B',60),'unknown');
  symlinkSync(dir,join(other,'alias'),'dir');
  process.env.KF_AGENT_CALC_NODES=JSON.stringify({A:dir,B:join(other,'alias')});
  assert.equal(calculationRoot('A'),undefined);
  process.env.KF_AGENT_CALC_NODES='invalid';
  assert.equal(calculationRoot('A'),undefined);
});

test('计算日志只显示目标脚本的异常时间和数值返回码，不暴露消息、路径或相邻应用',async t=>{
  const dir = fixture(t);
  const now = new Date(2026,11,12,14,0).getTime();
  const stamp = new Date(now-1000).toISOString();
  process.env.KF_AGENT_CALC_NODES=JSON.stringify({A:dir});
  const folder = join(dir,'logs','模拟站','log');
  mkdirSync(folder,{recursive:true});
  const fault = {scriptName:'Pressure',scriptType:'周期',occurTime:stamp,
    errorStack:'private/kingcalculation/project/app/project/main.js:13',errorMessage:'sensitive write code -1'};
  const prefix = '2026-12-12 13:59:59.000 error 周期[Pressure] 执行异常 ';
  writeFileSync(join(folder,'system.2026-12-12.log'),prefix+JSON.stringify(fault)+' \r\n'+prefix+
    JSON.stringify({...fault,errorStack:'other',errorMessage:'write code -2'})+'\n'+prefix+'{bad}');
  const target = {appId:'app',projectId:'project',nodeId:'A',appName:'模拟站',file:'main.js',script:'Pressure'};
  process.env.KF_AGENT_CALC_DIAGNOSTICS='false';
  assert.equal(await recentCalculationFault(target,now),undefined);
  process.env.KF_AGENT_CALC_DIAGNOSTICS='true';
  assert.deepEqual(await recentCalculationFault(target,now),{stage:'执行',at:stamp,writeCode:'-1'});
  for(const change of [{appId:'other'},{appName:'../'},{script:'other'},{nodeId:'B'},{projectId:'X'}])
    assert.equal(await recentCalculationFault({...target,...change},now),undefined);
  assert.equal(await recentCalculationFault(target,now-10000),undefined);
});
// end
