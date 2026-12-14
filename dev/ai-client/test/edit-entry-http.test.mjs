// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const native = process.env.KF_EDIT_TEST_NATIVE_SRC || fileURLToPath(new URL('../src/',import.meta.url));
const assistant = process.env.KF_EDIT_TEST_ASSISTANT_SRC || native;
const load = path=>import(pathToFileURL(join(native,path)));
const selection = {id:'fixture',version:'a'.repeat(32),effort:'high'};
const file = 'src/views/home/HomePage.vue';
const projectId = 'http-parity';
const projectPath = '/api/ai-client/projects/'+projectId;
const catalogPath = '/api/ai-client/model-catalog';
const identity = {tenantId:'sandbox',userId:71,userType:'03'};
const title = '<h1>首页</h1>';
const replacement = '<h1>值班首页</h1>';

// Both hosts launch this executable in place of OpenCode. It has no network code.
async function installFixture(binary) {
  await writeFile(binary, '#!'+process.execPath+'\n'+String.raw`
    const fs=require('node:fs');
    const assert=require('node:assert/strict');
    const conf=JSON.parse(fs.readFileSync(process.env.XDG_CONFIG_HOME+'/opencode/opencode.json','utf8'));
    assert.equal(new URL(conf.provider.kf.options.baseURL).hostname,'127.0.0.1');
    assert.ok(process.argv.includes('kf/entry-fixture'));
    assert.equal(process.env.OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX,'128000');
    let input='';
    process.stdin.setEncoding('utf8').on('data',data=>{input+=data;});
    process.stdin.on('end',()=>{
      const payload=JSON.parse(input);
      assert.equal(payload.source,'<h1>首页</h1>');
      // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
      assert.match(conf.agent.kfclient.prompt,/不加作者、日期/);
      const result={message:'调整首页标题',file:'src/views/home/HomePage.vue',changes:[
        {before:'首页',after:'<!-- modified by jinlong.feng at 2026-12-14 调整标题 -->值班首页<!-- end -->'}
      ]};
      // end
      console.log(JSON.stringify({type:'text',part:{text:JSON.stringify(result)}}));
    });
  `,{mode:0o700});
}

test('两个实际 HTTP 服务经同一模拟目录处理选区，核对模型参数、回执及共享连接释放',
  {timeout:30000,skip:process.platform==='win32' && '本用例使用 POSIX 模拟可执行文件'},async t=>{
    const {createDevelopment} = await load('services.mjs');
    const {createStore} = await load('project-store.mjs');
    const {listen} = await load('http.mjs');
    const root=await mkdtemp(join(tmpdir(),'kf-entry-http-'));
    const binary=join(root,'opencode-fixture.cjs');
    const previous=process.env.KF_OPENCODE_BINARY;
    let worker,development,center;
    t.after(async()=>{
      if (previous===undefined) delete process.env.KF_OPENCODE_BINARY;
      else process.env.KF_OPENCODE_BINARY=previous;
      if (worker && worker.exitCode===null && !worker.signalCode) {
        const exited=once(worker,'exit');
        worker.kill();
        await exited;
      }
      for (const server of [center,development]) {
        server?.close();
        server?.closeAllConnections();
      }
      await rm(root,{recursive:true,force:true});
    });
    await installFixture(binary);
    process.env.KF_OPENCODE_BINARY=binary;
    const store=createStore(join(root,'native'));
    store.create(identity.tenantId,projectId,'值班台',{schema:2,pressure:null,alarm:null,variables:[],dataSources:[]},
      'default',String(identity.userId),2);
    const seen=[],resolved=[];
    const models={
      catalog:()=>({defaultId:'fixture'}),
      resolve(tenant,selected) {
        resolved.push({tenant,selected});
        return {modelId:'entry-fixture',name:'测试',baseURL:'http://127.0.0.1:1',key:'unused',
          selection,effort:'high',maxOutputTokens:128000};
      }
    };
    development=createDevelopment({store,models,center:{serveShell:()=>false,projectAccess:{canEdit:()=>true}},
      authorize:()=>({tenant:identity.tenantId,userId:String(identity.userId),userType:identity.userType}),node:{read:()=>null}});
    const origin=await listen(development,0);
    // Only the KF identity is synthetic. The source, lease and release calls reach the project service.
    center=createServer(async(req,res)=>{
      const url=new URL(req.url,origin);
      seen.push(url.pathname);
      if (url.pathname==='/api/user/userInfo') {
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({errorCode:0,data:identity}));
        return;
      }
      if (url.origin!==origin || ![projectPath,catalogPath+'/lease',catalogPath+'/release'].includes(url.pathname)) {
        res.writeHead(404).end('{}');
        return;
      }
      try {
        const bytes=[];
        for await (const chunk of req) bytes.push(chunk);
        const result=await fetch(url,{method:req.method,headers:{'Content-Type':'application/json'},
          body:bytes.length ? Buffer.concat(bytes) : undefined});
        res.writeHead(result.status,{'Content-Type':'application/json'}).end(await result.text());
      } catch {res.writeHead(502).end('{}');}
    });
    const proxy=await listen(center,0);
    worker=spawn(process.execPath,[join(assistant,'../../agent/src/server.ts')],{
      cwd:root,env:{PATH:process.env.PATH,HOME:root,KF_AGENT_PORT:'0',KF_AGENT_DATA_DIR:join(root,'shared'),
        KF_CENTER_ORIGIN:proxy,KF_AGENT_ENABLE_MODEL:'false',KF_OPENCODE_BINARY:binary},
      stdio:['ignore','pipe','pipe']});
    let stderr='';
    worker.stderr.on('data',chunk=>{stderr+=chunk;});
    const [startup]=await Promise.race([once(worker.stdout,'data'),once(worker,'exit')]);
    const shared=String(startup).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    assert.ok(shared,stderr);
    const project=await (await fetch(origin+projectPath+'?view=source')).json();
    const source=project.files[file],start=source.indexOf(title);
    assert.ok(start>=0);
    const input={file,source,revision:project.revision,selection:'title',history:[],modelSelection:selection,
      message:'改成值班首页',range:{start,end:start+title.length}};
    for (const path of [origin+projectPath+'/chat',shared+'/api/assistant/smart-client/'+projectId+'/edit']) {
      const result=await fetch(path,{method:'POST',headers:{Authorization:'Bearer simulated-editor','Content-Type':'application/json'},
        body:JSON.stringify(input),signal:AbortSignal.timeout(10000)});
      const receipt=await result.json();
      assert.equal(result.status,200,receipt.error);
      assert.equal(receipt.source,source.replace(title,replacement));
      assert.equal(receipt.projectId,projectId);
      assert.equal(receipt.revision,input.revision);
      assert.equal(receipt.model,'entry-fixture');
      assert.deepEqual(receipt.modelSelection,selection);
      assert.ok(receipt.requestId);
    }
    for (let i=0;i<100 && !seen.includes(catalogPath+'/release');i++) await delay(10);
    assert.deepEqual(resolved,Array(2).fill({tenant:identity.tenantId,selected:selection}));
    assert.deepEqual(seen,['/api/user/userInfo',catalogPath+'/lease',projectPath,projectPath,catalogPath+'/release']);
  });
// end
