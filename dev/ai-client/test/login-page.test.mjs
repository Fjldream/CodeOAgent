// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {loginPagePath,loginPageSource,renderLoginPage} from '../src/login-page.mjs';
import {loginAppearancePath} from '../src/login-appearance.mjs';
import {buildLoginPage} from '../src/login-compiler.mjs';
import {createStore,publish,publishedRelease,readJson,verifiedRelease} from '../src/project-store.mjs';
import {editLoginAppearance} from '../src/login-appearance-edit.mjs';
import {editSmartClient} from '../../agent/src/smart-client-edit.ts';

const template = readFileSync(new URL('../runtime/index.html',import.meta.url),'utf8');
const logo = 'src/assets/brand.png';
const image = 'data:image/png;base64,AAAA';
const legacy = {[logo]:image,[loginAppearancePath]:JSON.stringify({
  brandName:'北辰 & 伙伴',logo,background:logo,title:'<运营入口>',layout:'form-left',primaryColor:'#146B83'
})};
const source = loginPageSource(legacy);
const compile = source => buildLoginPage({...legacy,[loginPagePath]:source});

test('旧外观生成可编辑的 Vue 源码，特殊字符、图片、布局和唯一的 KF 表单均保留',()=>{
  const html = renderLoginPage(template,null,'',compile(source));
  assert.match(html,/北辰 &amp; 伙伴/);
  assert.match(html,/&lt;运营入口&gt;/);
  assert.match(html,/login form-left/);
  assert.match(html,/--action: #146B83/);
  assert.ok(html.includes(image));
  assert.equal(html.match(/<form /g).length,1);
  assert.equal(html.match(/id="password"/g).length,1);
  assert.equal(html.match(/<script/g).length,template.match(/<script/g).length);
  assert.ok(!renderLoginPage(template).includes('shadowrootmode'));
});

test('拒绝第二个表单、事件、脚本、远程资源及伪造的登录元素',()=>{
  for (const value of ['<script setup>void 0</script>','<input />','<div @click="f" />',
    '<KfLoginForm />','<img src="https://example.invalid/a.png" />','<span v-html="s"/>','{{foo}}'])
    assert.throws(()=>compile(source.replace('<aside',value+'<aside')));
  assert.throws(()=>compile('<template><div /></template>'),/保留一个/);
  assert.throws(()=>compile(source+'<style>@import "a";</style>'));
  assert.throws(()=>compile(source.replace('var(--cover)','url(https://example.invalid/a.jpg)')));
  assert.throws(()=>renderLoginPage(template,null,'',{...compile(source),css:'</style><script>'}));
});

test('登录改稿带上源码与当前工程风格，模型漏了表单时局部重试',async()=>{
  const project = {name:'园区',template:2,files:{...legacy,'src/App.vue':'<template><main>能源园区</main></template><style>main{color:#124567}</style>'}};
  let count = 0;
  const result = await editLoginAppearance(async input=>{
    assert.equal(input.file,loginPagePath);
    assert.equal(input.stage,'login-page');
    assert.equal(input.source,source);
    assert.match(JSON.stringify(input.related),/#124567/);
    assert.deepEqual(input.paths,[logo]);
    count++;
    return {message:'改标题',source:count === 1 ? '<template><div /></template>' : source.replace('北辰','开发')};
  },{message:'改标题',source,file:loginPagePath,paths:Object.keys(project.files)},project);
  assert.equal(count,2);
  assert.equal(result.file,loginPagePath);
  assert.equal(result.source,source.replace('北辰','开发'));
});

test('已有工程共享助手首次改稿可建立独立登录页', async()=>{
  const revision = '2'.repeat(32);
  const project = {name:'厂区',projectId:'station',template:2,revision,files:{'src/App.vue':'<template>厂区</template>'}};
  const reply = await editSmartClient({call:async()=>project},'fixture','owner','station',
    {file:loginPagePath,source:loginPageSource(),message:'登录表单居中',revision,selection:'',history:[]},'mock',
    async input=>({message:'已居中',source:input.source.replace('form-right','center')}));
  assert.equal(reply.file,loginPagePath);
  assert.match(reply.source,/login center/);
});

test('新工程提供源码，校验失败不写草稿，发布只冻结声明式页面和引用图片',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'kf-vue-login-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=createStore(dir), tenant='tenant', id='VueLogin';
  const initial=store.create(tenant,id,'登录验收',{schema:2,pressure:null,alarm:null},'default','18',2);
  assert.equal(store.read(tenant,id).files[loginPagePath],loginPageSource());
  assert.throws(()=>store.save(tenant,id,initial.revision,{files:{[loginPagePath]:'<template><span/></template>'}}),/保留一个/);
  assert.equal(store.open(tenant,id).revision,initial.revision);
  const version=store.save(tenant,id,initial.revision,{files:{[logo]:image,'src/assets/internal.png':image,[loginPagePath]:source}});
  const release=await publish(store,tenant,id,version.revision,(_draft,site)=>{
    mkdirSync(site);
    writeFileSync(join(site,'index.html'),'业务页面');
  });
  const path=publishedRelease(store,tenant,id,release.releaseId).directory;
  const page=readJson(join(path,'login-page.json'));
  assert.deepEqual(page.images,{[logo]:image});
  assert.equal(verifiedRelease(path).releaseId,release.releaseId);
  assert.match(renderLoginPage(template,null,'',page),/北辰/);
  writeFileSync(join(path,'login-page.json'),'{}');
  assert.throws(()=>verifiedRelease(path),/校验失败/);
});
// end
