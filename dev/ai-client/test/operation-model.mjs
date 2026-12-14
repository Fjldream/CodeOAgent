// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
// Self-contained so the isolated worker can load this file as simulator.mjs.
import assert from 'node:assert/strict';

const home = 'src/views/home/HomePage.vue';
const detail = 'src/views/details/DetailPage.vue';
const registry = 'src/router/pages.js';
const literal = value => JSON.stringify(value).replaceAll('<', '\\u003c');

export function operationTask(input) {
  const {id, title, metric, action, expect, items, fault, navigationOnly} = input;
  assert.match(id, /^[A-Z][A-Z0-9_-]{1,19}$/i);
  assert.doesNotMatch(id, /^F\d{2}$/);
  for (const text of [title, metric, action, expect, ...items]) assert.ok(typeof text === 'string' && text.trim());
  assert.ok(['identity', 'back', 'filter', 'pagination', 'action', 'wrong-result', 'none'].includes(fault));
  assert.ok(!navigationOnly || ['back', 'action', 'wrong-result', 'none'].includes(fault));
  const unit = input.unit || '件';
  const records = items.map((name, index) => ({name, amount: input.values?.[index] ?? (index + 1) * 3}));
  assert.equal(new Set(items).size, items.length);
  assert.ok(records.every(row => Number.isFinite(row.amount)));
  const keyword = input.keyword || items[0].slice(0, 2);
  if (!navigationOnly) {
    assert.ok(items.length >= 5 && items.slice(0, 4).every(name => name.includes(keyword)));
    assert.ok(items.some(name => !name.includes(keyword)));
  }
  const initial = navigationOnly ? records : records.slice(0, 2);
  const goal = navigationOnly ? '用导航的「详情」进入详情页，点「返回列表」回到首页。' :
    '按名称搜索，每页两条，点每行的「查看详情」显示对应名称和数量，返回列表后保留筛选和页码。';
  const prompt = input.prompt || '做一个' + title + '模拟页，展示' + metric + '和明细。' + goal +
    '点击「' + action + '」按钮后显示「' + expect + '」。';
  return {...input, kind: 'simple', prompt, records, unit, keyword, multipage: !!(navigationOnly || input.multipage),
    value: records.reduce((sum, row) => sum + row.amount, 0),
    items: initial.map(row => row.name), values: initial.map(row => row.amount)};
}

function proposal(item, message) {
  const tasks = [{kind: 'patch', file: home, data: 'none', instruction: message}];
  if (item.multipage) tasks.push(
    {kind: 'create', role: 'page', file: detail, data: 'none', instruction: '新增详情页，提供返回列表入口。'},
    {kind: 'patch', file: registry, data: 'none', instruction: '登记详情路由，保留首页。'},
  );
  // Intentionally no checks, hidden selectors or data attributes for the product.
  return {intent: 'edit', message, tasks};
}

function registration() {
  return {changes: [
    {before: 'export const defaultPageId', after: "import DetailPage from '../views/details/DetailPage.vue';\n\nexport const defaultPageId"},
    {before: 'component: HomePage },', after: "component: HomePage },\n  { id: 'detail', title: '详情', component: DetailPage },"},
  ]};
}

const routing = `import {usePageNavigation} from '../../composables/usePageNavigation.js';
const {navigate} = usePageNavigation();`;
const styles = `<style scoped>
main { max-width: 760px; margin: auto; padding: 16px; overflow-wrap: anywhere; }
h1 { font-size: 22px; }
.summary,.record,.pager { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px; }
.summary { background: #edf5ff; border-radius: 8px; margin-bottom: 12px; }
.metric-label,.name { flex: 1 1 90px; }
.record { border-bottom: 1px solid var(--app-border); }
.pager { justify-content: center; }
input { border: 1px solid var(--app-border); padding: 8px; border-radius: 5px; max-width: 100%; box-sizing: border-box; }
</style>`;

