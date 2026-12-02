<!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
<script setup>
import { nextTick, onMounted, provide, ref, shallowRef, watch } from 'vue';
import AssistantReply from '../assistant/AssistantReply.vue';
import AssistantCodeBlock from '../assistant/AssistantCodeBlock.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
import QueryActivity from '../assistant/QueryActivity.vue';
// end

// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
const props = defineProps({
  turns: {type:Array, required:true}, emptyText:String,
  loadHistory:Function, earlier:Boolean, loading:Boolean, loadError:String,
});
defineEmits(['open-source']);
const history = ref();
const reader = ref();
const block = shallowRef(null);
let followLatest = true;
let prepending = false;
let opener;

function rememberScroll() {
  if (prepending) return;
  const node = history.value;
  followLatest = node.scrollHeight - node.clientHeight - node.scrollTop < 32;
}
function scrollToLatest() {
  const node = history.value;
  if (node) node.scrollTop = node.scrollHeight;
}
async function loadEarlier() {
  if (prepending || props.loading) return;
  const node = history.value;
  const anchor = node.querySelector('[data-turn]');
  const offset = anchor?.getBoundingClientRect().top;
  prepending = true;
  try {
    await props.loadHistory();
    await nextTick();
    if (anchor?.isConnected) node.scrollTop += anchor.getBoundingClientRect().top - offset;
    else scrollToLatest();
  } finally { prepending = false; }
  rememberScroll();
}
onMounted(scrollToLatest);
watch([() => props.turns.at(-1)?.roundId, () => props.turns.length,
  () => props.turns.at(-1)?.status, () => props.turns.at(-1)?.steps?.length, () => props.turns.at(-1)?.preview],
  ([last], [previous]) => {
    if (!prepending && (followLatest || last !== previous)) scrollToLatest();
  }, {flush:'post'});
// end

function closeReader() {
  if (reader.value?.open) reader.value.close();
}
provide('kfAssistantCodeReader', {
  async open(source, button) {
    block.value = source;
    opener = button;
    await nextTick();
    if (!reader.value?.isConnected || block.value !== source) return;
    reader.value.showModal();
    reader.value.querySelector('[data-close-code]')?.focus();
  },
  close: closeReader,
  release(source) { if (source === block.value) closeReader(); },
});
function readerClosed() {
  block.value = null;
  if (opener?.isConnected) opener.focus({preventScroll:true});
  opener = undefined;
}
</script>
<template>
  <div ref="history" class="history" role="log" aria-label="开发对话记录" @scroll.passive="rememberScroll">
    <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
    <button v-if="earlier || loadError" type="button" class="more-history" :disabled="loading" @click="loadEarlier">{{ loadError ? loadError + ' · 重试' : '加载更早的对话' }}</button>
    <p v-if="loading && !turns.length" class="empty" role="status">正在读取对话…</p>
    <p v-if="!turns.length && !loading && !loadError" class="empty">{{ emptyText }}</p>
    <template v-for="turn in turns" :key="turn.roundId + turn.role">
      <div v-if="turn.role === 'topic'" data-turn class="topic-divider" role="separator">新话题</div>
      <article v-else data-turn class="turn">
    <!-- end -->
      <div v-if="turn.role === 'user'" class="question"><AssistantReply :text="turn.text" /></div>
      <template v-else>
        <div class="reply-author"><span class="kf-mark reply-mark" aria-hidden="true">KF</span><strong>KF 助手</strong></div>
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端对话进度 -->
        <QueryActivity v-if="turn.steps" :steps="turn.steps" :status="turn.status"
          :created="turn.created" :completed-at="turn.completedAt" />
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端流式改稿 -->
        <AssistantReply v-if="turn.text || turn.preview?.message" :text="turn.text || turn.preview.message" />
        <AssistantCodeBlock v-for="(block, i) in (turn.blocks || turn.preview?.blocks)" :key="i" :code="block.code"
          :language="block.file.split('.').at(-1)" :title="block.file" />
        <!-- end -->
        <!-- end -->
        <button v-if="turn.file" type="button" class="source-link" :title="turn.file"
          @click="$emit('open-source', turn.file)">{{ turn.file.split('/').at(-1) }} ↗</button>
      </template>
      </article>
    <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
    </template>
    <!-- end -->
  </div>
  <dialog ref="reader" class="code-reader" aria-label="展开代码" @close="readerClosed">
    <AssistantCodeBlock v-if="block" :code="block.code" :language="block.language" :title="block.title" reading />
  </dialog>
</template>
<style scoped>
.history { flex:1; min-height:0; min-width:0; overflow:auto; padding:16px var(--chat-inset,16px); color:#202733; font:14px/1.6 system-ui,sans-serif; }
/* modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 */
.history { overflow-anchor:none; }
.more-history { display:block; margin:0 auto 12px; padding:4px 10px; border:0; background:transparent; color:#486381; font:inherit; font-size:12px; cursor:pointer; }
.topic-divider { display:flex; align-items:center; gap:10px; margin:20px 0; color:#637085; font-size:12px; }
.topic-divider::before,.topic-divider::after { content:''; flex:1; height:1px; background:#e0e5ed; }
/* end */
.empty { margin:0; color:#606b7a; }
.turn + .turn { margin-top:18px; }
.source-link { margin-top:6px; padding:0; border:0; background:none; color:#315ed6; cursor:pointer; font:inherit; font-size:13px; }
.source-link:hover { text-decoration:underline; }
.code-reader { box-sizing:border-box; width:min(840px,calc(100vw - 36px)); height:min(620px,calc(100dvh - 60px));
  padding:0; border:1px solid #bdc5d0; border-radius:10px; overflow:hidden; }
.code-reader[open] { display:flex; flex-direction:column; }
.code-reader::backdrop { background:#18223759; }
</style>
<style scoped src="../assistant/assistant-message.css"></style>
<!-- end -->
