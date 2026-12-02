// modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { elementRange } from '../../../devFront/src/ai-client/element-locations.js';

test('新工程默认中文 Element Plus 与具名导入共用 Vue，旧工程按原入口构建', async t => {
  const temp = await mkdtemp(join(tmpdir(),'kf-element-plus-'));
  t.after(() => rm(temp,{recursive:true,force:true}));
  const compiler = join(temp,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const {buildPreviewDocument} = createRequire(import.meta.url)(compiler);
  const entry = async folder => readFile(new URL('../'+folder+'/src/main.js',import.meta.url),'utf8');
  const path = 'src/App.vue';
  const source = `<script setup>
    import {ref} from 'vue';
    import {ElButton} from 'element-plus';
    const opened=ref(false);
    </script><template><main><el-card><ElButton type="primary" @click="opened=true">查看</ElButton></el-card>
    <el-table :data="[]"><el-table-column label="记录"/></el-table>
    <el-dialog v-model="opened" title="明细" append-to-body><el-tag>待处理</el-tag></el-dialog></main></template>`;
  const files = {'src/main.js':await entry('blank'),[path]:source};
  const result = buildPreviewDocument(files,1,{schema:2});
  assert.deepEqual(result.issues,[]);
  const old = buildPreviewDocument({'src/main.js':await entry('template'),[path]:'<template><p>旧工程</p></template>'},2);
  assert.deepEqual(old.issues,[]); assert(!old.html.includes('Copyright (c) 2020-PRESENT Element Plus'));
  const unsupported = buildPreviewDocument({...files,[path]:source.replace("from 'element-plus'","from 'unlisted-package'")},3);
  assert.match(unsupported.issues[0].message,/无法解析工程引用/);

  await t.test('本机 Vite 发布构建可打包相同的工程入口、组件和主题', async () => {
    const { buildClient } = await import('../src/build.mjs');
    const root = join(temp, 'project');
    const output = join(temp, 'dist');
    await mkdir(join(root, 'src'), { recursive: true });
    await copyFile(new URL('../template/index.html', import.meta.url), join(root, 'index.html'));
    for (const [name, content] of Object.entries(files)) await writeFile(join(root, name), content);
    await buildClient(root, output);
    const assets = await readdir(join(output, 'assets'));
    const theme = assets.find(name => name.endsWith('.css'));
    assert(theme && assets.some(name => name.endsWith('.js')));
    assert.match(await readFile(join(output, 'assets', theme), 'utf8'), /--el-color-primary/);
  });

  await t.test('沙箱内显示主题、中文空表、可交互弹窗，点选定位到业务组件', {
    skip:process.env.KF_AI_CHROME ? false : '需要 KF_AI_CHROME',
  }, async () => {
    const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
    const browser = await chromium.launch({executablePath:process.env.KF_AI_CHROME});
    try {
      const page = await browser.newPage();
      await page.route('http://kf-library.test/',route => route.fulfill({
        contentType:'text/html',body:'<!doctype html><iframe sandbox="allow-scripts" style="width:800px;height:650px"></iframe>',
      }));
      await page.goto('http://kf-library.test/');
      const external = [];
      page.on('request',req => { if (/^https?:/.test(req.url())) external.push(req.url()); });
      await page.evaluate(html => {
        window.addEventListener('message',e => { if (e.data.event === 'select') window.selected=e.data.data; });
        document.querySelector('iframe').srcdoc=html;
      },result.html);
      const frame = page.frameLocator('iframe');
      await frame.getByText('暂无数据',{exact:true}).waitFor();
      const button = frame.getByRole('button',{name:'查看'});
      assert(await button.evaluate(el => el.classList.contains('el-button--primary') && getComputedStyle(el).getPropertyValue('--el-color-primary').trim() !== ''));
      await button.click();
      await frame.getByRole('dialog',{name:'明细'}).getByText('待处理').waitFor();
      await page.waitForFunction(() => window.selected?.file === 'src/App.vue');
      const selected = await page.evaluate(() => window.selected);
      const range = elementRange(path,source,selected.id);
      assert(source.slice(range.start,range.end).startsWith('<ElButton '));
      assert.deepEqual(external,[]);
    } finally { await browser.close(); }
  });
});
// end
