// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import assert from 'node:assert/strict';
import test from 'node:test';
import {historyDriver,historyRange,historyRecords,nativeHistoryRequest} from '../center/history.mjs';
import {createVariableDirectory} from '../center/project-variables.mjs';
import {variableUsage} from '../../../devFront/src/ai-client/variable-usage.js';
import {receiveHistory} from '../center/history-bridge.js';
import {createStore} from '../src/project-store.mjs';
import {createDevelopment} from '../src/services.mjs';
import {listen} from '../src/http.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const range = historyRange('2026-12-02T10:00:00+08:00','2026-12-02T10:01:00+08:00');
const archive = {type:'KingSCADA4.0',config:{dataType:['实时','历史']}};
const sample = (T,V,Q = 192) => ({N:'P01',records:{T,V,Q}});

test('原始记录按时间排序，保留零值、质量、同刻记录和毫秒；范围外不连线',() => {
  const points = historyRecords({errorCode:0,data:[[sample('2026-12-02 10:00:01.001',null,0),sample('2026-12-02 10:00:00','0')],
    [sample('2026-12-02 10:00:01.001','3'),sample('2026-12-02 10:01:00',4),sample('2026-12-02 09:59:55',22)]]},'P01',range,'v2');
  assert.deepEqual(points.map(p=>[p.value,p.quality]),[[0,192],[null,0],[3,192],[4,192]]);
  assert.equal(points[1].time,'2026-12-02T02:00:01.001Z');
  assert.deepEqual(historyRecords({errorCode:0,data:[]},'P01',range,'v2'),[]);
  for (const row of [sample('bad',4),{N:'P02',records:{}},{N:'P01'}])
    assert.throws(()=>historyRecords({errorCode:0,data:[row]},'P01',range,'v2'),{status:502});
  assert.throws(()=>historyRange('2026-12-02T10:00:00',range.end),{status:400});
  assert.throws(()=>historyRange(range.end,range.start),{status:400});
  assert.throws(()=>historyRecords({errorCode:0,data:Array(20001).fill(null)},'P01',range,'v2'),{status:413});
});
test('KingHistorian 原始值、版本和质量过滤按驱动约定，历史与实时权限分开',() => {
  const raw = {TagName:'P01',TimeStamp:'2026-12-02 10:00:00',DataValue:0,QualityStamp:'Good'};
  assert.equal(historyDriver({type:'KingHistorian4.0_Linux'}),'kh4');
  assert.equal(historyDriver({type:'工业数据源_网络模式',config:{newWorkDateType:'KingIOServerLinux',dataType:['1']}}),null);
  assert.equal(historyDriver(archive),'v2');
  assert.deepEqual(nativeHistoryRequest('kh4','P01',range).body,{tag:['P01'],start:'2026-12-02 10:00:00.000',end:'2026-12-02 10:01:00.000',dataVersion:0,filter:'',quality:0});
  for (const reply of [{errorCode:0,data:[raw]},{errorCode:0,system:true,data:{P01:[raw]}}])
    assert.deepEqual(historyRecords(reply,'P01',range,'kh4'),[{time:range.start,value:0,quality:'Good'}]);
});
test('仅用当前普通账号授权的绑定及工程数据源名，拒绝请求中的其他点和端口',async () => {
  let granted = true;
  const app={canOperate:true,appName:'历史实例',appId:'app',projectId:'p',projectType:3,port:8888};
  const directory=createVariableDirectory({nodeId:'node',nodeAddress:'host'},async (_token,path) => {
    if (path.includes('opsResource')) return {nodeResource:[{nodeId:'node',address:'host'}],nodeProApp:[{nodeId:'node',appPros:[app]}],appResource:[app]};
    if (path.includes('getAllData')) return [{...archive,guid:'p',name:'历史源'}];
    if (path.includes('permissions')) return {items:[{projectId:'p',projectType:3,hasProjectPermission:granted}]};
    return [{TagName:'P01',DataType:2}];
  },async (url,req) => {
    assert.equal(url,'http://127.0.0.1:8888/api/v2/historydata');assert.deepEqual(JSON.parse(req.body).tagNames,['P01']);
    assert.equal(req.headers.Authorization,'Bearer ordinary');assert.equal(decodeURIComponent(req.headers.datasourcename),'历史源');
    return Response.json({errorCode:0,data:[sample('2026-12-02 10:00:00','7')]});
  });
  const actor={token:'ordinary'},[source]=await directory.directory(actor),[p]=await directory.directory(actor,source.id);
  const variables=await directory.resolve(actor,[{...p,alias:'出口压力'}]);
  const params={alias:'出口压力',...range,port:1234,tag:'other'};
  assert.equal((await directory.history(actor,{variables},params)).points[0].value,7);
  await assert.rejects(directory.history(actor,{variables},{...params,alias:'other'}),{status:404});
  granted=false;await assert.rejects(directory.history(actor,{variables},params),{status:403});
});
test('换版时丢弃正在读取的草稿或运行结果，回退使用安装目录的原绑定',async t => {
  const directory=await mkdtemp(join(tmpdir(),'kf-history-'));
  const store=createStore(directory),actor={tenant:'tenant',userId:'owner'};
  const refs=tag=>({schema:2,pressure:null,alarm:null,variables:[{alias:'压力',tag}]});
  store.create('tenant','test','测试',refs('A'),'default','owner',2);
  const first=store.open('tenant','test');
  const save=tag=>store.save('tenant','test',store.open('tenant','test').revision,{bindings:refs(tag)});
  save('B');
  const second=store.open('tenant','test');
  let active={deployment:{releaseId:'RA',commandId:'ca'},directory:first.draftPath};
  let intervene;
  const server=createDevelopment({store,node:{read:()=>active},authorize:async()=>actor,
    center:{serveShell:()=>false,bindingCatalog:{history:async (_actor,bindings) => {
      intervene?.();return {observed:bindings.variables[0].tag};
    }}}});
  const base=await listen(server,0)+'/api/ai-client/projects/test/';
  t.after(async()=>{await new Promise(r=>server.close(r));await rm(directory,{force:true,recursive:true});});
  const post=(action,revision)=>fetch(base+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,alias:'压力',...range})});
  assert.equal((await (await post('draft-history',second.revision)).json()).observed,'B');
  assert.equal((await (await post('history','RA')).json()).observed,'A');
  assert.equal((await post('history','RB')).status,409);
  intervene=()=>{active={...active,deployment:{releaseId:'RA',commandId:'ca2'}};};
  assert.equal((await post('history','RA')).status,409);
  intervene=()=>save('C');assert.equal((await post('draft-history',second.revision)).status,409);
});
test('历史 SDK 引用加入变量维护，跨窗口请求被忽略',async () => {
  const files={'src/A.vue':'<script setup>import {queryHistory as q} from "@kf/client"; q("压力",a,b)</script><template/>',
    'src/B.js':'import * as sdk from "@kf/client";sdk.queryHistory("压力",a,b)'};
  assert.equal(variableUsage(files,'压力').filter(row=>row.lines.length).length,2);
  const frame={contentWindow:{}},calls=[];
  const result={alias:'X',revision:'1',appId:'p'};
  const handler=receiveHistory(()=>({frame,revision:'1',appId:'p',read:()=>{calls.push(1);return result;}}));
  const reply=[],event={data:{channel:'kf-variable-history',...result,...range},ports:[{postMessage:v=>reply.push(v),close(){}}]};
  await handler({...event,source:{}});assert.equal(calls.length,0);
  await handler({...event,source:frame.contentWindow});assert.deepEqual(reply,[{result}]);
});
// end

// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
test('沙箱趋势保留不均匀时间间隔、坏质量断点和孤点，空范围清除旧曲线', {
  skip:process.env.KF_AI_CHROME ? false : '需要 KF_AI_CHROME',
}, async t => {
  const {execFileSync} = await import('node:child_process');
  const {createRequire} = await import('node:module');
  const {fileURLToPath} = await import('node:url');
  const folder=await mkdtemp(join(tmpdir(),'kf-chart-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const compiler=join(folder,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const {buildPreviewDocument}=createRequire(import.meta.url)(compiler);
  const files={'src/main.js':"import {createApp} from 'vue'; import App from './App.vue'; createApp(App).mount('#app')",
    'src/App.vue':`<script setup>
      import {ref} from 'vue'
      import {HistoryTrend,queryHistory} from '@kf/client'
      const series = ref(null)
      async function load(){series.value=await queryHistory('压力',new Date('2026-12-02T02:00:00Z'),new Date('2026-12-02T02:01:00Z'))}
      </script><template><button @click="load">查询</button><HistoryTrend :series="series"/></template>`};
  const {html,issues}=buildPreviewDocument(files,1,{schema:2},{mode:'kf',appId:'test',releaseId:'revision'});
  assert.deepEqual(issues,[]);
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('http://kf-history.test/',route=>route.fulfill({
    contentType:'text/html',body:'<!doctype html><iframe sandbox="allow-scripts"></iframe>',
  }));
  await page.goto('http://kf-history.test/');
  const records=[sample('2026-12-02 10:00:00',0),sample('2026-12-02 10:00:20',2),
    sample('2026-12-02 10:00:30',0,0),sample('2026-12-02 10:01:00',1)];
  const points=historyRecords({errorCode:0,data:records},'P01',range,'v2');
  await page.evaluate(({html,points})=>{
    window.addEventListener('message',e=>{
      if(e.data?.channel!=='kf-variable-history')return;
      const {alias,start,end}=e.data;
      e.ports[0].postMessage({result:{alias,start,end,points}}); points=[];
    });
    document.querySelector('iframe').srcdoc=html;
  },{html,points});
  const frame=page.frameLocator('iframe');
  await frame.getByRole('button',{name:'查询'}).click();
  const figure=frame.getByRole('img',{name:'压力'}); await figure.waitFor();
  const [x0,y0,x1,y1]=(await figure.locator('path').getAttribute('d')).match(/[\d.]+/g).map(Number);
  const last=Number(await figure.locator('circle').getAttribute('cx'));
  assert(y1<y0);assert(Math.abs((x1-x0)/(last-x0)-1/3)<1e-8);
  await frame.getByRole('button',{name:'查询'}).click();
  await frame.getByText('此时段没有历史记录。').waitFor(); assert.equal(await figure.count(),0);
});
// end
