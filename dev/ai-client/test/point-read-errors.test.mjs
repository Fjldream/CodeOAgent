// modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
import assert from 'node:assert/strict';
import test from 'node:test';
import {createKfReader} from '../center/kf-request.mjs';
import {createVariableDirectory} from '../center/project-variables.mjs';

const settings = {gatewayOrigin:'http://gateway.invalid',opsOrigin:'http://ops.invalid',nodeAddress:'local',nodeId:'node'};
const actor = {token:'test-reader'};
const json = (value,status = 200) => Response.json(value,{status});

test('读取登录、权限、业务、协议和连接错误分别处理',async () => {
  const cases = [
    [() => new Response('',{status:401}),401,/登录失效/],
    [() => new Response('',{status:403}),403,/未授权/],
    [() => json({errorCode:-103},403),401,/登录失效/],
    [() => json({errorCode:'-301',message:'无效token'},400),401,/登录失效/],
    [() => json({errorCode:-307,message:'无操作权限'},400),403,/未授权/],
    [() => json({errorCode:500,message:'更新变量失败'},400),502,/^更新变量失败$/],
    [() => json({errorCode:-1,message:'[数据源]实时库连接状态异常'}),502,/实时库连接状态异常/],
    [() => json({errorCode:500,message:'password=keep-private'},400),502,/^KF 读取失败（KF 500）。$/],
    [() => json({errorCode:-1,message:'driver returned test-reader'}),502,/^KF 读取失败（KF -1）。$/],
    [() => new Response('<html>private</html>',{status:503}),502,/HTTP 503/],
    [() => new Response('not JSON'),502,/无法解析/],
    [() => json({errorCode:'',data:[]}),502,/读取失败/],
    [() => {throw new Error('connection reset')},502,/无法连接/],
    [() => {throw new DOMException('timeout','TimeoutError')},504,/超时/],
  ];
  for (const [reply,status,message] of cases) {
    const read = createKfReader(settings,reply);
    await assert.rejects(read(actor.token,'/api/dataSource/getTagList'),{status,message});
  }
});

test('已登记的来源显示实例名称和原生点表原因，保留空表、鉴权和关联数采目录',async () => {
  const app = {projectId:'source',appId:'instance',appName:'示例源',port:18000,projectType:3,canOperate:true};
  let projectAllowed = true, collectPermission = true, upstream, tagReads = 0, collectReads = 0;
  let saved = [{tagName:'模拟量1'}];
  let tagReply = () => json({errorCode:500,message:'更新变量失败'},400);
  const read = createKfReader(settings,(url,options) => {
    assert.equal(options.headers.Authorization,'Bearer test-reader');
    const success = data => json({errorCode:'0',data});
    switch (url.pathname) {
      case '/api/v1/opsResourceData':
        assert.equal(url.origin,settings.opsOrigin);
        return success({appResource:[app],nodeResource:[{nodeId:'node',address:'local'}],nodeProApp:[{nodeId:'node',appPros:[app]}]});
      case '/api/dataSource/getAllDataSource':
        return success([{guid:'source',name:'内部源名',type:'KingSCADA4.0',config:{dataType:['实时'],engineeringId:upstream}}]);
      case '/api/project/permissions':
        return success({items:JSON.parse(options.body).projects.map(p=>({...p,hasProjectPermission:p.projectType===3?projectAllowed:collectPermission}))});
      case '/api/dataSource/getTagList':
        assert.equal(url.searchParams.get('guid'),'source');
        tagReads++;
        return tagReply();
      case '/api/collect/variables':
        assert.equal(url.searchParams.get('projectId'),upstream);
        collectReads++;
        return success(saved);
      default: assert.fail(url.pathname);
    }
  });
  const directory = createVariableDirectory(settings,read);
  let [source] = await directory.directory(actor);
  const list = () => directory.directory(actor,source.id);
  await assert.rejects(list(),{status:502,message:'示例源 点表读取失败：更新变量失败'});
  tagReply = () => json({errorCode:0,data:'暂不支持更新变量'});
  await assert.rejects(list(),{status:409,message:/示例源 点表读取失败：暂不支持更新变量/});
  tagReply = () => json({errorCode:0,data:'driver returned test-reader'});
  await assert.rejects(list(),{status:409,message:/^示例源 点表读取失败：KF 暂未返回有效的点表/});
  tagReply = () => json({errorCode:0,data:[null]});
  await assert.rejects(list(),{status:409,message:/示例源 点表读取失败：KF 返回的点表记录缺少有效点名/});
  tagReply = () => json({errorCode:0,data:null});
  await assert.rejects(list(),{status:409,message:/示例源 点表读取失败：KF 暂未返回有效的点表/});
  tagReply = () => json({errorCode:-307,message:'无操作权限'},400);
  await assert.rejects(list(),{status:403,message:'KF 未授权本次读取。'});
  const readsBeforeRevocation = tagReads;
  projectAllowed = false;
  await assert.rejects(list(),error => error.status===403 && !error.message.includes(app.appName));
  assert.equal(tagReads,readsBeforeRevocation);
  projectAllowed = true;
  upstream = 'collection';
  [source] = await directory.directory(actor);
  tagReply = () => json({errorCode:0,data:{objectList:[]}});
  assert.deepEqual(await list(),[]);
  assert.equal(collectReads,0);
  tagReply = () => json({errorCode:0,data:null});
  assert.equal((await list())[0].directoryKind,'数采工程已保存点表');
  saved = [null];
  await assert.rejects(list(),{status:409,message:/示例源 点表读取失败：KF 返回的点表记录缺少有效点名/});
  saved = 'driver returned test-reader';
  await assert.rejects(list(),{status:409,message:'示例源 点表读取失败：关联数采工程未返回有效的点表。'});
  const readsBeforeCollectRevocation = collectReads;
  collectPermission = false;
  await assert.rejects(list(),{status:403,message:/关联数采工程的点表/});
  assert.equal(collectReads,readsBeforeCollectRevocation);
  collectPermission = undefined;
  await assert.rejects(list(),{status:502,message:/示例源 点表读取失败：KF 未返回.*权限确认/});
  assert.equal(collectReads,readsBeforeCollectRevocation);
});
// end
