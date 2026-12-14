<!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { ArrowRight, ChatLineRound, Search } from '@element-plus/icons-vue';

const props = defineProps({
  plans: Array, api: Function, pendingCount: Number, busy: Boolean, chatId: String,
});
const emit = defineEmits(['open']);
const pendingOnly = defineModel('pendingOnly', { type: Boolean });
const query = defineModel('query', { type: String });
const field = ref(null);
const loading = ref(false);
const problem = ref('');
const rows = ref([]);
const before = ref('');
const retry = ref(0);
const keyword = computed(() => query.value.trim());
const active = computed(() => !!keyword.value || pendingOnly.value);
const conversations = computed(() => new Map(props.plans.flatMap(plan =>
  plan.chats.map(chat => [chat.id, { planId:plan.id, chatId:chat.id, name:plan.title+' / '+chat.title }]))));
const matchingTitles = computed(() => keyword.value && !pendingOnly.value
  ? [...conversations.value.values()].filter(chat => chat.name.toLowerCase().includes(keyword.value.toLowerCase()))
  : []);
const matches = computed(() => rows.value.filter(row => conversations.value.get(row.chatId)?.planId === row.planId));
const dateFormat = new Intl.DateTimeFormat('zh-CN', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
const when = value => Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '';
const disabled = chat => props.busy && props.chatId !== chat;
function highlight(excerpt) {
  const start = keyword.value ? excerpt.toLowerCase().indexOf(keyword.value.toLowerCase()) : -1;
  if (start < 0) return [excerpt];
  const end = start + keyword.value.length;
  return [excerpt.slice(0,start), excerpt.slice(start,end), excerpt.slice(end)];
}

let controller;
async function search(more = false) {
  const signal = controller.signal;
  loading.value = true;
  problem.value = '';
  try {
    const page = await props.api('history-search', {
      query:keyword.value, pendingOnly:pendingOnly.value, ...(more && {before:before.value}),
    }, signal);
    if (signal.aborted) return;
    rows.value = more ? [...rows.value,...page.results] : page.results;
    before.value = page.before;
  } catch (error) {
    if (!signal.aborted) problem.value = error.message || '搜索失败';
  } finally {
    if (!signal.aborted) loading.value = false;
  }
}

watch([keyword, pendingOnly, retry], (_, previous, onCleanup) => {
  const request = controller = new AbortController();
  rows.value = [];
  problem.value = '';
  before.value = '';
  loading.value = active.value;
  const timer = active.value && setTimeout(() => search(), keyword.value ? 240 : 0);
  onCleanup(() => {
    request.abort();
    clearTimeout(timer);
  });
}, {immediate:true});
onMounted(() => {
  if (!pendingOnly.value) field.value?.focus({preventScroll:true});
});
</script>

<template>
  <div class="history-search" role="search">
    <label>
      <Search aria-hidden="true"/>
      <input ref="field" type="search" v-model="query" maxlength="120" aria-label="跨会话搜索"
        :placeholder="pendingOnly ? '搜索待处理问答' : '搜索方案、对话或问答'"
        @keydown.esc.stop="query=''" />
    </label>
    <button type="button" class="scope" :aria-pressed="pendingOnly" @click="pendingOnly=!pendingOnly">
      仅看待处理{{ pendingCount ? ' '+pendingCount : '' }}
    </button>
  </div>
  <template v-if="active">
    <div v-if="busy" class="notice" role="status">当前回复结束后可切换其他会话。</div>
    <template v-if="matchingTitles.length">
      <h3>匹配对话</h3>
      <button v-for="chat in matchingTitles" :key="chat.chatId" type="button" class="result"
        :disabled="disabled(chat.chatId)" @click="emit('open',chat)">
        <ChatLineRound aria-hidden="true"/><span>{{ chat.name }}</span><ArrowRight aria-hidden="true"/>
      </button>
    </template>
    <h3 v-if="matches.length && !pendingOnly">匹配问答</h3>
    <button v-for="row in matches" :key="row.runId" type="button" class="result turn-result"
      :disabled="disabled(row.chatId)" @click="emit('open',row)">
      <span class="detail">
        <small><b v-if="row.pending && !pendingOnly">待处理</b>{{ row.source }} · {{ when(row.created) }}</small>
        <span><template v-for="(piece,index) in highlight(row.excerpt)" :key="index"><mark v-if="index===1">{{piece}}</mark><template v-else>{{piece}}</template></template></span>
        <small>{{ conversations.get(row.chatId).name }}</small>
      </span>
      <ArrowRight aria-hidden="true"/>
    </button>
    <div class="notice" aria-live="polite">
      <span v-if="loading">正在查找…</span>
      <template v-else-if="problem">{{ problem }} <button type="button" @click="retry++">重试</button></template>
      <button type="button" v-else-if="before" @click="search(true)">查看更多</button>
      <span v-else-if="!matchingTitles.length && !matches.length">{{ pendingOnly && !keyword ? '暂无待处理项' : '没有匹配结果，试试其他关键词。' }}</span>
    </div>
  </template>
</template>

<style scoped>
.history-search, .history-search label, .result { display: flex; align-items: center; gap: 8px; }
.history-search { position: sticky; top: 0; z-index: 1; background: white; flex-wrap: wrap; padding-block: 10px 13px; }
.history-search label { flex: 1 1 163px; min-width: 0; border: 1px solid var(--line); border-radius: 7px; padding: 5px 9px; color: var(--muted); }
.history-search label:focus-within { border-color: var(--blue); }
.history-search input { flex: 1; min-width: 0; font: inherit; padding: 0; color: var(--ink); background: transparent; border: 0; outline: 0; }
.history-search .scope { border-radius: 6px; padding: 5px 8px; color: var(--muted); font-size: 13px; }
.history-search .scope[aria-pressed=true], .history-search .scope:hover { color: var(--blue); background: var(--soft); }
button.result { width: 100%; white-space: normal; text-align: left; justify-content: flex-start; padding: 9px; font-size: 14px; line-height: 1.55; border-radius: 7px; }
.result:not(:disabled):hover { background: #f3f6fb; }
.result > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.result svg, .history-search svg { width: 15px; height: 15px; flex: none; color: var(--muted); }
.turn-result + .turn-result { border-top: 1px solid var(--line); }
.detail { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
.detail small { color: var(--muted); font-size: 12px; }
.detail b { color: var(--blue); font-weight: 500; margin-right: 7px; }
.detail mark { background: #e3edff; color: #144cbe; border-radius: 3px; }
h3 { margin-block: 10px 4px; }
.notice { padding: 6px; color: var(--muted); font-size: 13px; }
.notice button { color: var(--blue); }
</style>
<!-- end -->
