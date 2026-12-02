// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createStore } from '../src/project-store.mjs';
import { changeSourceTree } from '../../../devFront/src/ai-client/source-tree.js';
import { projectCss } from '../../../devFront/src/ai-client/asset-references.js';

test('手写 Vue 工程资源可读回、重命名、离线构建；异常能定位原文件行号', async t => {
  const root = await mkdtemp(join(tmpdir(),'kf-manual-assets-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const store = createStore(root);
  const created = store.create('tenant','manual','手动工程',{schema:2,pressure:null,alarm:null},'default','owner',2);
  assert.equal(created.defaultMode,'code');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><rect width="16" height="16"/></svg>';
  const icon = 'src/assets/图标.svg';
  const theme = 'src/样式.css';
  const files = {...store.read('tenant','manual').files,
    [icon]:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),
    [theme]:'.panel{background-image:url("./assets/图标.svg")}',
    'src/App.vue':'<script setup>\nimport "./样式.css"\n</script>\n<template><main class="panel"><img src="./assets/图标.svg"/></main></template>',
  };
  const saved = store.save('tenant','manual',created.revision,{files});
  const moved = changeSourceTree(files,[],'rename',icon,'状态.svg');
  assert.match(moved.files['src/App.vue'], /src="\.\/assets\/状态.svg"/);
  assert.match(moved.files[theme],/状态.svg/);
  store.save('tenant','manual',saved.revision,moved);
  const draft = store.open('tenant','manual');
  assert.equal(await readFile(join(draft.draftPath,'src/assets/状态.svg'),'utf8'),svg);
  assert.deepEqual(store.read('tenant','manual').files,moved.files);
  assert.match(projectCss(moved.files[theme],theme,moved.files),/data:image\/svg\+xml;base64/);
  const {buildClient} = await import('../src/build.mjs');
  const site = join(root,'site');
  await buildClient(draft.draftPath,site);
  assert((await readdir(join(site,'assets'))).some(name=>name.endsWith('.css')));
  const compiler = join(root,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const build = createRequire(import.meta.url)(compiler).buildPreviewDocument;
  assert.deepEqual(build(moved.files,1,{schema:2}).issues,[]);
  const broken = {...moved.files,'src/App.vue':'<template>\n<main>\n<p>\n</main>\n</template>'};
  assert.equal(build(broken,2,{schema:2}).issues[0].line,3);
  const brokenStyle = {...moved.files,[theme]:'.ok {color: red}\n.bad {'};
  const styleIssue = build(brokenStyle,2,{schema:2}).issues.find(issue => issue.file === theme);
  assert.equal(styleIssue.line,2);

  await t.test('启动异常报告工程源码的文件和行', {skip:!process.env.KF_AI_CHROME}, async () => {
    const {chromium} = createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
    const browser = await chromium.launch({executablePath:process.env.KF_AI_CHROME});
    try {
      const page = await browser.newPage();
      await page.route('http://kf-manual.test/', route => route.fulfill({
        contentType: 'text/html', body: '<!doctype html><iframe sandbox="allow-scripts"></iframe>',
      }));
      await page.goto('http://kf-manual.test/');
      const failing = {...moved.files,'src/failure.js':'// first line\nthrow Error("startup")',
        'src/main.js':'import "./failure.js"'};
      const result = build(failing,4,{schema:2});
      const issue = await page.evaluate(html => new Promise(resolve => {
        window.addEventListener('message', e => { if (e.data.event==='error') resolve(e.data.data); });
        document.querySelector('iframe').srcdoc = html;
      }),result.html);
      assert.deepEqual(issue,{file:'src/failure.js',line:2,message:'startup'});
      // modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
      const candidate = {...moved.files,'src/App.vue':'<script setup>throw Error("candidate setup")</script><template><p>bad</p></template>'};
      const trial = build(candidate,5,{schema:2},undefined,true);
      const end = await page.evaluate(html => new Promise(resolve => {
        window.addEventListener('message',e => resolve(e.data),{once:true});
        document.querySelector('iframe').srcdoc = html;
      }),trial.html);
      assert.equal(end.event,'error');
      assert.equal(end.data.message,'candidate setup');
      // end
    } finally { await browser.close(); }
  });
  const deleted = changeSourceTree(moved.files,moved.folders,'delete','src/assets/状态.svg');
  assert(build(deleted.files,3,{schema:2}).issues.some(i=>i.file===theme && i.line===1));
  assert.throws(()=>store.save('tenant','manual',draft.revision,{files:{[icon]:'not an image'}}),{status:400});
});
// end
