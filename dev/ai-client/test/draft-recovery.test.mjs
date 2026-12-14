// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import test from 'node:test';
import assert from 'node:assert/strict';
import {startDraftFixture} from './draft-recovery-fixture.mjs';
import {draftCapacityIssue} from '../src/project-assets.mjs';
import {draftSnapshot} from '../../../devFront/src/ai-client/studio-draft-status.js';
import {draftChanges,replayChanges} from '../../../devFront/src/ai-client/draft-recovery.js';

test('历史只读接口隔离工程和权限，恢复源码与原图生成新版本，过期提交不能覆盖',async t=>{
  const {request,close,store,tenant,id,draft} = await startDraftFixture();
  t.after(close);
  const path='src/assets/demo.png';
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const first=await request();
  assert.equal(first.status,200);
  assert(first.data.capabilities.draftHistory);
  const added=await request('',{revision:draft.revision,files:{[path]:png}});
  assert.equal(added.status,200);
  const updated=await request('/source-tree',{revision:added.data.revision,files:first.data.files,folders:[]});
  assert.equal(updated.status,200);
  const history=await request('/draft-history');
  assert.equal(history.data.head,updated.data.revision);
  assert.equal(history.data.items.length,2);
  assert(!JSON.stringify(history.data).includes(png));
  const target='/draft-history?revision='+added.data.revision;
  const {data:earlier}=await request(target);
  assert.equal(earlier.files[path],png);
  for(const key of ['runtimeUsers','setpointAccess','bindings','ownerId','releases']) assert(!(key in earlier));
  assert.equal((await request('/draft-history',undefined,'viewer')).status,404);
  assert.equal((await request(target,undefined,'viewer')).status,404);
  assert.equal((await request('/draft-history?revision=..')).status,400);
  const other=store.create(tenant,'other','其他工程',{schema:2,pressure:null,alarm:null},'default','editor',2);
  assert.equal((await request('/draft-history?revision='+other.revision)).status,404);
  const recovered=await request('/source-tree',{revision:updated.data.revision,files:earlier.files,folders:earlier.folders});
  assert.equal(recovered.status,200);
  assert(![updated.data.revision,added.data.revision,draft.revision].includes(recovered.data.revision));
  assert.equal((await request('',{revision:updated.data.revision,files:first.data.files})).status,409);
  assert.equal((await request()).data.files[path],png);
  store.remove(tenant,id,'default',recovered.data.revision);
  assert.equal((await request(target)).status,404);
});

test('只保留改动。远端独立修改和新增文件保留，双改、删除和同名新增报告冲突',()=>{
  const base=draftSnapshot({'src/A.vue':'one','src/B.vue':'two','src/old.js':'old'},{schema:2},['src/abc']);
  const edited=draftSnapshot({'src/A.vue':'one!','src/B.vue':'two','src/logo.png':'png'},{schema:2},['src/empty']);
  const delta=draftChanges(base,edited);
  assert(!delta.some(item=>item.path==='src/B.vue'));
  const other=draftSnapshot({...base.files,'src/B.vue':'two!','src/C.vue':'three'},{schema:2,variables:[]},['src/abc','src/new']);
  const replay=replayChanges(other,delta);
  assert.deepEqual(replay.conflicts,[]);
  assert.deepEqual(replay.draft.files,{'src/A.vue':'one!','src/B.vue':'two!','src/logo.png':'png','src/C.vue':'three'});
  assert.equal(replay.draft.bindings,other.bindings);
  assert.equal(replay.draft.folders,'src\nsrc/empty\nsrc/new');
  assert.deepEqual(replayChanges(edited,delta),{draft:edited,conflicts:[]});
  const conflict=replayChanges({...base,files:{'src/old.js':'new','src/logo.png':'other'}},delta);
  assert.deepEqual(conflict.conflicts,['src/A.vue','src/old.js','src/logo.png']);
  assert.throws(()=>replayChanges(base,[{path:'../a',after:'x'}]));
});

