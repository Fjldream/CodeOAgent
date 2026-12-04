// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, readJson, verifiedRelease } from '../src/project-store.mjs';
import { createNativePublication } from '../center/native-publication.mjs';

test('原生发布登记可重试，两个版本冻结各自的页面授权与来源', async t => {
  const root = mkdtempSync(join(tmpdir(), 'kf-native-publish-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const store = createStore(join(root,'drafts'));
  const sdbRoot = join(root,'sdb'), actor = {tenant:'tenant', userId:'18'}, id = 'test-project';
  const native = join(sdbRoot,actor.tenant,'kingaiclient',id);
  mkdirSync(native,{recursive:true});
  writeFileSync(join(native,'project.json'),JSON.stringify({guid:id,createBy:18}));
  const draft = store.create(actor.tenant,id,'交接班',{schema:2,pressure:null,alarm:null},'default','18',2,'',true);
  let attempts = 0;
  const registered = [];
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  const removed = [];
  let interruptWithdrawal = true;
  // end
  const service = createNativePublication({sdbRoot, solution:{GUID:'unit',solutionName:'测试'},
    // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
    unregister: async (_actor, version) => {
      removed.push(version.projectVersion);
      if (removed.length === 2 && interruptWithdrawal) throw Error('文件服务暂时离线');
    },
    // end
    sources: async () => ({schema:1,variables:[]}),
    register: async (_actor,row) => { registered.push(row); if (!attempts++) throw Error('文件服务暂时离线'); }});
  const build = async (_draft,site) => {mkdirSync(site); writeFileSync(join(site,'index.html'),'交接内容');};
  const publish = revision => service.publish(store,actor,id,revision,build,() => {});
  await assert.rejects(publish(draft.revision), /暂时离线/);
  assert.deepEqual(service.list(store,actor.tenant,id),[]);
  const v1 = await publish(draft.revision);
  assert.equal(v1.releaseId,registered[0].projectVersion);
  assert.equal((await publish(draft.revision)).releaseId,v1.releaseId);
  const first = join(native,v1.releaseId,'project/release');
  assert.equal(readJson(join(first,'authManager.json')).roleResourceList[0].user.length,0);
  const next = store.save(actor.tenant,id,draft.revision,{runtimeUsers:['19']});
  await assert.rejects(publish(draft.revision),/版本已变化/);
  const v2 = await publish(next.revision);
  const second = join(native,v2.releaseId,'project/release');
  assert.equal(verifiedRelease(second).releaseId,v2.releaseId);
  assert.deepEqual(readJson(join(second,'authManager.json')).roleResourceList[0].user,['19']);
  assert.deepEqual(readJson(join(first,'authManager.json')).roleResourceList[0].user,[]);
  assert.deepEqual(service.list(store,actor.tenant,id).map(x=>x.releaseId),[v2.releaseId,v1.releaseId]);
  assert.equal(readFileSync(join(second,'site/index.html'),'utf8'),'交接内容');
  assert.equal(registered.length,3);
  // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
  const withdraw = () => service.withdraw(store,actor,id,next.revision,v2.releaseId,() => {});
  await assert.rejects(withdraw(), /文件服务暂时离线/);
  await assert.rejects(publish(next.revision), /先重试撤销/);
  interruptWithdrawal = false;
  await withdraw();
  assert.deepEqual(removed, [v1.releaseId, v2.releaseId, v1.releaseId, v2.releaseId]);
  assert.deepEqual(service.list(store,actor.tenant,id), []);
  assert.equal(service.nameLocked(store,actor.tenant,id), false);
  assert.equal(verifiedRelease(second).releaseId, v2.releaseId);
  assert.equal(verifiedRelease(first).releaseId, v1.releaseId);
  assert.equal(store.open(actor.tenant,id).revision, next.revision);
  // end
});
// end
