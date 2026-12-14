// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
// A blind first draft. No checks are declared in the plan. Return a repair only
// when the workbench actually requests one, naming the responsible field.
import assert from 'node:assert/strict';
const home='src/views/home/HomePage.vue';
function candidate(item, overrides) {
  const values=[item.value,...item.values];
  const records=[item.metric,...item.items].map((name,i)=>({
    name,text:String(values[i]),unit:item.unit,hint:item.hints?.[i] || '',...overrides?.[i]
  }));
  return `<script setup>
const title=${JSON.stringify(item.title)}
const [total,...rows]=${JSON.stringify(records)}
</script>
<template>
  <main>
    <h1>{{ title }}</h1>
    <section class="summary">
      <span class="metric-label">{{ total.name }}</span>
      <strong class="metric-value">{{ total.text }}</strong>
      <span class="unit">{{ total.unit }}</span>
      <em v-if="total.hint">{{ total.hint }}</em>
    </section>
    <article class="record" v-for="row in rows" :key="row.name">
      <span class="name">{{ row.name }}</span>
      <strong class="value">{{ row.text }}</strong>
      <span class="unit">{{ row.unit }}</span>
      <em v-if="row.hint">{{ row.hint }}</em>
    </article>
  </main>
</template>
<style scoped>
main { padding:16px; max-width:720px; margin:auto; color:#15263e; }
h1 { font-size:20px; }
section,article { display:flex; align-items:center; flex-wrap:wrap; gap:8px; padding:14px; border-bottom:1px solid #dae3ee; }
section { background:#f0f6ff; } strong { margin-left:auto; } em { color:#b13c19; }
</style>`;
}

export function modelFor(item) {
  const calls=[];
  let draft=0;
  const message='我会制作'+item.title+'，将主读数和分项列在同一页。';
  async function generate(request) {
    const {stage,file,source,dialogue}=request;
    const record={stage,file,receipt:item.id+'-'+calls.length,tokens:100};
    calls.push(record);
    await request.onUsage?.({id:record.receipt,tokens:{input:60,output:30,reasoning:10},reason:'stop'});
    if (stage==='dialogue') return dialogue.edit(dialogue.input.message,dialogue.signal,message);
    if (stage==='plan') return {intent:'edit',message,tasks:[{kind:'patch',file:home,data:'none',instruction:message}]};
    assert.equal(stage,'patch');
    assert.equal(file,home);
    if (draft) {
      const text=JSON.stringify([request.message,request.instruction,request.history,request.task,request.goal]);
      const target=item.expect[draft-1];
      record.diagnostic=text.match(/数据核对「[^」]+」[^。]{1,160}/gu)?.slice(0,10) || [];
      assert.ok(target && record.diagnostic.some(note=>note.includes('「'+target.label+'」') && note.includes(target.check)),
        '未收到指定字段的诊断 '+JSON.stringify(record.diagnostic));
    }
    const after=candidate(item,item.drafts[draft++]);
    return {changes:[{before:source,after}]};
  }
  generate.calls=calls;
  return generate;
}
// end
