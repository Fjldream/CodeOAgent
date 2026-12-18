// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
import test from 'node:test';
import assert from 'node:assert/strict';
import {createStudioBuildFeedback} from '../../../devFront/src/ai-client/studio-build-feedback.js';

test('编辑区的构建反馈只对完全匹配的文件和绑定生效，过滤原始诊断',()=>{
  const feedback = createStudioBuildFeedback();
  const files = {'src/App.vue':'<template>','src/data.js':'export default 1'};
  const bindings = {pressure:null};
  feedback.record(files,bindings,[
    {file:'src/App.vue',line:7,message:'Element is missing end tag.\n/Users/test/raw'},
    {file:'/private/file',line:9,message:'echo my secret'},
    {file:'src/missing.js',message:'无法解析模块 /private/user/token'},
    {file:'src/data.js',line:11,message:'Unexpected token'},
  ]);
  const result = feedback.context({...files},bindings);
  assert.match(result,/编辑区预览构建反馈\nsrc\/App.vue 第 7 行，模板中缺少结束标签/);
  assert.doesNotMatch(result,/Users|private|token|secret|missing|data\.js|template/);
  assert.equal(feedback.context(null,bindings),'');
  assert.equal(feedback.context(files,{pressure:'other'}),'');
  assert.equal(feedback.context({...files,'src/extra.js':'new'},bindings),'');
  assert.equal(feedback.context({'src/App.vue':'<template>'},bindings),'');
  files['src/data.js']='changed';
  assert.equal(feedback.context(files,bindings),'');
  feedback.record(files,bindings,[{file:'src/App.vue',message:'ReferenceError: invalid'}],true);
  assert.match(feedback.context(files,bindings),/编辑区预览启动反馈/);
  feedback.record();
  assert.equal(feedback.context(files,bindings),'');
});

test('浏览器启动错误仅对应当前工作稿，不能携带任意页面输出或错误堆栈',()=>{
  const feedback = createStudioBuildFeedback();
  const preview = {revision:'new',startupFeedback:feedback.startup({
    file:'src/page.vue',line:22,message:'TypeError: cannot read properties of null secret=bad',
  })};
  assert.equal(feedback.context(null,null,'old',preview),'');
  const message = feedback.context(null,null,'new',preview);
  assert.match(message,/工作稿预览启动反馈\nsrc\/page.vue 第 22 行，属性访问或类型错误/);
  assert.doesNotMatch(message,/secret|TypeError/);
  assert.equal(feedback.startup({file:'../../file',message:'user prompt'}),'页面启动或运行异常。');
});
// end
