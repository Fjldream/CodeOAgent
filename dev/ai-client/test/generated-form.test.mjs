// modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { requestVueEdit } from '../../../devFront/src/ai-client/generated-form-check.js';

const component = 'src/components/Settings.vue';
const file = 'src/App.vue';
const app = '<script setup>import Settings from "./components/Settings.vue"</script><template><Settings/></template>';
const broken = '<template><form @submit.prevent="save"><button>确定</button></form></template>';
const fixed = `<script setup>
  import { useLocalForm } from '../local-form.js';
  const {draft,save,cancel} = useLocalForm({ limits:{minimum:12}, enabled:true, note:'初始' });
</script><template><section>
  <input type="number" v-model.number="draft.limits.minimum" aria-label="下限">
  <input type="checkbox" v-model="draft.enabled" aria-label="启用">
  <input v-model="draft.note" aria-label="备注">
  <button type="button" @click="save">保存</button><button type="button" @click="cancel">取消</button>
</section></template>`;
const request = {message:'生成配置页',file,source:app,history:[]};
const reply = source => ({message:'完成',file,source:app,files:{[component]:source}});

test('按 Vue 模板检查新生成的组件，纠正一次，旧工程已有表单和普通咨询可继续', async () => {
  const requests = [];
  const result = await requestVueEdit(async input => {
    requests.push(input);
    return reply(requests.length === 1 ? broken : fixed);
  }, request, {});
  assert.equal(requests.length, 2);
  assert.equal(requests[1].message, request.message);
  assert.match(requests[1].history.at(-1).text, /Settings.vue 第 1 行/);
  assert.equal(result.files[component], fixed);
  for (const source of [
    '<template><form v-on:submit.prevent="s"><button type="button">保存</button></form></template>',
    '<template><form><div><button>保存</button></div></form></template>',
    '<template><input form="x" type="submit"></template>'
  ]) {
    let calls = 0;
    await assert.rejects(requestVueEdit(async () => { calls++; return reply(source); },request,{}), /草稿已保留/);
    assert.equal(calls, 2);
  }
  const old = broken.replace('确定','旧标题');
  const unrelated = {file:component,source:old.replace('旧标题','新标题')};
  let calls = 0;
  assert.equal(await requestVueEdit(async () => { calls++; return unrelated; },request,{[component]:old}), unrelated);
  assert.equal(calls, 1);
  const guidance = {message:'可以讨论'};
  assert.equal(await requestVueEdit(async () => guidance,request,{}), guidance);
  const configured = {'src/KfLocalForm.vue':'<template><section/></template>'};
  const declarative = '<script setup>import KfLocalForm from "../KfLocalForm.vue"</script><template><KfLocalForm :fields="[]" /></template>';
  const attempts = [];
  const managed = await requestVueEdit(async input => {
    attempts.push(input);
    return reply(attempts.length === 1 ? fixed : declarative);
  },request,configured);
  assert.match(attempts[1].history.at(-1).text,/KfLocalForm/);
  assert.equal(managed.files[component],declarative);
});

test('实际沙箱中本地表单保存后再编辑并取消，保留最近保存的嵌套值、零、false 和空串', {
  skip:process.env.KF_AI_CHROME ? false : '需要 KF_AI_CHROME',
}, async t => {
  const temp = await mkdtemp(join(tmpdir(),'kf-form-browser-'));
  t.after(() => rm(temp,{recursive:true,force:true}));
  const compiler = join(temp,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const {buildPreviewDocument} = createRequire(import.meta.url)(compiler);
  const generated = await requestVueEdit(async () => reply(fixed), request, {});
  const files = { ...generated.files, [file]:generated.source };
  for (const [name,path] of [['main.js','template'],['local-form.js','blank']]) {
    files['src/'+name] = await readFile(new URL('../'+path+'/src/'+name,import.meta.url),'utf8');
  }
  const document = buildPreviewDocument(files,1,{schema:2});
  assert.deepEqual(document.issues,[]);
  const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser = await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  page.on('console',entry => { if (/blocked form submission/i.test(entry.text())) errors.push(entry.text()); });
  await page.route('http://kf-form.test/',route => route.fulfill({
    contentType:'text/html', body:'<!doctype html><iframe sandbox="allow-scripts"></iframe>',
  }));
  await page.goto('http://kf-form.test/');
  await page.locator('iframe').evaluate((frame,html) => { frame.srcdoc = html; },document.html);
  const frame = page.frameLocator('iframe');
  const minimum = frame.getByLabel('下限'), enabled = frame.getByLabel('启用'), note = frame.getByLabel('备注');
  const click = name => frame.getByRole('button',{name,exact:true}).click();
  await minimum.fill('8'); await click('取消'); assert.equal(await minimum.inputValue(),'12');
  for (const [value,checked,text] of [['0',false,''],['25',true,'已复核']]) {
    await minimum.fill(value); await enabled.setChecked(checked); await note.fill(text); await click('保存');
    await minimum.fill('99'); await enabled.setChecked(!checked); await note.fill('未保存'); await click('取消');
    assert.equal(await minimum.inputValue(),value);
    assert.equal(await enabled.isChecked(),checked);
    assert.equal(await note.inputValue(),text);
  }
  assert.deepEqual(errors,[]);

  const managed = `<script setup>
    import KfLocalForm from './KfLocalForm.vue';
    import { ref } from 'vue';
    const fields = [{key:'owner',label:'名称',initial:'甲',required:true},{key:'quota',type:'number',label:'数量',initial:2,min:0},
      {key:'active',label:'启用',type:'checkbox',initial:true},{key:'memo',label:'说明',type:'textarea',initial:'旧值'}];
    const latest = ref('');
  </script><template><main><KfLocalForm :fields="fields" save-label="确认" cancel-label="撤销" @saved="latest = $event.owner"/>
    <output>{{latest}}</output><KfLocalForm :fields="fields"/></main></template>`;
  files['src/KfLocalForm.vue'] = await readFile(new URL('../blank/src/KfLocalForm.vue',import.meta.url),'utf8');
  const result = await requestVueEdit(async () => ({file,source:managed}),request,files);
  const pageWithForms = buildPreviewDocument({...files,[file]:result.source},2,{schema:2});
  assert.deepEqual(pageWithForms.issues,[]);
  await page.locator('iframe').evaluate((element,html) => {element.srcdoc=html;},pageWithForms.html);
  const name = frame.getByLabel('名称').first(), quota = frame.getByLabel('数量').first();
  const active = frame.getByLabel('启用').first(), memo = frame.getByLabel('说明').first();
  for (const [savedName,savedQuota,activated,description] of [['乙','0',false,''],['丙','19',true,'复核']]) {
    await name.fill(savedName); await quota.fill(savedQuota); await active.setChecked(activated); await memo.fill(description);
    await click('确认'); await frame.locator('output').getByText(savedName).waitFor();
    await name.fill(''); await quota.fill('-1'); await click('确认'); // Rejected values must not replace the snapshot.
    await active.setChecked(!activated); await memo.fill('未保存'); await click('撤销');
    assert.deepEqual([await name.inputValue(),await quota.inputValue(),await active.isChecked(),await memo.inputValue()],
      [savedName,savedQuota,activated,description]);
    assert.equal(await frame.getByLabel('名称').nth(1).inputValue(),'甲');
  }
  assert.deepEqual(errors,[]);
});
// end
