// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import test from 'node:test';
import {referenceBytes,referenceImages} from '../src/reference-image.mjs';
import {projectConversation} from '../src/project-conversation.mjs';

// Minimal JPEG marker sequence for storage validation; browser/model tests use a decoded image.
const encoded = Buffer.from([255,216,255,192,0,11,8,0,12,0,24,1,1,17,0,255,217]).toString('base64');
test('参考图按个人和工程隔离，相同内容重传得到同一编号', async t=>{
  const root=await mkdtemp(join(tmpdir(),'kf-reference-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const mine=referenceImages(join(root,'station'),'A');
  const [{id},again]=await Promise.all([mine.put(encoded),mine.put(encoded)]);
  assert.equal(again.id,id);
  assert.deepEqual(await mine.get(id),{encoded});
  await assert.rejects(referenceImages(join(root,'station'),'B').get(id),{status:404});
  await assert.rejects(referenceImages(join(root,'other'),'A').get(id),{status:404});
  for(const invalid of ['', 'YQ==','https://example.invalid/image.png','data:image/svg+xml;base64,XXX']) {
    assert.throws(()=>referenceBytes(invalid),{status:400});
  }
  await assert.rejects(mine.get('../other'),{status:400});
  const history=projectConversation(join(root,'station'),'A');
  const reference={name:'参考图.jpg',id,width:24,height:12,thumbnail:'data:image/jpeg;base64,'+encoded};
  const record={id:'1800000000000-'+'a'.repeat(32),kind:'round',topicId:'initial',question:'按图开发',reference,
    answer:{role:'assistant',text:'',status:'active',steps:[],created:new Date().toISOString()}};
  await history.put(record);
  await assert.rejects(history.put({...record,reference:{...reference,name:'另一个文件'}}),{status:409});
  assert.deepEqual((await history.page()).records[0].reference,reference);
  assert.throws(()=>history.put({...record,reference:{...reference,thumbnail:'https://example.invalid/x'}}),{status:400});
});
// end

// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
test('澄清时能列出重复渲染的业务对象，未渲染的脚本清单不进入选项', async()=>{
  const {workspaceOutline}=await import('../../../devFront/src/ai-client/variable-usage.js');
  const file='src/App.vue';
  const source=`<script setup>const racks=ref([{name:'西区货架'},{name:'东区货架'}]);const internal=[{name:'归档编号'}]</script>
    <template><h1>库区</h1><section v-for="slot in racks">{{slot.name}}</section></template>`;
  const row=workspaceOutline({[file]:source})[0];
  assert.deepEqual(row.labels,['库区']);
  assert.deepEqual(row.choiceGroups,[['西区货架','东区货架']]);
  const {plannerQuestion}=await import('../src/edit-clarification.mjs');
  const files=new Map([[file,row]]);
  assert.deepEqual(plannerQuestion({message:'要改东区货架还是西区货架？'},files).clarification.options.map(o=>o.value),['东区货架','西区货架']);
  assert.equal(plannerQuestion({message:'可以描述想改的区域吗？'},files).clarification.options.length,0);
});
// end
