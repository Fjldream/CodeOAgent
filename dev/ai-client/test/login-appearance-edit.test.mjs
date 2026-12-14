// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import assert from 'node:assert/strict';
import test from 'node:test';
import {editLoginAppearance} from '../src/login-appearance-edit.mjs';
import {loginAppearancePath} from '../src/login-appearance.mjs';

const logo = 'src/assets/company.png';
const project = {template:2,name:'园区门户',files:{'src/App.vue':'业务页'}};
const request = {file:loginAppearancePath,source:'{"brandName":"园区","backgroundColor":"#214067"}',
  paths:['src/App.vue',logo],message:'登录表单靠左，用公司标志，背景色恢复默认',history:[]};

test('登录外观局部修改合并未保存图片路径，指定清除的字段恢复默认', async () => {
  const result = await editLoginAppearance(async input => {
    assert.equal(input.stage,'login-appearance');
    assert.deepEqual(input.paths,[logo]);
    assert.equal(input.source,request.source);
    return {message:'已调整登录外观。',appearance:{logo,layout:'form-left',backgroundColor:null}};
  },request,project);
  assert.equal(result.file,loginAppearancePath);
  assert.deepEqual(JSON.parse(result.source),{brandName:'园区',logo,layout:'form-left'});
  assert.deepEqual(project.files,{'src/App.vue':'业务页'});
});

test('改稿复核会纠正错误图片引用，只允许修改外观字段', async () => {
  let called = 0;
  const result = await editLoginAppearance(async () => {
    called++;
    return {message:'更新品牌标志。',appearance:{logo:called === 1 ? 'src/assets/missing.png' : logo}};
  },request,project);
  assert.equal(called,2);
  assert.equal(JSON.parse(result.source).logo,logo);
  await assert.rejects(editLoginAppearance(async () => ({
    message:'改登录地址。',appearance:{loginUrl:null}
  }),request,project),/允许字段/);
});

test('恢复全部默认可继续改稿，登录外观咨询不产生文件', async () => {
  const cleared = await editLoginAppearance(async () => ({message:'恢复默认。',appearance:{brandName:null,backgroundColor:null}}),request,project);
  assert.deepEqual(JSON.parse(cleared.source),{});
  const input = {...request,source:cleared.source,message:'可以用公司 Logo 吗？',conversation:{topic:'initial',text:'可以用公司 Logo 吗？'}};
  const reply = await editLoginAppearance(async ({stage,dialogue}) => {
    assert.equal(stage,'dialogue');
    assert.equal(dialogue.files[loginAppearancePath],cleared.source);
    assert.equal(dialogue.files[logo],null);
    return {dialogueReply:true,message:'可以使用工程中的公司标志。'};
  },input,project,{dialogueDirectory:() => '/unused'});
  assert.equal(reply.dialogueReply,true);
  assert.equal(reply.file,undefined);
});
// modified by jinlong.feng at 2026-12-12 智能客户端登录改稿入口与工程风格
test('首次登录改稿读取首页当前样式和公共主题，只回写登录外观', async () => {
  const home = 'src/views/FieldHome.vue', theme = 'src/styles/theme.css';
  const savedHome = '<!-- <style>commentOnly</style> --><script setup>const internalValue = "<style>scriptOnly</style>"</script><template><h1>每一亩田</h1></template><style>.field{--bg:#070b09;--green:#4ade80}</style>';
  const files = {'src/App.vue':"<script setup>import FieldHome from './views/FieldHome.vue'</script><template><FieldHome/></template>",
    [home]:savedHome, [theme]:':root{--app-primary:#245aa5}', 'src/views/Unrelated.vue':'<template>不相关页面</template>'};
  const edit = await editLoginAppearance(async args => {
    const style = args.related.projectStyle;
    assert.equal(style.home, home);
    assert.equal(style.pages[0].file, home);
    assert.deepEqual(style.pages[0].labels,['每一亩田']);
    assert.match(style.pages[0].css,/#2dd4bf/);
    assert.match(style.styles[theme],/#245aa5/);
    assert.doesNotMatch(JSON.stringify(style),/internalValue|commentOnly|scriptOnly|Unrelated|4ade80/);
    return {message:'已沿用首页配色。',appearance:{primaryColor:'#2dd4bf',backgroundColor:'#070b09'}};
  },{...request,source:'{}',paths:Object.keys(files),readOverrides:{[home]:savedHome.replace('#4ade80','#2dd4bf')}}, {...project,files});
  assert.equal(edit.file,loginAppearancePath);
  assert.equal(files[home],savedHome);
});
// end
// end
