// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import test from 'node:test';
import assert from 'node:assert/strict';
import { requestWorkbenchEdit } from '../../../devFront/src/ai-client/assistant-edit.js';

const file = 'src/views/HomePage.vue';
const source = '<template><article><h2>能耗</h2><p>保留</p></article></template>';
const modelSelection = {id:'model-one', version:'v1', effort:'high'};
const request = {
  token:'mock-token', projectId:'project/一', revision:'r1', file, source, selection:'',
  message:'修改标题', history:[], modelSelection,
};
const receipt = {
  projectId:request.projectId, revision:request.revision, model:'mock-model', modelSelection,
  requestId:'mock-id', message:'已修改标题', file, source:source.replace('能耗', '今日能耗'),
};

test('两入口发送相同的改稿字段，补充与接回使用原任务，凭证只在请求头', async t => {
  const workspace = {
    outline:[{file}], overrides:{}, taskId:'a'.repeat(32), checkpoint:'saved',
    supplements:['保留底栏'], retainCompleted:true, reviewedFiles:{'src/Navigation.vue':'已完成'},
  };
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer ' + request.token);
    const {editId, ...body} = JSON.parse(options.body);
    assert.match(editId, /^[a-f0-9]{32}$/);
    requests.push({url, body});
    const events = [
      {type:'task-link', taskId:workspace.taskId},
      {type:'result', result:{...receipt, taskId:workspace.taskId}},
    ];
    return new Response(events.map(event => JSON.stringify(event)).join('\n') + '\n',
      {headers:{'Content-Type':'application/x-ndjson'}});
  });
  const context = {
    conversation:{text:'修改标题'}, referenceId:'ref', paths:[file], decisions:[],
    readOverrides:{'src/Other.vue':'未保存'}, workspace,
  };
  for (const viaAssistant of [false,true]) {
    const progress = [];
    const reply = await requestWorkbenchEdit({
      ...request,...context,viaAssistant,onDelta:event => progress.push(event),
      repairFile:'ignored', range:{start:1,end:99}, other:'ignored',
    });
    assert.equal(reply.taskId, workspace.taskId);
    assert.deepEqual(progress[0], {activity:'task-link',supported:true});
  }
  const id = encodeURIComponent(request.projectId);
  assert.deepEqual(requests.map(item => item.url), [
    '/api/ai-client/projects/' + id + '/chat', '/api/assistant/smart-client/' + id + '/edit',
  ]);
  const {projectId, token, ...allowed} = request;
  assert.deepEqual(requests[0].body, {
    ...allowed,...context,activityEvents:true,planEvents:true,planPreviewEvents:true,taskLinkEvents:true,
  });
  assert.deepEqual(requests[1].body, requests[0].body);
});

test('兼容旧工程回执与未配置模型的工程回执，两个入口均拒绝显式错配', async t => {
  let result = {message:receipt.message, file, source:receipt.source};
  t.mock.method(globalThis, 'fetch', async () => Response.json({errorCode:0,data:result}));
  assert.deepEqual(await requestWorkbenchEdit(request), result);
  await assert.rejects(requestWorkbenchEdit({...request,viaAssistant:true}), /回执/);
  result = {...result, projectId:request.projectId, revision:request.revision, requestId:'mock-id'};
  assert.deepEqual(await requestWorkbenchEdit({...request,modelSelection:undefined}), result);
  for (const viaAssistant of [false,true]) {
    for (const mismatch of [
      {projectId:'wrong'}, {revision:'r2'}, {requestId:''}, {model:null}, {taskId:'another-task'},
      {modelSelection:null}, {modelSelection:{...modelSelection,id:'other'}},
      {modelSelection:{...modelSelection,version:'v2'}}, {modelSelection:{...modelSelection,effort:'low'}},
    ]) {
      result = {...receipt,...mismatch};
      await assert.rejects(requestWorkbenchEdit({...request, viaAssistant, workspace:{taskId:'original'}}), /回执/);
    }
  }
});

test('两个入口根据源码复算选区，拒绝越界、夹带文件和错误的数据绑定收据', async t => {
  let result;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const {range} = JSON.parse(options.body);
    assert.equal(source.slice(range.start, range.end), '<h2>能耗</h2>');
    return Response.json(result);
  });
  for (const viaAssistant of [false,true]) {
    const input = {...request, viaAssistant, selection:'vue.0.0', range:{start:0,end:source.length}};
    result = {...receipt};
    assert.deepEqual(await requestWorkbenchEdit(input), result);
    for (const mismatch of [
      {source:receipt.source.replace('保留','删除')}, {file:'src/Other.vue'},
      {files:{'src/Other.vue':'x'}}, {updated:{[file]:source}},
      {workspaceResult:true,selectedDataEdit:{setupEnd:0}},
    ]) {
      result = {...receipt,...mismatch};
      await assert.rejects(requestWorkbenchEdit(input), /已保留当前草稿/);
    }
  }
});
// end
