// modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
import {runProjectEdit} from '../src/edit-engine.mjs';
import {pointUsage} from '../src/point-edit.mjs';

const file = 'src/App.vue', selection='vue.0.0';
const element='<a class="action" :href="target">联系</a>';
const css='.shell a{color:inherit}.action{background:#222;color:#fafafa}.shell .action:hover{color:#fafafa}';
const message='按钮字体看不到，鼠标放上去才能看到';
const locate=(await pointUsage()).selectedRegionRange;
function fixture(text=message,tag=element,style=css) {
  const source='<template><main class="shell">'+tag+'<aside>保留</aside></main></template><style scoped>'+style+'</style>';
  const input={file,selection,revision:'a'.repeat(32),source,range:locate(file,source,selection),message:text,
    history:[],paths:[file],workspace:{outline:[{file,labels:[],uses:[],points:[]}],overrides:{}}};
  const project={name:'按钮测试',projectId:'demo',template:2,revision:input.revision,files:{[file]:source},bindings:{variables:[]}};
  return {input,project};
}
const noModel=()=>assert.fail('不应调用模型');
const plan={intent:'edit',message:'只改点选标题',tasks:[{file,kind:'patch',data:'none',instruction:'只调整标题文本'}]};

test('真实话题先检查草稿，常态恢复组件自身颜色，无模型调用且只改点选节点',async t=>{
  const {input,project}=fixture();
  const directory=await mkdtemp(join(tmpdir(),'kf-style-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  input.conversation={topic:'initial',text:message,questionPanel:true};
  input.taskMeter={id:'a'.repeat(32)};
  const steps=[];
  let reads=0;
  const options={projectId:project.projectId,input,directory,scope:['account',project.projectId],
    getGenerator:()=>noModel,readProject:async()=>{reads++;return project},onDelta:(_,s)=>steps.push(s)};
  const result=await runProjectEdit(options);
  assert.equal(result.source,input.source.replace('<a class','<a style="color: #fafafa;" class'));
  assert.deepEqual(result.updated,{[file]:result.source});
  assert.deepEqual(result.files,{});
  assert.equal(result.usage.calls,0);
  assert.equal(result.usage.total,0);
  assert.deepEqual(steps.filter(s=>s.activity!=='task-usage').map(s=>s.activity || s.operation),['edit-announcement','patch','validate']);
  assert.equal(reads,2);
  await assert.rejects(runProjectEdit({...options,readProject:async()=>++reads===3?project:{...project,revision:'new'}}),/版本已变化/);
});

test('显式字号、圆角、颜色和间距不改兄弟元素，原有样式和事件保留',async()=>{
  const tag='<button @click="open" style="display:block; color: red;">操作</button>';
  for (const [text,property,value] of [['字号调整为16px','font-size','16px'],
    ['圆角改为8px','border-radius','8px'],['按钮文字改成白色','color','#fff'],['内边距改为10像素','padding','10px']]) {
    const {input,project}=fixture(text,tag,'');
    const result=await generateWorkspaceEdit(noModel,input,project);
    assert.match(result.source,new RegExp(property+':\\s*'+value));
    assert.equal(result.source.replace(/style="[^"]*"/,'style=""'),input.source.replace(/style="[^"]*"/,'style=""'));
    assert.match(result.source,/display:block/);
    assert.equal((result.source.match(/color:/g)||[]).length,1);
  }
});

test('过期选区在规划前被拒绝，动态、列表、附图、咨询和混合需求不能走捷径',async()=>{
  const stale=fixture();
  stale.input.range.start--;
  await assert.rejects(generateWorkspaceEdit(noModel,stale.input,stale.project),/冲突/);
  const image=fixture(); image.input.referenceId='b'.repeat(32);
  const repeated=fixture('文字改为黑色','<a v-for="n in rows">详情</a>');
  for(const {input,project} of [image,repeated,fixture('按钮文字改为黑色，另外改导航'),fixture('为什么'+message+'？'),
      fixture('文字改为黑色','<a :style="style">操作</a>'),fixture(message,element,'.action{color:#fff}')]) {
    let stage;
    await assert.rejects(generateWorkspaceEdit(async req=>{ stage=req.stage;throw Error('转入规划'); },input,project),/转入规划/);
    assert.equal(stage,'plan');
  }
});

test('多处重叠允许合并为一个选区内替换，剥离成对的修改标注',async()=>{
  const {input,project}=fixture('请改成发邮件');
  const stages=[];
  const result=await generateWorkspaceEdit(async req=>{
    stages.push(req.stage);
    if(req.stage==='plan') return plan;
    if(stages.length===2) return {changes:[{before:element,after:'1'},{before:'联系',after:'2'}]};
    assert.equal(req.draftRepair,undefined);
    assert.match(req.message,/合并重做/);
    return {changes:[{before:element,after:'<!-- modified by jinlong.feng at 2026-12-14 调整文字 -->\n'+
      element.replace('联系','发邮件')+'\n<!-- end -->'}]};
  },input,project);
  assert.deepEqual(stages,['plan','patch','patch']);
  assert.equal(result.source,input.source.replace('联系','发邮件'));
});

test('一次修正后换成不同的越界错误也会停止，禁止拼接相邻元素',async()=>{
  const {input,project}=fixture('调整联系方式');
  let calls=0;
  await assert.rejects(generateWorkspaceEdit(async req=>{
    if(req.stage==='plan') return plan;
    return ++calls===1 ? {changes:[{before:'missing',after:'a'}]} :
      {changes:[{before:element,after:element+'<b>多余元素</b>'}]};
  },input,project),e=>e.repairExhausted && e.attempts.length===2 && /超出/.test(e.message));
  assert.equal(calls,2);
  assert.equal(project.files[file],input.source);
});
// end
