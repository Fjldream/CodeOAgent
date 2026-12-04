// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../../../..'),base=root+'/dev/ai-client', rel=f=>require('node:url').pathToFileURL(path.resolve(f)).href;
const {chromium}=require('node:module').createRequire(root+'/agent-app/package.json')('@playwright/test');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'kf-manual-pg-'));
const {realpathSync}=fs;
const socketDir=realpathSync(directory);
const pgData=path.join(directory,'cluster');
const pgBin=process.env.KF_TEST_PG_BIN;
if (!pgBin || !process.env.KF_AI_CHROME) throw Error('需要 KF_TEST_PG_BIN 和 KF_AI_CHROME');
const compile=path.join(directory,'compiler.cjs');
execFileSync(process.execPath,[base+'/center/prepare-compiler.mjs',compile]);
const {buildPreviewDocument}=require(compile);
const {Pool}=require(root+'/KingFusion3.6_Node/node_modules/pg');
const pool=new Pool({host:socketDir,port:55439,database:'postgres',user:'kf_manual',max:2});
const {readTable,changeRow}=require(base+'/connector/public-read-table.cjs');
class DatasourcePG {getConnStatus(){return true} connectionHandle=pool;}
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+s.address().port)));
const send=(res,v)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(v))};
const read=async req=>{const parts=[];for await(const b of req)parts.push(b);return JSON.parse(Buffer.concat(parts))};
(async()=>{
let started=false;
try {
execFileSync(path.join(pgBin,'initdb'),['-D',pgData,'-U','kf_manual','-A','trust','--no-locale','--encoding=UTF8'],{stdio:'pipe'});
execFileSync(path.join(pgBin,'pg_ctl'),['-D',pgData,'-l',path.join(directory,'postgres.log'),'-o',"-k '"+socketDir+"' -p 55439 -c listen_addresses=''",'-w','start'],{stdio:'pipe'});started=true;
await pool.query('CREATE TABLE maintenance(device text,hours integer,note text)');await pool.query('INSERT INTO maintenance VALUES($1,$2,$3)', ['P-01',0,null]);
await pool.query('CREATE TABLE device_meta(device text, kind text)');
await pool.query('INSERT INTO device_meta VALUES($1,$2)',['P-01','unit']);
const joinResult=await readTable(new DatasourcePG(),'SELECT m.device AS device, SUM(m.hours) AS total FROM maintenance AS m LEFT JOIN device_meta AS d ON d.device = m.device WHERE d.kind = ? GROUP BY m.device',['unit']);
assert.deepEqual(joinResult.rows,[{device:'P-01',total:'0'}]);
await changeRow(new DatasourcePG(),{action:'insert',table:'maintenance',values:{device:'TEMP',hours:0}});
await assert.rejects(changeRow(new DatasourcePG(),{action:'update',table:'maintenance',values:{hours:7},where:{hours:0}}));
assert.equal((await pool.query('SELECT COUNT(*) AS count FROM maintenance WHERE hours=0')).rows[0].count,'2');
await changeRow(new DatasourcePG(),{action:'delete',table:'maintenance',where:{device:'TEMP'}});
const sources=[],pageErrors=[],evidence={database:'PostgreSQL 16, native pg.Pool via private Unix socket',hosts:{}};
const sql=http.createServer(async(req,res)=>{try{const p=await read(req);
if(req.url==='/api/v1/client/row-change') return send(res,{errorCode:0,data:await changeRow(new DatasourcePG(),p.args)});
assert.equal(req.url,'/api/v1/client/table-query');
send(res,{errorCode:0,data:await readTable(new DatasourcePG(),p.sql,p.params)});}catch(e){send(res,{errorCode:-1,message:e.message})}});
const kc=http.createServer(async(req,res)=>{const p=await read(req);assert.equal(req.url,'/estimate');send(res,{amount:0,device:p.InParam.device})});
let browser;
try {
const sqlUrl=await listen(sql), kcUrl=await listen(kc);
const defs=[['sql','维修台账',sqlUrl],['calculation','维修计算',kcUrl]];
for(const [kind,name,url] of defs)sources.push({kind,name,appId:kind,projectId:'project-'+kind,projectType:kind==='sql'?3:0,driver:kind,
  source:name,appName:name,dataSourceName:name,sourceId:'id-'+kind,ref:'id-'+kind,address:'127.0.0.1',port:Number(new URL(url).port),scripts:['estimate']});
const bindings={schema:2,pressure:null,alarm:null,variables:[],dataSources:sources.map(s=>({appId:s.appId,projectId:s.projectId,source:s.name,[s.kind]:{ref:s.ref}}))};
const projectId='manual-device', releaseId='manual-v1';
const snapshot={appId:projectId,releaseId,mode:'kf',name:'手写验收',variables:{设备温度:{value:0,quality:192,unit:'℃',sourceTime:'2026-12-03T07:00:00.000Z'}}};
const files={'src/main.js':fs.readFileSync(base+'/blank/src/main.js','utf8')};
for(const f of ['App.vue','MaintenancePage.vue','AlarmText.vue'])files['src/'+f]=fs.readFileSync(base+'/test/fixtures/manual-device/'+f,'utf8');
const compiled=buildPreviewDocument(files,releaseId,bindings,snapshot);assert.deepEqual(compiled.issues,[]);
const {createInstanceHost}=await import(rel(base+'/runtime/host.mjs'));
const {runtimeData}=await import(rel(base+'/runtime/data.mjs'));
const {createDevelopment}=await import(rel(base+'/src/services.mjs'));
const {createStore}=await import(rel(base+'/src/project-store.mjs'));
const {operationTarget,invokeSource}=await import(rel(base+'/src/public-operation.mjs'));
const {createBindingCatalog}=await import(rel(base+'/center/binding-catalog.mjs'));
const store=createStore(path.join(directory,'store'));
store.create('test',projectId,'手写验收',bindings,'default','writer',2);
const rev=store.open('test',projectId).revision;
const actor={userId:'writer',tenant:'test',token:'ordinary'};
const discovery=async(token,name)=>({unProxyedURL:name===sources[0].name?sqlUrl:kcUrl});
const data=runtimeData({bindings,sources:{variables:[],dataSources:sources.map(s=>({appId:s.appId,projectId:s.projectId,[s.kind]:s}))},discover:discovery,permitOperation:async()=>({reason:'CREATOR'})});
const deployed=createInstanceHost({appId:'device-app',projectId,releaseId,html:compiled.html,project:{name:'手写验收'}},
 {authorize:async()=>actor},data);
const deployedBase=await listen(deployed);
const center=createBindingCatalog({bindingSources:[],nodeAddress:'127.0.0.1',nodeId:'n'},null,async(token,route)=>{
  if(route.includes('opsResource'))return {nodeResource:[{address:'127.0.0.1',nodeId:'n'}],
    appResource:sources.map(s=>({...s,canOperate:true})),nodeProApp:[{nodeId:'n',appPros:sources.map(s=>({appId:s.appId}))}]};
  if(route.includes('getAllDataSource'))return [{guid:'project-sql',name:'维修台账',type:'PostgreSQL'}];
  if(route.includes('permissions'))return {items:sources.map(s=>({...s,hasProjectPermission:true,reason:'CREATOR'}))};
  if(route.includes('projectJsonData'))return [{functionName:'estimate',name:'维修费用'}];
  return [];
});
const actual=(await center.projectDataSources(actor)).availableSources;
store.save('test',projectId,rev,{bindings:{schema:2,pressure:null,alarm:null,dataSources:actual,variables:[]}});
const draftRev=store.open('test',projectId).revision;
const development=createDevelopment({store,authorize:async()=>actor,center:{serveShell:()=>false,bindingCatalog:center}});
const devBase=await listen(development);
const host=http.createServer(async(req,res)=>{
if(req.url==='/bridge.js'){res.setHeader('content-type','text/javascript');return res.end(fs.readFileSync(base+'/center/history-bridge.js'))}
if(req.url==='/api'){const q=await read(req);const draft=q.revision===draftRev;const response=await fetch(draft?devBase+'/api/ai-client/projects/'+projectId+'/draft-operation':deployedBase+'/operation',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(q)});
const result=await response.json();if(!response.ok)res.statusCode=response.status;
if(result.appId==='device-app')result.appId=projectId;
return send(res,result)}
const draft=req.url==='/preview',r=draft?draftRev:releaseId;
const html=draft?buildPreviewDocument(files,r,bindings,{...snapshot,releaseId:r}).html:compiled.html;
res.setHeader('content-type','text/html; charset=UTF-8');
res.end('<iframe sandbox="allow-scripts" style="width:96vw;height:90vh"></iframe><script type="module">import {receiveHistory} from "/bridge.js";const frame=document.querySelector("iframe");window.addEventListener("message",receiveHistory(()=>({frame,appId:"manual-device",revision:'+JSON.stringify(r)+',invoke:async q=>{const res=await fetch("/api",{method:"POST",body:JSON.stringify(q)});const json=await res.json();if(!res.ok)throw Error(json.error);return json;}})));frame.srcdoc='+JSON.stringify(html).replaceAll('<','\\u003c')+';</script>');
});
const url=await listen(host);
try{
browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--no-proxy-server']});
for(const name of ['preview','deployed']){
 await pool.query('UPDATE maintenance SET hours=0 WHERE device=$1',['P-01']);
 const page=await browser.newPage();page.on('dialog',dialog=>dialog.accept());page.on('pageerror',e=>pageErrors.push(e.message));await page.goto(url+'/'+name);
 const frame=page.frameLocator('iframe');await frame.getByText('维修与计算',{exact:true}).click({timeout:15000});
 await frame.getByRole('button',{name:'查询维修记录'}).click();
 try {await frame.locator('td').getByText('P-01',{exact:true}).waitFor({timeout:6000})} catch(e) {console.log('页面内容',await frame.locator('body').innerText(),pageErrors);throw e}
 const values=await frame.locator('tbody td').allTextContents();assert(values.includes('0'));assert(values.includes('—'));
 await frame.getByRole('button',{name:'调用维修计算'}).click();await frame.locator('output').waitFor();
 await frame.getByRole('button',{name:'登记一小时维修'}).click();
 await frame.getByText('已更新 1 条维修记录',{exact:true}).waitFor();
 assert.equal((await pool.query('SELECT hours FROM maintenance WHERE device=$1',['P-01'])).rows[0].hours,1);
 const calc=JSON.parse(await frame.locator('output').innerText());assert.deepEqual(calc,{amount:0,device:'P-01'});
 await frame.getByRole('textbox',{name:'设备编号'}).fill('空记录');await frame.getByRole('button',{name:'查询维修记录'}).click();
 await frame.getByText('暂无维修记录',{exact:true}).waitFor();evidence.hosts[name]={values,calc,empty:true};
 await page.close();
}
assert.deepEqual(pageErrors,[]);console.log(JSON.stringify(evidence));
}finally{if(browser)await browser.close();host.closeAllConnections();host.close();development.closeAllConnections();development.close();deployed.closeAllConnections();deployed.close()}
}finally{sql.closeAllConnections();sql.close();kc.closeAllConnections();kc.close();}
}finally{
  await pool.end();
  if(started)execFileSync(path.join(pgBin,'pg_ctl'),['-D',pgData,'-w','stop','-m','fast'],{stdio:'pipe'});
  fs.rmSync(directory,{recursive:true,force:true});
}
})().catch(e=>{console.error(e);process.exit(1)});
// end
