// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {appendFileSync,copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {compareEditVersions,editVersion} from '../src/edit-version.mjs';

const script=path=>fileURLToPath(new URL(path,import.meta.url));
const run=(path,...args)=>execFileSync(process.execPath,[script(path),...args],{encoding:'utf8'});
const read=path=>JSON.parse(readFileSync(path,'utf8'));

test('两个独立发布目录使用同一套改稿规则，检查实际文件、遗漏、漂移和回退',t=>{
  const directory=mkdtempSync(join(tmpdir(),'kf-edit-version-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const native=join(directory,'kingaiclient','exe');
  const web=join(directory,'web'), release=join(directory,'assistant');
  const shared=join(release,'dev/ai-client');
  mkdirSync(join(web,'kf-workbench'),{recursive:true});
  for (const path of ['index.html','assistant.html','kf-workbench/index.html','kf-assistant-editor.js'])
    writeFileSync(join(web,path),'fixture');
  run('../center/install-development.mjs',native);
  run('../../agent/ops/prepare-release.mjs','--web',web,'--output',release,'--origin','https://kf.example.org');

  const original=editVersion(native);
  assert.match(original.id,/^[a-f0-9]{64}$/);
  for (const root of [native,shared]) {
    assert.deepEqual(read(join(root,'edit-version.json')),original);
    assert.deepEqual(editVersion(root),original);
    const require=createRequire(join(root,'index.js'));
    assert.equal(typeof require('./center/point-usage.cjs').hasPointRead,'function');
    assert.equal(typeof require('./center/login-parser.cjs').parse,'function');
  }
  assert.match(readFileSync(join(release,'release.sha256'),'utf8'),/  dev\/ai-client\/edit-version\.json\n/);
  for (const path of ['src/edit-engine.mjs','src/model-provider.mjs','src/edit-stream.mjs',
    'src/studio-source-reads.mjs','src/interaction-checks.mjs','src/point-binding.mjs',
    'blank/src/KfLocalForm.vue','blank/src/local-form.js'])
    assert.match(original.files[path],/^[a-f0-9]{64}$/,path);
  assert(!Object.hasOwn(original.files,'src/services.mjs'));
  assert(!Object.hasOwn(original.files,'center/compiler.cjs'));
  appendFileSync(join(native,'src/services.mjs'),'\n// 独立入口变更\n');
  assert.equal(compareEditVersions(native,shared).match,true);

  const entry='src/edit-engine.mjs', dependency='src/test-import.mjs';
  appendFileSync(join(shared,entry),"\nexport {example} from './test-import.mjs';\n");
  assert.throws(()=>editVersion(shared),/test-import\.mjs/);
  writeFileSync(join(shared,dependency),"export const example=()=>import('./nested.mjs');\n");
  assert.throws(()=>editVersion(shared),/nested\.mjs/);
  writeFileSync(join(shared,'src/nested.mjs'),"export const value=1;\n");
  const diff=compareEditVersions(native,shared);
  assert.equal(diff.match,false);
  assert.deepEqual(diff.changed,[entry]);
  assert.deepEqual(diff.missingLeft,['src/nested.mjs',dependency]);
  copyFileSync(join(native,entry),join(shared,entry));
  assert.deepEqual(editVersion(shared),original);

  for (const path of ['center/point-usage.cjs','center/login-parser.cjs','blank/src/KfLocalForm.vue','blank/src/local-form.js']) {
    rmSync(join(shared,path));
    assert.throws(()=>editVersion(shared),error=>error.message.includes(path));
    const status=spawnSync(process.execPath,[script('../src/edit-version.mjs'),native,shared],{encoding:'utf8'});
    assert.equal(status.status,1);
    assert.deepEqual(JSON.parse(status.stdout).missingRight,[path]);
    copyFileSync(join(native,path),join(shared,path));
  }
  assert.equal(JSON.parse(run('../src/edit-version.mjs',native,shared)).match,true);
  assert.deepEqual(JSON.parse(run('../src/edit-version.mjs',native,'--write')),original);
});
// end
