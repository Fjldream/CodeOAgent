// modified by jinlong.feng at 2026-12-11 改稿同步最新草稿
import assert from 'node:assert/strict';
import test from 'node:test';
import {draftSnapshot,mergeStudioDraft} from '../../../devFront/src/ai-client/studio-draft-status.js';

test('同步草稿保留各自的增删改和工程绑定',()=>{
  const files={'src/Home.vue':'old','src/drop.js':'old'}, bindings={variables:[]};
  const base=draftSnapshot(files,bindings,[]);
  const local={'src/Home.vue':'local','src/assets/local.png':'local image'};
  const remote={files:{...files,'src/assets/1.png':'server image'},bindings:{variables:['temperature']}};
  const merged=mergeStudioDraft(base,local,bindings,remote);
  assert.deepEqual(merged,{files:{...local,'src/assets/1.png':'server image'},bindings:remote.bindings});
  assert.deepEqual(remote.files,{...files,'src/assets/1.png':'server image'});
});

test('同一文件双改和修改对删除都指出冲突，保留原件',()=>{
  const base=draftSnapshot({'src/Home.vue':'base'}, {}, []);
  const local={'src/Home.vue':'local'};
  for(const files of [{},{'src/Home.vue':'remote'}]){
    assert.throws(()=>mergeStudioDraft(base,local,{}, {files,bindings:{}}),/src\/Home.vue/);
    assert.equal(local['src/Home.vue'],'local');
  }
  assert.deepEqual(mergeStudioDraft(base,local,{}, {files:local,bindings:{}}).files,local);
});
// end