test('容量按实际 UTF-8 源码和解码后图片核对，计入未改文件且不计 JSON 转义',()=>{
  const files={'src/A.vue':'a'.repeat(128000),'src/B.vue':'中'.repeat(42000),'src/C.vue':'"'.repeat(128000),'src/D.vue':'d'.repeat(38000)};
  assert.equal(draftCapacityIssue(files),'');
  assert.match(draftCapacityIssue({...files,'src/E.js':'中'}),/3 字节/);
  assert.match(draftCapacityIssue({'src/A.vue':files['src/A.vue']+'x'}),/128 KB/);
  assert.match(draftCapacityIssue(Object.fromEntries(Array.from({length:49},(_,i)=>['src/'+i+'.js','']))),/48/);
  const image='data:image/png;base64,'+Buffer.alloc(2097152).toString('base64');
  const images={'src/a.png':image,'src/b.png':image,'src/c.png':image};
  assert.equal(draftCapacityIssue(images),'');
  assert.match(draftCapacityIssue({...images,'src/d.png':'data:image/png;base64,AA=='}),/6 MiB/);
});
// end
// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
test('工作台模拟任务刷新和浏览器异常退出，恢复图片、代码、历史和冲突保护',{
  skip:!process.env.KF_WORKBENCH_URL || !process.env.KF_AI_CHROME,timeout:150000,
},async t=>{
  const fixture=await startDraftFixture();
  t.after(fixture.close);
  const {exerciseDraftRecovery}=await import('./draft-recovery-browser.mjs');
  await exerciseDraftRecovery({url:process.env.KF_WORKBENCH_URL,executablePath:process.env.KF_AI_CHROME,
    request:fixture.request,screenshot:process.env.KF_RECOVERY_SCREENSHOT});
});
// end

// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
test('双标签页独立写入，超额写入回滚，过期读取或清除不能删除更新后的副本',{
  skip:!process.env.KF_WORKBENCH_URL || !process.env.KF_AI_CHROME,timeout:30000,
},async t=>{
  const {createRequire}=await import('node:module');
  const {chromium}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME,args:['--no-proxy-server']});
  t.after(()=>browser.close());
  const context=await browser.newContext();
  await context.route('**/recovery-test',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}));
  async function tab() {
    const page=await context.newPage();
    await page.goto(new URL('/recovery-test',process.env.KF_WORKBENCH_URL).href);
    await page.evaluate(async()=>{
      const {localDrafts}=await import('/src/ai-client/draft-recovery.js');
      window.recovery=localDrafts('one','editor','station');
      window.write=(code,image)=>window.recovery.store('v1',[
        {path:'src/App.vue',before:'original',after:code},
        {path:'src/logo.png',after:image},
      ]);
    });
    return page;
  }
  const first=await tab(), second=await tab();
  const [a,b]=await Promise.all([
    first.evaluate(()=>window.write('code1','image1')),
    second.evaluate(()=>window.write('code2','image2')),
  ]);
  assert.notEqual(a.id,b.id);
  const reader=await tab();
  const result=await reader.evaluate(async({a,b})=>{
    const {localDrafts}=await import('/src/ai-client/draft-recovery.js');
    const list=await window.recovery.list();
    const unrelated=await Promise.all([localDrafts('two','editor','station').list(),
      localDrafts('one','viewer','station').list(),localDrafts('one','editor','other').list()]);
    return {length:list.length,unrelated,values:await Promise.all([window.recovery.read(a),window.recovery.read(b)])};
  },{a,b});
  assert.equal(result.length,2);
  assert.deepEqual(result.unrelated,[[],[],[]]);
  assert.deepEqual(result.values.map(items=>items.map(item=>item.after)),[['code1','image1'],['code2','image2']]);
  const failure=await first.evaluate(async()=>{
    const put=IDBObjectStore.prototype.put;
    try {
      IDBObjectStore.prototype.put=function(value,...keys) {
        if(this.name==='changes' && value.path==='src/logo.png') throw new DOMException('Storage full','QuotaExceededError');
        return put.call(this,value,...keys);
      };
      await window.write('changed','changedImage');
    } catch(error) {return error.name;}
    finally {IDBObjectStore.prototype.put=put;}
  });
  assert.equal(failure,'QuotaExceededError');
  assert.deepEqual(await reader.evaluate(entry=>window.recovery.read(entry),a),result.values[0]);
  const updated=await first.evaluate(()=>window.write('savedLater','image1'));
  await assert.rejects(reader.evaluate(entry=>window.recovery.discard(entry),a),/已更新/);
  await assert.rejects(reader.evaluate(entry=>window.recovery.read(entry),a),/已变化/);
  await second.evaluate(()=>window.recovery.store('v2',[]));
  assert.deepEqual(await reader.evaluate(()=>window.recovery.list()),[updated]);
  const delta=await reader.evaluate(entry=>window.recovery.read(entry),updated);
  assert.deepEqual(delta.map(change=>change.after),['savedLater','image1']);
});
// end