function homeSource(item) {
  const showDetail = item.multipage ?
    "navigate('detail', {row, keyword: keyword.value, page: page.value});" : 'selected.value = row;';
  const list = item.navigationOnly ? 'const visible = rows;' : `
const keyword = ref(props.filters?.keyword || '');
const page = ref(props.filters?.page || 1);
const matches = computed(() => rows.filter(row => row.name.includes(keyword.value.trim())));
const count = computed(() => Math.max(Math.ceil(matches.value.length / 2), 1));
const visible = computed(() => matches.value.slice((page.value - 1) * 2, page.value * 2));
function showDetail(row) {
  ${showDetail}
}`;
  return `<script setup>
import {computed, ref} from 'vue';
${item.multipage ? routing : ''}
const props = defineProps({filters: Object});
const title = ${literal(item.title)};
const rows = ${literal(item.records)};
const metric = ${literal(item.metric)};
const unit = ${literal(item.unit)};
const action = ${literal(item.action)};
const result = ref('');
const selected = ref(null);
function inspect() {
  result.value = ${literal(item.expect)};
}
${list}
${item.multipage ? '' : `function goBack() {
  selected.value = null;
}`}
</script>
<template>
  <main>
    <h1>{{ title }}</h1>
    ${item.multipage ? '' : `<section v-if="selected">
      <h2>{{ selected.name }}</h2>
      <p>{{ selected.amount }} {{ unit }}</p>
      <el-button @click="goBack">返回列表</el-button>
    </section>`}
    <section ${item.multipage ? '' : 'v-else'}>
      <div class="summary">
        <span class="metric-label">{{ metric }}</span>
        <strong class="metric-value">${item.value}</strong>
        <span class="unit">{{ unit }}</span>
      </div>
      ${item.navigationOnly ? '' : '<input type="search" aria-label="关键词" placeholder="搜索名称" v-model="keyword" @input="page = 1">'}
      <article v-for="row in visible" :key="row.name" class="record">
        <span class="name">{{ row.name }}</span>
        <strong class="value">{{ row.amount }}</strong>
        <span class="unit">{{ unit }}</span>
        ${item.navigationOnly ? '' : '<el-button @click="showDetail(row)">查看详情</el-button>'}
      </article>
      ${item.navigationOnly ? '' : `<div class="pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button>
        <span>第 {{ page }} / {{ count }} 页</span>
        <el-button :disabled="page >= count" @click="page++">下一页</el-button>
      </div>`}
      <el-button type="primary" @click="inspect">{{ action }}</el-button>
      <p v-if="result" role="status">{{ result }}</p>
    </section>
  </main>
</template>
${styles}`;
}

function detailSource(item) {
  return `<script setup>
${routing}
const props = defineProps({filters: Object});
const title = ${literal(item.title + '详情')};
const row = props.filters?.row || ${literal(item.records[0])};
const unit = ${literal(item.unit)};
function goBack() {
  navigate('home', props.filters);
}
</script>
<template>
  <main>
    <h1>{{ title }}</h1>
    <h2>{{ row.name }}</h2>
    <p>{{ row.amount }} {{ unit }}</p>
    <el-button @click="goBack">返回列表</el-button>
  </main>
</template>
${styles}`;
}

// Corrupt one line only, and allow only its inverse for the corresponding diagnosis.
function mutation(item) {
  const back = 'selected.value = null;';
  const action = 'result.value = ' + literal(item.expect) + ';';
  const values = {
    identity: [home, 'showDetail(row)"', 'showDetail(rows[(rows.indexOf(row) + 1) % rows.length])"', '详情'],
    back: item.multipage ? [detail, "navigate('home', props.filters);", "navigate('detail', props.filters);", '返回'] :
      [home, back, 'return;', '返回'],
    filter: item.multipage ? [detail, "navigate('home', props.filters);", "navigate('home', {page: props.filters.page});", '筛选'] :
      [home, back, back + " keyword.value = '';", '筛选'],
    pagination: item.multipage ? [detail, "navigate('home', props.filters);", "navigate('home', {keyword: props.filters.keyword});", '分页'] :
      [home, back, back + ' page.value = 1;', '分页'],
    action: [home, action, 'return;', item.action],
    'wrong-result': [home, action, "result.value = '暂无可展示的内容';", item.action],
  };
  if (!values[item.fault]) return;
  const [file, correct, wrong, marker] = values[item.fault];
  return {file, correct, wrong, marker};
}

export function modelFor(item) {
  const calls = [];
  const fault = mutation(item);
  const drafted = new Set();
  const message = '我会制作' + item.title + '，提供明细、详情、返回和' + item.action + '操作。';
  let repaired = false;
  async function generate(request) {
    const {stage, file, source, dialogue} = request;
    const record = {stage, file, receipt: item.id + '-' + calls.length, tokens: 100};
    calls.push(record);
    await request.onUsage?.({id: record.receipt, tokens: {input: 60, output: 30, reasoning: 10}, reason: 'stop'});
    if (stage === 'dialogue') return dialogue.edit(dialogue.input.message, dialogue.signal, message);
    if (stage === 'plan') return proposal(item, message);
    if (drafted.has(file)) {
      const text = JSON.stringify([request.message, request.instruction, request.history, request.task, request.goal]);
      record.diagnostic = text.match(/业务操作核对[^。\\]{1,280}/gu)?.slice(0, 6) || [];
      assert.ok(fault && !repaired && file === fault.file && stage === 'patch', '重复生成或修复文件不符 ' + file);
      assert.ok(record.diagnostic.some(note => note.includes(fault.marker)), '诊断未命中 ' + fault.marker);
      assert.equal(source.split(fault.wrong).length, 2, '故障代码未保留或不唯一');
      repaired = true;
      record.repaired = item.fault;
      return {changes: [{before: fault.wrong, after: fault.correct}]};
    }
    drafted.add(file);
    if (file === registry && stage === 'patch') return registration();
    assert.ok((file === home && stage === 'patch') || (file === detail && stage === 'create'));
    let candidate = file === detail ? detailSource(item) : homeSource(item);
    if (fault?.file === file) {
      assert.equal(candidate.split(fault.correct).length, 2, '故障注入目标不唯一');
      candidate = candidate.replace(fault.correct, fault.wrong);
      record.injected = item.fault;
    }
    return stage === 'create' ? {source: candidate} : {changes: [{before: source, after: candidate}]};
  }
  generate.calls = calls;
  return generate;
}
// end
