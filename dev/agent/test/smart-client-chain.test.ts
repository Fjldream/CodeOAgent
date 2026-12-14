// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('同一普通账号经开发助手走类型 7 规划、保存配置追踪、节点实装核对，撤权隐藏回执并兼容原生规划', {
  timeout: 20_000,
}, async t => {
  const tenantId = 'plant-a';
  const userId = 21;
  const token = 'synthetic-ordinary-token';
  const projectId = 'smart-view';
  const file = 'src/App.vue';
  const savedRevision = 'draft-3';
  const nodeId = 'ops-node';
  const nodeAddress = '192.0.2.5';
  const appId = 'smart-app';
  const application = { tenantId, projectId, projectType: 7, appId, appName: '冷却水看板', canOperate: true,
    appDeployStatus: 1, appStatus: 'running', projectVersion: 'registered-0', port: 9100 };
  const source = { tenantId, projectId: 'source-project', projectType: 3, appId: 'source-app', appName: '进水数据源', canOperate: true };
  const collection = { tenantId, projectId: 'collection-project', projectType: 2, appId: 'collection-app', appName: '进水数采',
    canOperate: true, port: 9200 };
  const foreignApp = { ...application, tenantId: 'plant-b', appId: 'foreign-app', appName: '不可见应用', port: 9110 };
  const types = new Map<string, number>([[projectId, 7], ['legacy-ui', 1], [source.projectId, 3], [collection.projectId, 2]]);
  const denied = new Set<string>();
  const permissionChecks: {projectId: string; projectType: number}[] = [];
  const routes: string[] = [];
  const unexpected: string[] = [];
  let inventoryReads = 0;
  let revokeAppOnRead = Infinity;
  let revokeSourceOnRead = false;

  const center = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1');
    routes.push(url.pathname);
    if (req.headers.authorization !== 'Bearer ' + token) {
      unexpected.push('missing actor on ' + url.pathname);
      return res.writeHead(401).end('{}');
    }
    let data: unknown;
    switch (url.pathname) {
      case '/api/user/userInfo':
        data = { tenantId, userId, userType: '03' };
        break;
      case '/api/project/permissions': {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        const { projects } = JSON.parse(Buffer.concat(chunks).toString());
        permissionChecks.push(...projects);
        data = { items: projects.map((project: {projectId:string;projectType:number}) => ({ ...project,
          hasProjectPermission: types.get(project.projectId) === project.projectType && !denied.has(project.projectId) })) };
        break;
      }
      case '/api/ai-client/projects':
        data = [{projectId, name:'冷却水看板', groupId:'water', hasProjectPermission:true},
          {projectId:'invisible-ui', name:'仅摘要可见', groupId:'water', hasProjectPermission:false}];
        break;
      case '/api/ai-client/projects/smart-view':
        if (url.searchParams.get('view') !== 'source') unexpected.push('unexpected draft scope');
        data = { kind: 'kf-ai-client', projectId, revision: savedRevision, files: {
          [file]: '<script setup>import { usePoint } from "@kf/client"; const pressure = usePoint("出口压力");</script>\n' +
            '<template><p>{{ pressure.value }}</p></template>',
        }, bindings: { variables: [
          { alias:'出口压力', tag:'P_OUT', source:source.appName, sourceId:'source-ref', projectId:source.projectId, appId:source.appId },
        ] } };
        break;
      case '/api/ai-client/projects/smart-view/version-status':
        data = { projectId, revision:savedRevision, release:{ revision:'draft-2', releaseId:'published-2' }, nodes:[] };
        break;
      case '/api/dataSource/getAllDataSource':
        data = [{guid:source.projectId,name:'水系统工业数据源',type:'KingIOServerLinux',config:{engineeringId:collection.projectId,
          getVariableListMethod:'restful',restful_ip:'localhost',restful_port:9200}}];
        break;
      case '/api/collect/variables':
        if (url.searchParams.get('projectId') !== collection.projectId) unexpected.push('unexpected collection identity');
        if (revokeSourceOnRead) denied.add(source.projectId);
        data = [{ tagName:'P_OUT', deviceName:'测试 PLC', regAddress:0 }];
        break;
      case '/api/projectGroup':
        if (url.searchParams.get('projectType') !== '0') unexpected.push('unexpected group type');
        data = [];
        break;
      case '/opscenter/api/v1/opsResourceData': {
        const appResource = [{ ...application, canOperate: ++inventoryReads < revokeAppOnRead }, source, collection, foreignApp];
        data = { appResource, nodeProApp:[{nodeId,appPros:appResource.map(({appId: id})=>({appId:id}))}],
          nodeResource:[{nodeId,address:nodeAddress,nodeName:'冷却水节点',nodeStatus:'running'}] };
        break;
      }
      case '/api/ai-client/model-catalog':
        return res.writeHead(404).end('{}');
      default:
        unexpected.push(url.pathname);
        return res.writeHead(404).end('{}');
    }
    res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({errorCode:0,data}));
  });
  center.listen(0, '127.0.0.1');
  await once(center, 'listening');
  t.after(() => { center.closeAllConnections(); center.close(); });
  const centerPort = (center.address() as {port:number}).port;
  const directory = await mkdtemp(join(tmpdir(), 'kf-assistant-smart-chain-'));
  const service = spawn(process.execPath, [fileURLToPath(new URL('../src/server.ts', import.meta.url))], {
    env: { ...process.env, KF_CENTER_ORIGIN:'http://127.0.0.1:' + centerPort, KF_AGENT_PORT:'0', KF_AGENT_ENABLE_MODEL:'false',
      KF_AGENT_DATA_DIR:directory }, stdio:['ignore','pipe','pipe'],
  });
  let stderr = '';
  service.stderr.on('data', chunk => { stderr += chunk; });
  t.after(async () => {
    if (service.exitCode === null && !service.signalCode) {
      const exit = once(service,'exit');
      service.kill();
      await exit;
    }
    await rm(directory,{recursive:true,force:true});
  });
  const [startup] = await Promise.race([once(service.stdout,'data'), once(service,'exit')]);
  const origin = String(startup).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(origin, stderr);
  async function request(path: string, input?: object, status = 200) {
    const response = await fetch(origin + '/api/assistant/' + path, {method:input ? 'POST' : 'GET',
      headers:{Authorization:'Bearer ' + token,'Content-Type':'application/json'},body:input && JSON.stringify(input)});
    if (response.status !== status) assert.fail(path + ' · HTTP ' + response.status + ' · ' + await response.text());
    return response;
  }

  const context = {kind:'smart-client',projectId,smartClient:{revision:savedRevision,file}};
  const plan = await (await request('tools/plan_solution',{context,query:{input:'point',goals:['screen'],directory:'smart-client'}})).json();
  assert.match(plan.lines.join('\n'), /智能客户端监控画面[\s\S]+真实 KF[\s\S]+冷却水看板 · smart-view/);
  assert.doesNotMatch(plan.lines.join('\n'), /PC端首页|仅摘要可见/);
  const legacy = await (await request('tools/plan_solution',{context:{kind:'page', projectId:'legacy-ui',object:'首页'},
    query:{input:'point',goals:['screen']}})).json();
  assert.match(legacy.lines.join('\n'), /页面管理.*PC端首页/);
  assert.doesNotMatch(legacy.lines.join('\n'), /智能客户端监控画面/);
  assert.ok(permissionChecks.some(check => check.projectId === 'legacy-ui' && check.projectType === 1));
  assert.ok(permissionChecks.some(check => check.projectId === projectId && check.projectType === 7));

  const traced = await (await request('tools/trace_refs',{context})).json();
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const tracedText = traced.lines.join('\n');
  const list = await (await request('tools/trace_refs',{context,scope:'variables'})).json();
  assert.equal(list.total,1);
  assert.match(list.lines.join('\n'),/出口压力 · src\/App.vue/);
  assert.doesNotMatch(list.lines.join('\n'),/P_OUT|source-app/);
  assert.equal((await (await request('tools/trace_refs',{context,scope:'unreferenced'})).json()).total,0);
  await request('tools/trace_refs',{context,scope:'variables',filter:{page:0}},400);
  // end
  assert.match(tracedText, /draft-3[\s\S]+出口压力.*App source-app.*P_OUT[\s\S]+collection-project.*测试 PLC.*地址 `0`.*collection-app/);
  assert.doesNotMatch(tracedText, /synthetic-ordinary-token|192\.0\.2\.5/);
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const {chatId} = await (await request('plans',{title:'冷却水验收'},201)).json();
  const ask = async(question:string) => {
    const requestId = randomUUID();
    await request('chats/'+chatId+'/turns',{requestId,context,question,intent:'ask'},202);
    await (await request('runs/'+requestId+'/events')).text();
    const result = (await (await request('chats/'+chatId)).json()).turns.at(-1);
    assert.equal(result.status,'done',result.answer);
    return result;
  };
  const inventoryResult=await ask('列出工程变量和各自的引用位置');
  assert.match(inventoryResult.answer,/变量 1 项[\s\S]*出口压力 · src\/App.vue/);
  assert.deepEqual(inventoryResult.source.basis,['trace_refs']);
  assert.match((await ask('其中未使用的是哪些？')).answer,/静态未发现引用 · 匹配 0 项/);
  assert.match((await ask('下一页')).answer,/第 2 页/);
  assert.match((await ask('质量码正常就能确认写入成功吗？')).answer,/质量码不能确认[\s\S]*最近发布/);
  assert.match((await ask('出口压力从哪个脚本读取？')).answer,/P_OUT/);
  // end
  const run = randomUUID();
  await request('chats/' + chatId + '/turns',{requestId:run,context,question:'核对已保存配置',intent:'lookup'},202);
  assert.match(await (await request('runs/' + run + '/events')).text(), /"type":"end"/);
  const history = async () => (await (await request('chats/' + chatId)).json()).turns.at(-1);
  const saved = await history();
  assert.equal(saved.status,'done');
  assert.deepEqual(saved.source.basis,['trace_refs']);
  assert.match(saved.answer,/出口压力.*App source-app.*P_OUT/);

  const targets = await (await request('tools/runtime_targets',{context})).json();
  const target = {projectId,appId,nodeId,origin:'http://' + nodeAddress + ':9100'};
  assert.deepEqual(targets.find((candidate: {origin:string}) => candidate.origin === target.origin),target);
  assert.doesNotMatch(JSON.stringify(targets),/foreign-app/);
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  const selectionPlan = await (await request('tools/runtime_targets',{context,includeSelection:true,
    targetApp:appId,targetNode:nodeId,filter:{term:'P_OUT'}})).json();
  assert.ok(selectionPlan.targets.some((item:any) => item.origin===target.origin));
  assert.deepEqual(selectionPlan.selection,{term:'P_OUT',page:1,aliases:['出口压力'],points:['P_OUT']});
  const installed = {projectId, appId, releaseId:'installed-1'};
  // end
  const browserObservation = {...target,...installed,at:Date.now(),accountId:String(userId),snapshot:{...installed,mode:'kf',
    variables:[{alias:'出口压力',value:0,quality:192,sourceTime:'2026-12-12T09:00:00Z',unit:'kPa'}]},
  };
  const runtime = {context,targetApp:appId,targetNode:nodeId,browserObservation};
  const proof = (await (await request('tools/read_runtime',runtime)).json()).lines.join('\n');
  assert.match(proof,/已保存草稿.*draft-3/);
  assert.match(proof,/最近发布.*published-2/);
  assert.match(proof,/运维登记.*registered-0/);
  assert.match(proof,/宿主实际加载 installed-1/);
  assert.match(proof,/值 0 kPa.*质量 192.*源时间 2026-12-12T09:00:00Z/);
  assert.doesNotMatch(proof,/foreign-app|不可见应用|192\.0\.2\.5/);

  const wrongAccount = (await (await request('tools/read_runtime',{...runtime,browserObservation:{...browserObservation,accountId:'22'}})).json()).lines.join('\n');
  assert.match(wrongAccount,/未取得同一 KF 账号/);
  assert.doesNotMatch(wrongAccount,/installed-1|值 0 kPa/);
  const wrongVersion = (await (await request('tools/read_runtime',{...runtime,browserObservation:{...browserObservation,
    snapshot:{...browserObservation.snapshot,releaseId:'published-2'}}})).json()).lines.join('\n');
  assert.match(wrongVersion,/宿主实际加载 installed-1[\s\S]*未取得与本次宿主版本匹配的业务快照/);
  assert.doesNotMatch(wrongVersion,/值 0 kPa/);
  revokeAppOnRead = inventoryReads + 2;
  const appRevoked = (await (await request('tools/read_runtime',runtime)).json()).lines.join('\n');
  assert.doesNotMatch(appRevoked,/registered-0|installed-1|值 0 kPa/);
  assert.deepEqual(await (await request('tools/runtime_targets',{context})).json(),[]);

  revokeSourceOnRead = true;
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  await request('tools/trace_refs',{context},403);
  const ownVariables = await (await request('tools/trace_refs',{context,scope:'variables'})).json();
  assert.doesNotMatch(JSON.stringify(ownVariables),/P_OUT|测试 PLC|source-app/);
  // end
  const hidden = await history();
  assert.equal(hidden.status,'hidden');
  assert.doesNotMatch(JSON.stringify(hidden),/出口压力|P_OUT|测试 PLC|source-app/);
  // modified by jinlong.feng at 2026-12-12 开发助手上线准备
  denied.add(projectId);
  await request('tools/trace_refs',{context,scope:'variables'},403);
  await request('tools/runtime_targets',{context,includeSelection:true},403);
  // end
  await request('tools/read_runtime',runtime,403);
  assert.ok(routes.includes('/api/ai-client/projects/smart-view/version-status'));
  assert.deepEqual(unexpected,[]);
});
// end
