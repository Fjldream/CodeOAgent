<!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
<script>
// modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
// The project owns the conversation even while code mode unmounts this view.
const fileExpansionByConversation = new WeakMap();
// end
</script>
<script setup>
// modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
import { computed, nextTick, onMounted, provide, reactive, ref, shallowRef, watch } from 'vue';
// end
import AssistantReply from '../assistant/AssistantReply.vue';
import AssistantCodeBlock from '../assistant/AssistantCodeBlock.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import QueryActivity from '../assistant/QueryActivity.vue';
import ReferencePicture from '../ai-client/ReferencePicture.vue';
// end
// end

// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
const props = defineProps({
  turns: {type:Array, required:true}, emptyText:String,
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
  unsavedEditRound:String,
// end
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
  loadHistory:Function, earlier:Boolean, loading:Boolean, loadError:String, busy:Boolean,
// end
});
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
defineEmits(['open-source','locate-file','choose','open-picture']);
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
const expandedFiles = computed(() => {
  if (!fileExpansionByConversation.has(props.turns))
    fileExpansionByConversation.set(props.turns, reactive({}));
  return fileExpansionByConversation.get(props.turns);
});
// end
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
function applied(turn) {
  return turn.status === 'completed' && !!turn.changedFiles?.length;
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
function activityTitle(turn, phase) {
  const current = turn.steps.at(-1);
  if (turn.status === 'active') {
    if (current?.label === '模型处理') return '模型正在处理';
    if (['规划修改范围','识别参考图并规划改稿','组织答复','编写新文件','修改文件'].includes(current?.label))
      return '模型正在处理 · ' + current.label;
    if (current?.label === '生成文件改动' && current.detail)
      return '正在生成 ' + current.detail.split('/').at(-1);
  }
  if (['failed','interrupted'].includes(turn.status) && current)
    return phase + ' · ' + current.label;
  return phase;
}
// end
function fileRows(turn) {
  // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
  let rows = turn.blocks;
  let currentFile;
  if (!rows && turn.preview) {
    const blocks = turn.preview.blocks || [];
    const fragments = new Map();
    for (const {file, code} of blocks) {
      if (!fragments.has(file)) fragments.set(file, []);
      fragments.get(file).push(code);
    }
    rows = Array.from(fragments, ([file, parts]) => ({file, code:parts.join('\n\n')}));
    if (turn.status === 'active') {
      currentFile = turn.preview.currentFile || blocks.at(-1)?.file;
      if (currentFile && !fragments.has(currentFile)) rows.push({file:currentFile});
    }
  }
  if (!rows?.length) rows = turn.file ? [{file:turn.file}] : [];
  return rows.map(row => {
    const choice = expandedFiles.value[turn.roundId + '/' + row.file];
    let mode = 'closed';
    if (choice === true) mode = 'full';
    else if (choice === undefined && row.file === currentFile) mode = 'tail';
    return {...row, mode};
  });
}
function toggleFile(turn, row) {
  expandedFiles.value[turn.roundId + '/' + row.file] = row.mode !== 'full';
}
// end
// end
const history = ref();
const reader = ref();
const block = shallowRef(null);
let followLatest = true;
let prepending = false;
let opener;

function rememberScroll() {
  if (prepending) return;
  const node = history.value;
  // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  if (!node) return;
  // end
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
    // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
    const fileKey = button?.closest('[data-chat-file]')?.dataset.chatFile;
    if (fileKey) expandedFiles.value[fileKey] = true;
    // end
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
      <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
      <div v-if="turn.role === 'user'" class="question-row">
        <span class="user-mark" aria-hidden="true"><i-ep-user/></span>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
        <div class="question">
          <ReferencePicture v-if="turn.reference?.thumbnail?.startsWith('data:image/jpeg;base64,')" :picture="turn.reference" @open="$emit('open-picture',$event)" />
          <AssistantReply :text="turn.text" />
        </div>
<!-- end -->
      </div>
      <!-- end -->
      <template v-else>
        <div class="reply-author"><span class="kf-mark reply-mark" aria-hidden="true">KF</span><strong>KF 助手</strong></div>
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态 -->
        <QueryActivity v-if="turn.steps" :steps="turn.steps" :status="turn.status" :created="turn.created"
          :completed-at="turn.completedAt" :has-details="applied(turn)" :class="{'turn-failed': turn.status === 'failed'}">
          <template #summary="{active,phase,duration}">
            <span v-if="phase" aria-live="polite">{{ activityTitle(turn, phase) }}</span>
            <span v-if="phase && duration" aria-hidden="true">·</span>
            <span v-if="duration">{{ active ? '已用' : '用时' }} {{ duration }}</span>
            <span v-if="applied(turn)">· 已改 {{ turn.changedFiles.length }} 个文件</span>
          </template>
          <template v-if="applied(turn)" #details>
            <div class="activity-files" aria-label="本轮已改文件">
              <strong>已改文件</strong>
              <button v-for="path in turn.changedFiles" :key="path" type="button" @click="$emit('open-source',path)">
                {{ path }}
              </button>
            </div>
          </template>
        </QueryActivity>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端对话进度 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端流式改稿 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新 -->
        <div class="reply-body" :class="{ 'edit-receipt': applied(turn) }" :aria-label="applied(turn) ? '改稿结果' : undefined">
          <AssistantReply :text="turn.text || turn.preview?.message || ''" />
          <template v-if="applied(turn)">
            <strong>本轮改稿完成</strong>
            <p v-if="unsavedEditRound && turn.roundId === unsavedEditRound">预览已更新。要保留这次修改，请点右上角「保存草稿」。</p>
          </template>
        </div>
<!-- end -->
        <div v-if="turn.status!=='active' && turn.clarification?.options?.length && turn===turns.at(-1)" class="clarification-options" role="group" aria-label="选择回答">
          <button v-for="option in turn.clarification.options" :key="option.value" type="button" :disabled="busy" @click="$emit('choose',option)">
            <span>{{ option.label }}</span><small v-if="option.detail">{{ option.detail }}</small>
          </button>
        </div>
<!-- end -->

        <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随 -->
        <div v-for="item in fileRows(turn)" :key="item.file" :data-chat-file="turn.roundId + '/' + item.file" class="result-file" :class="{ 'file-closed': item.mode === 'closed' }">
          <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
          <div class="file-actions">
            <button class="file-name" :title="item.file" :aria-label="item.file.split('/').at(-1) + ' ↗'" @click="$emit('open-source',item.file)">
              <i-ep-document aria-hidden="true"/><span>{{ item.file.split('/').at(-1) }}</span>
            </button>
            <button v-if="item.code != null" :aria-expanded="item.mode === 'full'" @click="toggleFile(turn,item)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 6-6 6 6 6m10-12 6 6-6 6m-3-15-4 18"/></svg>
              {{ item.mode === 'full' ? '收起代码' : item.mode === 'tail' ? '查看全部代码' : '查看代码' }}
            </button>
            <button v-if="turn.status==='completed' && item.file.endsWith('.vue')" @click="$emit('locate-file',item.file)">
              <i-ep-aim aria-hidden="true"/>定位到预览
            </button>
          </div>
          <!-- end -->
          <AssistantCodeBlock v-if="item.code != null && item.mode !== 'closed'" :code="item.code" :tail-lines="item.mode === 'tail' ? 6 : 0" :language="item.file.split('.').at(-1)" :title="item.file"/>
        </div>
        <!-- end -->
<!-- end -->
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
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 */
.result-file {margin-top:10px;border:1px solid #dee2e8;background:#f8f9fb;border-radius:7px;overflow:hidden}
.file-actions {display:flex;align-items:center;gap:6px;padding:7px}.file-actions button {border:0;background:transparent;color:#546175;cursor:pointer;font:inherit;font-size:12px;white-space:nowrap}.file-actions button:first-child {min-width:0;overflow:hidden;text-overflow:ellipsis;margin-right:auto;font-weight:600;color:#253348}

/* end */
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
<style scoped>
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 */
.history {
  --avatar-size: 32px;
  --message-gap: 11px;
  container: conversation / inline-size;
  padding-block: 24px 16px;
}
.question-row, .history .reply-author { display: flex; align-items: flex-start; gap: var(--message-gap); }
/* modified by jinlong.feng at 2026-12-03 智能客户端用户消息靠右 */
.question-row { flex-direction: row-reverse; }
/* end */
.history .reply-author { align-items: center; margin-bottom: 2px; }
.user-mark, .history .reply-author .reply-mark {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: var(--avatar-size);
  height: var(--avatar-size);
  border-radius: 10px;
}
.user-mark { color: #48576b; background: #f0f3f7; }
.user-mark svg { width: 16px; height: 16px; }
.history .reply-author .reply-mark { color: #1659ec; background: #edf3ff; font-size: 17px; }
.history .reply-author strong { font-size: 14px; }
.history .question {
  /* modified by jinlong.feng at 2026-12-03 智能客户端用户消息靠右 */
  min-width: 0;
  max-width: min(82%, calc(100% - var(--avatar-size) - var(--message-gap)));
  /* end */
  margin: 0;
  padding: 10px 14px;
  border-radius: 9px;
  background: #f0f3f7;
}
.turn + .turn { margin-top: 26px; }
/* modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新 */
.turn > .reply-body, .turn > .query-activity { margin-left: calc(var(--avatar-size) + var(--message-gap)); }
.turn :deep(span.activity-summary) { padding: 3px 1px; }
/* end */
.turn :deep(.answer p), .turn :deep(.answer p > span) { font-size: 14px; }
.turn > .query-activity { margin-top: 8px; }
.history .result-file { margin-top: 14px; border-color: #dce2ea; background: #f3f5f9; }
.history .file-actions { min-height: 38px; padding: 3px 6px; gap: 3px; }
.history .file-actions button {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 6px; border-radius: 5px; min-height: 30px; font-size: 13px;
}
.file-actions button:hover { color: #164cbd; background: #e5ebf5; }
.history .file-name span { overflow: hidden; text-overflow: ellipsis; font-size: inherit; }
.file-actions svg { flex: none; width: 16px; height: 16px; }
.file-actions button:focus-visible { outline: 2px solid #2769e6; }
@container conversation (max-width: 360px) {
  .question-row, .turn { --avatar-size: 28px; --message-gap: 7px; }
  .history .file-actions { flex-wrap: wrap; }
  .history .file-name { flex-basis: 100%; }
  /* modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随 */
  .history .file-closed .file-actions { flex-wrap: nowrap; }
  .history .file-closed .file-name { flex: 1 1 0; }
  /* end */
}
/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 */
.clarification-options { display:grid; gap:6px; margin:8px 0; }
.clarification-options button { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; padding:7px 12px; border:1px solid var(--el-border-color); border-radius:4px; background:var(--el-bg-color); color:var(--el-text-color-primary); text-align:left; font:inherit; cursor:pointer; overflow-wrap:anywhere; }
.clarification-options button:hover, .clarification-options button:focus-visible { border-color:var(--el-color-primary); color:var(--el-color-primary); }
.clarification-options small { color:var(--el-text-color-secondary); }
/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新 */
.edit-receipt > strong { display: block; margin-top: 6px; font-size: 14px; }
.edit-receipt > p { margin: 4px 0 0; font-size: 13px; color: var(--el-text-color-regular); }
/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态 */
.activity-files { margin: 8px 0 6px 5px; padding-left: 12px; border-left: 1px solid #d5dfeb; display: grid; gap: 4px; }
.activity-files button { justify-self: start; text-align: left; overflow-wrap: anywhere; font: inherit; color: #325aa0; background: none; border: 0; padding: 0; cursor: pointer; }
.activity-files button:hover { text-decoration: underline; }
.turn-failed :deep(.activity-summary) { color: #975028; }
/* end */
</style>
<!-- end -->
