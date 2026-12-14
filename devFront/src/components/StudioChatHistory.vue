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
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
import { onBeforeUnmount } from 'vue';
import { Bottom, CopyDocument } from '@element-plus/icons-vue';
// end
// end
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import MessageActions from './MessageActions.vue';
import QuoteSelection from './QuoteSelection.vue';
// end
import AssistantReply from '../assistant/AssistantReply.vue';
// modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划
import {RefreshRight, VideoPlay} from '@element-plus/icons-vue';
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
import {Check, CircleCheck, TopRight} from '@element-plus/icons-vue';
// end
import {generationSteps, turnChanges} from '../ai-client/studio-turn-changes.js';
// end
// end
// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
import {attemptEvidence,canResumeTurn} from '../ai-client/studio-chat-progress.js';
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
import {repairResumeLabel} from '../ai-client/candidate-repair.js';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import StudioTaskMeter from '../ai-client/StudioTaskMeter.vue';
// end
// end
// end
// end
import AssistantCodeBlock from '../assistant/AssistantCodeBlock.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
import QueryActivity from '../assistant/QueryActivity.vue';
import StudioProcessSteps from './StudioProcessSteps.vue';
// end
import { liveStudioPhase } from '../ai-client/studio-chat-progress.js';
// end
import ReferencePicture from '../ai-client/ReferencePicture.vue';
// end
// end

// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
const props = defineProps({
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  editing:Boolean, interactionBlocked:Boolean,
  // end
  turns: {type:Array, required:true}, emptyText:String,
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  unsavedEditRound:String, savingRound:String, savedRound:String,
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  matchingRound:String, canViewChange:Boolean, undoBusy:Boolean,
  // end
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
  loadHistory:Function, earlier:Boolean, loading:Boolean, loadError:String, busy:Boolean,
// end
});
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
defineEmits(['edit-message','cite','open-source','locate-file','choose','open-picture','continue-repair','stop-task','view-change','compare-change','undo-change','save-draft']);
// end
// end
// end
// end
// end
// end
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
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
const receiptClock = new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
// end
function applied(turn) {
  return turn.status === 'completed' && !!turn.changedFiles?.length;
}
// end
// modified by jinlong.feng at 2026-12-12 对话界面细节统一
function activityTitle(turn) {
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  if (turn.usage?.pause && turn.status==='interrupted') {
    if (!canResumeTurn(turn,props.turns)) return props.turns.some(item=>item.stoppedMeter===turn.usage.id) ? '已停止' : '已接回';
    return '已暂停';
  }
  // end
  if (turn.status === 'waiting') return turn === props.turns.at(-1) ? '等待你回答' : '已提出问题';
  if (turn.status === 'interrupted' && turn.resume?.taskId) return '已断开连接';
  const current = turn.steps?.at(-1);
  if (turn.status === 'interrupted' && current) return '已中断 · ' + current.label;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  if (turn.status === 'completed') return turn[turnChanges]?.reverted ? '已撤销' : '已完成';
  if (turn.status !== 'active') return '';
  if (current?.category === 'write' && !turn[liveStudioPhase])
    return turn.preview?.currentFile?.endsWith('.vue') ? '正在生成组件' : '正在生成文件';
  // end
  if (turn[liveStudioPhase]) return turn[liveStudioPhase];
  if (!current) return '等待回复';
  if (current.label === '准备工程上下文' || current.label === '核对工程草稿') return '正在核对工程草稿';
  if (current.label === '模型处理') return '模型正在处理';
  if (['编写新文件', '修改文件', '生成文件改动', '收到代码片段，等待校验'].includes(current.label)) {
    const filename = (current.detail || turn.preview?.currentFile || '').split('/').at(-1);
    if (filename) return (current.label === '编写新文件' ? '正在编写 ' : '正在修改 ') + filename;
  }
  return '';
}
// end
function fileRows(turn) {
  // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  if (turn.status === 'active' && turn.editAnnouncement &&
      !turn.preview?.blocks?.some(block => block.code) && !turn.blocks?.length) return [];
  // end
  let rows = turn.blocks;
  // end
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
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  const pathsByName = new Map();
  for (const row of rows) {
    const name = row.file.split('/').at(-1);
    if (!pathsByName.has(name)) pathsByName.set(name, []);
    pathsByName.get(name).push(row.file);
  }
  // end
  return rows.map(row => {
    const choice = expandedFiles.value[turn.roundId + '/' + row.file];
    let mode = 'closed';
    if (choice === true) mode = 'full';
    else if (choice === undefined && row.file === currentFile) mode = 'tail';
    // modified by jinlong.feng at 2026-12-12 对话界面细节统一
    const parts = row.file.split('/');
    const matching = pathsByName.get(parts.at(-1));
    let directoryHint = '';
    if (matching.length > 1) {
      for (let depth = 2; depth <= parts.length; depth++) {
        const suffix = parts.slice(-depth).join('/');
        directoryHint = parts.slice(-depth, -1).join('/');
        if (matching.every(path => path === row.file || !path.endsWith('/' + suffix) && path !== suffix)) break;
      }
      if (!directoryHint) directoryHint = '.';
    }
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
    const diff = turn[turnChanges]?.changes[row.file];
    if (applied(turn) && diff?.lines.length && (choice === 'diff' || (choice === undefined &&
        row === rows.at(-1) && !rows.some(other => expandedFiles.value[turn.roundId + '/' + other.file] === true)))) mode = 'diff';
    const generating = turn.status === 'active' && currentFile === row.file &&
      turn.steps?.at(-1)?.category !== 'preview' &&
      !(turn.fileProgress?.total && turn.fileProgress.count === turn.fileProgress.total);
    return {...row, mode, directoryHint, diff, generating};
    // end
    // end
  });
}
// modified by jinlong.feng at 2026-12-12 对话界面细节统一
function fileGroupOpen(turn) {
  if (!applied(turn)) return true;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  const latest = props.turns.at(-1)?.roundId === turn.roundId;
  return expandedFiles.value[turn.roundId] ?? ((latest && !!turn[turnChanges]) ||
    turn.changedFiles.some(path => expandedFiles.value[turn.roundId + '/' + path] === true));
  // end
  // end
}
function toggleFileGroup(turn) {
  expandedFiles.value[turn.roundId] = !fileGroupOpen(turn);
}
// end
function toggleFile(turn, row) {
  // modified by jinlong.feng at 2026-12-12 对话界面细节统一
  if (applied(turn)) expandedFiles.value[turn.roundId] = true;
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  expandedFiles.value[turn.roundId + '/' + row.file] =
    row.mode === 'full' || row.mode === 'diff' ? false : row.diff?.lines.length ? 'diff' : true;
  // end
}
// end
// end
const history = ref();
const reader = ref();
const block = shallowRef(null);
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
const followLatest = ref(true);
const newContent = ref(false);
const sentRound = ref('');
const copyStatus = shallowRef(null);
let feedbackTimer;
let viewportObserver;
let observedTurn;
let pinnedTop;

function observeLastTurn() {
  const last = history.value?.lastElementChild;
  if (!viewportObserver || last === observedTurn) return;
  if (observedTurn) viewportObserver.unobserve(observedTurn);
  observedTurn = last;
  if (last) viewportObserver.observe(last);
}

async function copyReply(turn) {
  try {
    await navigator.clipboard.writeText(turn.text);
    copyStatus.value = {turn, message:'已复制'};
  } catch {
    copyStatus.value = {turn, message:'请手动复制'};
  }
  clearTimeout(feedbackTimer);
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  feedbackTimer = setTimeout(() => { copyStatus.value = null; }, 1500);
  // end
}
// end
let prepending = false;
let opener;

// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
function rememberScroll() {
  const node = history.value;
  if (prepending || !node?.clientHeight) return;
  // A scroll event scheduled by the previous append can arrive after the panel has resized.
  if (followLatest.value && node.scrollTop === pinnedTop) return;
  followLatest.value = node.scrollHeight - node.clientHeight - node.scrollTop < 8;
  pinnedTop = node.scrollTop;
  if (followLatest.value) newContent.value = false;
}
function scrollToLatest() {
  const node = history.value;
  followLatest.value = true;
  newContent.value = false;
  if (node?.clientHeight) {
    node.scrollTop = node.scrollHeight;
    pinnedTop = node.scrollTop;
  }
}
function jumpToLatest() {
  scrollToLatest();
  history.value?.focus({preventScroll:true});
}
// end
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
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
onMounted(() => {
  scrollToLatest();
  // Keep the last reply in view when the composer grows, or a narrow preview switches back to chat.
  viewportObserver = new ResizeObserver(entries => {
    const node = history.value;
    if (prepending || !node?.clientHeight) return;
    // Code tools and the receipt can acquire their final height after Vue's DOM flush.
    // Keep the reader's position on manual expansion and on an unreported upward scroll.
    if (node.scrollTop < pinnedTop || !followLatest.value) rememberScroll();
    if (!followLatest.value) return;
    if (observedTurn?.contains(document.activeElement) && !entries.some(entry => entry.target === node)) {
      pinnedTop = undefined;
      rememberScroll();
      return;
    }
    scrollToLatest();
  });
  viewportObserver.observe(history.value);
  observeLastTurn();
});
onBeforeUnmount(() => {
  viewportObserver?.disconnect();
  clearTimeout(feedbackTimer);
});
watch(() => {
  const last = props.turns.at(-1);
  return [last?.roundId, last?.status, last?.text, last?.steps?.length,
    last?.supplements?.length, last?.supplements?.at(-1)?.respondedAt,
    last?.preview, last?.preview?.message, last?.preview?.blocks?.at(-1)?.code,
    last?.editPlan, last?.planDraft, last?.editAnnouncement,
    // The preview and the save receipt can finish rendering after the final text.
    props.matchingRound, props.unsavedEditRound, props.savedRound, props.canViewChange];
}, ([round, status], [previous]) => {
  if (prepending) return;
  observeLastTurn();
  if (round !== previous && status === 'active') sentRound.value = round;
  // Streaming updates can arrive before the browser dispatches the user's scroll event.
  if (followLatest.value && history.value?.scrollTop < pinnedTop) rememberScroll();
  if (followLatest.value || round !== previous) scrollToLatest();
  else newContent.value = true;
}, {flush:'post'});
// end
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
  <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
  <div class="history-region">
  <div ref="history" class="history" role="log" tabindex="-1" aria-label="开发对话记录" @scroll.passive="rememberScroll">
    <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
    <QuoteSelection :disabled="busy || interactionBlocked" @cite="$emit('cite',$event)"/>
    <!-- end -->
  <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
    <button v-if="earlier || loadError" type="button" class="more-history" :disabled="loading" @click="loadEarlier">{{ loadError ? loadError + ' · 重试' : '加载更早的对话' }}</button>
    <p v-if="loading && !turns.length" class="empty" role="status">正在读取对话…</p>
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <slot v-if="!turns.length && !loading && !loadError" name="welcome">
      <p class="empty">{{ emptyText }}</p>
    </slot>
    <!-- end -->
    <template v-for="turn in turns" :key="turn.roundId + turn.role">
      <div v-if="turn.role === 'topic'" data-turn class="topic-divider" role="separator">新话题</div>
      <article v-else data-turn class="turn">
    <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
      <div v-if="turn.role === 'user'" class="question-row" :class="{'just-sent':turn.roundId === sentRound}">
      <!-- end -->
        <span class="user-mark" aria-hidden="true"><i-ep-user/></span>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
        <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
        <div class="question" style="position:relative">
          <MessageActions v-if="turn.text && !['开始实施','允许本次操作','拒绝本次操作','停止本次任务','接回任务'].includes(turn.text)"
            :text="turn.text" :disabled="busy || interactionBlocked || editing" @edit="$emit('edit-message',$event)"/>
          <!-- end -->
          <ReferencePicture v-if="turn.reference?.thumbnail?.startsWith('data:image/jpeg;base64,')" :picture="turn.reference" @open="$emit('open-picture',$event)" />
          <AssistantReply :text="turn.text" />
        </div>
        <!-- modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆 -->
        <slot name="question-action" :turn="turn"/>
        <!-- end -->
<!-- end -->
      </div>
      <!-- end -->
      <template v-else>
        <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
        <button v-if="turn.status === 'completed' && turn.text" class="copy-reply" type="button"
          :class="{'show-feedback': copyStatus?.turn === turn}"
          :title="copyStatus?.turn === turn ? copyStatus.message : '复制回复'"
          :aria-label="copyStatus?.turn === turn ? copyStatus.message : '复制回复'" @click="copyReply(turn)">
          <Check v-if="copyStatus?.turn === turn && copyStatus.message === '已复制'" aria-hidden="true"/>
          <CopyDocument v-else aria-hidden="true"/>
          <span v-if="copyStatus?.turn === turn" role="status">{{ copyStatus.message }}</span>
        </button>
        <!-- end -->
        <QueryActivity :steps="turn.steps" :status="turn.status" :created="turn.created"
          :completed-at="turn.completedAt" :phase-label="activityTitle(turn)"
          :result-label="applied(turn) ? '已改 ' + turn.changedFiles.length + ' 个文件' : ''"
          :has-details="applied(turn) || !!turn.failedAttempts?.length || turn.fileProgress?.total > 1 ||
            (turn.status === 'active' && !!(turn.preview?.message || turn.preview?.blocks?.length))">
          <template #steps><StudioProcessSteps v-if="turn.steps?.length" :steps="turn.steps" :status="turn.status"/></template>
          <template #details>
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
            <p v-if="applied(turn) && (turn.editAnnouncement || turn.editPlan)" aria-label="改稿前说明">{{ turn.editAnnouncement || turn.editPlan }}</p>
            <!-- end -->
            <div v-if="turn.fileProgress?.total > 1 && !applied(turn)" class="activity-files">
              <span>已生成 {{ turn.fileProgress.count }}/{{ turn.fileProgress.total }} 个文件</span>
              <span v-if="turn.status === 'active' && turn.resume?.taskId">可离开后接回</span>
            </div>
            <p v-if="turn.status === 'active' && (turn.preview?.message || turn.preview?.blocks?.length)">改动尚未应用</p>
            <div v-if="turn.failedAttempts?.length" class="activity-files" aria-label="各次失败原因">
              <strong>各次失败原因</strong>
              <div v-for="attempt in turn.failedAttempts" :key="attempt.number">
                第 {{ attempt.number }} 次 · {{ attempt.file }} · {{ attempt.reason }}
                <small>{{ attemptEvidence(attempt) }}</small>
              </div>
            </div>
            <div v-if="applied(turn)" class="activity-files" aria-label="本轮已改文件">
              <strong>已改文件</strong>
              <button v-for="path in turn.changedFiles" :key="path" type="button" @click="$emit('open-source',path)">
                {{ path }}
              </button>
            </div>
          </template>
        </QueryActivity>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈 -->
        <!-- modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈 -->
        <!-- modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <p v-if="!applied(turn) && !turn.editAnnouncement && (turn.editPlan || (turn.status === 'active' && turn.planDraft))" class="edit-plan"
          aria-label="本轮修改计划">{{ turn.editPlan || turn.planDraft }}</p>
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端对话进度 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端流式改稿 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新 -->
        <div class="reply-body" :class="{ 'edit-receipt': applied(turn) }" :aria-label="applied(turn) ? '改稿结果' : undefined">
<!-- modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正 -->
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑 -->
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文 -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端执行中补充 -->
          <div v-if="turn.supplements?.length" class="round-supplements" aria-label="本轮补充" aria-live="polite">
            <div v-for="(item,index) in turn.supplements" :key="index">
              <div class="supplement-message">{{ item.text }}</div>
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
              <details class="supplement-receipt">
                <summary>
                  <span v-if="item.respondedAt">{{ item.responseKind === 'plan' ? 'AI 已更新计划' : 'AI 已回复' }}</span>
                  <span v-else-if="turn.status !== 'active'">本轮已结束</span>
                  <span v-else-if="item.deliveredAt">AI 已接收</span>
                  <span v-else>工作台已收到 {{ receiptClock.format(item.receivedAt) }}</span>
                </summary>
                <small>
                  工作台已收到 {{ receiptClock.format(item.receivedAt) }}
                  <span v-if="item.deliveredAt"> · AI 已接收 {{ receiptClock.format(item.deliveredAt) }}</span>
                  <span v-if="item.respondedAt"> · {{ item.responseKind === 'plan' ? 'AI 已更新计划' : 'AI 已回复' }} {{ receiptClock.format(item.respondedAt) }}</span>
                  <span v-else> · {{ turn.status === 'active' ? '等待 AI 回应' : '本轮已结束' }}</span>
                </small>
              </details>
              <!-- end -->
              <p v-if="item.reply && item.reply !== turn.editAnnouncement && item.reply !== turn.editPlan && item.reply !== turn.text">{{ item.reply }}</p>
            </div>
          </div>
<!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <p v-if="!applied(turn) && turn.editAnnouncement" class="edit-announcement" aria-label="改稿前说明">{{ turn.editAnnouncement }}</p>
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复 -->
          <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
          <AssistantReply v-if="!turn.editAnnouncement || turn.status !== 'active'" :foldable="turn.status === 'completed'"
            v-model:expanded="expandedFiles['reply:' + turn.roundId]"
            :text="!turn.usage?.pause && turn.status === 'interrupted' && turn.resume?.taskId && !canResumeTurn(turn,turns) ? '已在后续对话接回任务。' : turn.text || (!turn.editAnnouncement && turn.preview?.message) || ''" />
          <!-- end -->
          <!-- end -->
          <!-- end -->
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断 -->
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑 -->
          <p v-if="turn.resume?.checkpoint && !turn.resume.taskId"><template v-if="turn.resume.checkpoint.files.length">已保留 {{ turn.resume.checkpoint.files.length }} 个候选文件（{{ turn.resume.checkpoint.files.map(path => path.split('/').at(-1)).join('、') }}）。</template><template v-else>修改计划已保留。</template>继续时从 {{ turn.resume.checkpoint.next.split('/').at(-1) }} 接着生成。</p>
          <!-- end -->
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑 -->
          <!-- modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划 -->
          <!-- modified by jinlong.feng at 2026-12-11 智能客户端按问题续修 -->
          <!-- modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复 -->
          <StudioTaskMeter v-if="turn.usage" :usage="turn.usage" :busy="busy"
            :actionable="!!turn.usage.pause && canResumeTurn(turn,turns)"
            @continue="$emit('continue-repair',turn.resume)" @stop="$emit('stop-task',turn)"/>
          <el-button v-if="!turn.usage?.pause && canResumeTurn(turn,turns)" class="resume-action" type="primary" native-type="button"
            :icon="turn.resume.taskId ? VideoPlay : RefreshRight" :disabled="busy"
            @click="$emit('continue-repair',turn.resume)">{{ repairResumeLabel(turn.resume) }}</el-button>
          <!-- end -->
          <!-- end -->
          <!-- end -->
          <!-- end -->
<!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <ol v-if="turn.status === 'active'" class="generation" aria-label="文件生成进度">
            <li v-for="item in generationSteps(turn)" :key="item.label" :class="item.state">
              <CircleCheck v-if="item.state === 'done'" aria-hidden="true"/>
              <span v-else class="stage-indicator" aria-hidden="true"></span>
              {{ item.label }} <span v-if="item.position">{{ item.position }}</span>
            </li>
          </ol>
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
          <template v-if="applied(turn) && !turn[turnChanges]?.reverted">
            <p v-if="turn.previewHint && (turn.previewHint.startsWith('在「运行预览」') || !turn[turnChanges])">{{ turn.previewHint }}</p>
            <div v-if="turn[turnChanges]" class="build-result">
              <CircleCheck aria-hidden="true"/>
              {{ turn[turnChanges].loginPage ? '外观校验通过' : '构建通过' }}
              <button v-if="matchingRound === turn.roundId && canViewChange" type="button" @click="$emit('view-change',turn)">
                查看效果 <TopRight aria-hidden="true"/>
              </button>
              <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
              <button v-if="matchingRound && matchingRound === turn.roundId" type="button"
                @click="$emit('compare-change',turn)">前后对比</button>
              <!-- end -->
            </div>
          </template>
          <!-- end -->
          <!-- end -->
        </div>
<!-- end -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板 -->
        <!-- 待答选项显示在当前话题的输入区。 -->
        <!-- end -->
<!-- end -->

        <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随 -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
        <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <details v-if="fileRows(turn).length" class="change-details" :class="{'file-group':applied(turn)}" :open="fileGroupOpen(turn)">
          <summary v-show="applied(turn)" @click.prevent="toggleFileGroup(turn)">
            <span>修改了 {{ turn.changedFiles?.length }} 个文件</span>
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
            <button v-if="matchingRound && turn.roundId === matchingRound && turn.roundId === unsavedEditRound"
              type="button" title="撤销本轮未保存的修改" :disabled="undoBusy"
              @click.stop.prevent="$emit('undo-change',turn)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 3 3 8l5 5M3 8h11a6 6 0 0 1 0 12H8"/>
              </svg>撤销本轮
            </button>
            <!-- end -->
          </summary>
          <AssistantCodeBlock
            v-for="item in fileRows(turn)" :key="item.file" :data-chat-file="turn.roundId + '/' + item.file"
            class="result-file" :class="{ 'file-closed': item.mode === 'closed', 'vue-file':item.file.endsWith('.vue') }"
            :code="item.code" :tail-lines="item.mode === 'tail' ? 6 : 0"
            :file-mode="item.mode" :directory-hint="item.directoryHint"
            :title="item.file" :language="item.file.split('.').at(-1)"
            :can-locate="turn.status === 'completed' && item.file.endsWith('.vue')"
            @open-source="$emit('open-source',item.file)" @toggle-file="toggleFile(turn,item)"
            @locate-file="$emit('locate-file',item.file)"
          >
            <template #file-status>
              <span v-if="item.diff" class="line-counts" :aria-label="'新增 ' + item.diff.added + ' 行，删除 ' + item.diff.removed + ' 行'">
                <span>+{{ item.diff.added }}</span><span>−{{ item.diff.removed }}</span>
              </span>
              <span v-else-if="item.generating" class="stage-indicator running" role="status" aria-label="正在生成"></span>
              <Check v-else-if="turn.status === 'active' && item.code" class="stream-check" aria-label="已接收"/>
            </template>
            <template #file-diff="{tokens,color}">
              <div class="line-diff" tabindex="0" aria-label="本轮代码差异">
                <div class="diff-lines">
                  <div v-for="line in item.diff.lines" :key="line.kind + line.number" class="diff-line" :class="line.kind">
                    <span class="line-index">{{ line.number }}</span>
                    <span class="line-sign">{{ line.kind === 'added' ? '+' : '−' }}</span>
                    <code><span v-for="(token,part) in tokens(line.text)" :key="part" :class="part % 2 ? color(token) : undefined" v-text="token"/></code>
                  </div>
                </div>
              </div>
            </template>
          </AssistantCodeBlock>
        </details>
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
        <div v-if="applied(turn) && matchingRound === turn.roundId &&
                   (unsavedEditRound === turn.roundId || savedRound === turn.roundId)"
             class="draft-receipt" role="status">
          <template v-if="savedRound === turn.roundId">
            <CircleCheck aria-hidden="true"/>已保存到工程草稿
          </template>
          <template v-else>
            <span class="draft-dot" aria-hidden="true"></span>
            {{ savingRound === turn.roundId ? '正在保存…' : '修改尚未保存' }}
            <button type="button" aria-label="保存当前工程草稿" title="保存当前工程的全部未保存修改"
              :disabled="undoBusy || !!savingRound" @click="$emit('save-draft', turn)">保存草稿</button>
          </template>
        </div>
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
<!-- end -->
      </template>
      </article>
    <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
    </template>
    <!-- end -->
  </div>
  <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
    <button v-if="!followLatest" type="button" class="jump-latest" @click="jumpToLatest">
      <Bottom aria-hidden="true"/>
      <span v-if="newContent" class="new-content">有新内容</span>回到最新
    </button>
  </div>
  <!-- end -->
  <dialog ref="reader" class="code-reader" aria-label="展开代码" @close="readerClosed">
    <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
    <AssistantCodeBlock v-if="block" :code="block.code" :language="block.language" :title="block.title"
      :directory-hint="block.directoryHint" reading />
    <!-- end -->
  </dialog>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 */
/* end */
.history { flex:1; min-height:0; min-width:0; overflow:auto; padding:16px var(--chat-inset,16px); color:#202733; font:14px/1.6 system-ui,sans-serif; }
/* modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 */
.history { overflow-anchor:none; }
.more-history { display:block; margin:0 auto 12px; padding:4px 10px; border:0; background:transparent; color:#486381; font:inherit; font-size:12px; cursor:pointer; }
.topic-divider { display:flex; align-items:center; gap:10px; margin:20px 0; color:#637085; font-size:12px; }
.topic-divider::before,.topic-divider::after { content:''; flex:1; height:1px; background:#e0e5ed; }
/* end */
.empty { margin:0; color:#606b7a; }
/* modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈 */
.turn > .edit-plan { margin:6px 0 4px calc(var(--avatar-size) + var(--message-gap)); color:inherit; white-space:pre-line; overflow-wrap:anywhere; }
/* end */
.turn + .turn { margin-top:18px; }
.source-link { margin-top:6px; padding:0; border:0; background:none; color:#315ed6; cursor:pointer; font:inherit; font-size:13px; }
.source-link:hover { text-decoration:underline; }
.code-reader { box-sizing:border-box; width:min(840px,calc(100vw - 36px)); height:min(620px,calc(100dvh - 60px));
  padding:0; border:1px solid #bdc5d0; border-radius:10px; overflow:hidden; }
.code-reader[open] { display:flex; flex-direction:column; }
.code-reader::backdrop { background:#18223759; }
/* modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 */
.change-details>summary{cursor:pointer;color:#4c607b;font-size:12px;padding:6px 0}
.change-details{min-width:0}
/* end */
/* modified by jinlong.feng at 2026-12-11 智能客户端执行中补充 */
.round-supplements {display:grid;gap:8px;margin:8px 0}
.supplement-message {width:fit-content;max-width:100%;margin-left:auto;padding:7px 12px;border-radius:8px;background:#edf2fa;white-space:pre-wrap;overflow-wrap:anywhere}
.round-supplements small {display:block;margin-top:4px;text-align:right;color:#586a80}
.round-supplements p {margin:4px 0;overflow-wrap:anywhere}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
@supports (interpolate-size: allow-keywords) {
  @media (prefers-reduced-motion: no-preference) {
    .change-details.file-group { interpolate-size: allow-keywords; }
    .change-details.file-group::details-content {
      block-size: 0;
      overflow: clip;
      transition: block-size 160ms ease-out, content-visibility 160ms allow-discrete;
    }
    .change-details.file-group[open]::details-content { block-size: auto; }
  }
}
/* end */
</style>
<style scoped src="../assistant/assistant-message.css">/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
@supports (interpolate-size: allow-keywords) {
  @media (prefers-reduced-motion: no-preference) {
    .change-details.file-group { interpolate-size: allow-keywords; }
    .change-details.file-group::details-content {
      block-size: 0;
      overflow: clip;
      transition: block-size 160ms ease-out, content-visibility 160ms allow-discrete;
    }
    .change-details.file-group[open]::details-content { block-size: auto; }
  }
}
/* end */
</style>
<style scoped>
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 */
.history {
  --avatar-size: 32px;
  --message-gap: 11px;
  container: conversation / inline-size;
  padding-block: 24px 16px;
}
.question-row { display: flex; align-items: flex-start; gap: var(--message-gap); }
/* modified by jinlong.feng at 2026-12-03 智能客户端用户消息靠右 */
.question-row { flex-direction: row-reverse; }
/* end */
.user-mark {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: var(--avatar-size);
  height: var(--avatar-size);
  border-radius: 10px;
}
.user-mark { color: #48576b; background: #f0f3f7; }
.user-mark svg { width: 16px; height: 16px; }
.history .question {
  /* modified by jinlong.feng at 2026-12-03 智能客户端用户消息靠右 */
  min-width: 0;
  /* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
  max-width: min(88%, calc(100% - var(--avatar-size) - var(--message-gap)));
  /* end */
  /* end */
  margin: 0;
  padding: 10px 14px;
  border-radius: 9px;
  background: #f0f3f7;
}
.turn + .turn { margin-top: 26px; }
/* modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新 */
/* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
.turn > .reply-body, .turn > .edit-plan { margin-inline-start: 29px; }
/* end */
/* end */
.turn :deep(.answer p), .turn :deep(.answer p > span) { font-size: 14px; }
/* modified by jinlong.feng at 2026-12-04 接回任务按钮与局部改稿规划 */
.reply-body .resume-action {
  margin-block: 8px 2px;
  min-height: 34px;
  padding-inline: 14px;
  border-radius: 6px;
  font-weight: 600;
}
.resume-action:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 3px;
}
/* end */
/* modified by jinlong.feng at 2026-12-12 对话界面细节统一 */
.history .result-file { margin: 6px 0 0; }
@container conversation (max-width: 360px) {
  .question-row, .turn { --avatar-size: 28px; --message-gap: 7px; }
}
/* end */
/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 */
.clarification-options { display:grid; gap:6px; margin:8px 0; }
.clarification-options button { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; padding:7px 12px; border:1px solid var(--el-border-color); border-radius:4px; background:var(--el-bg-color); color:var(--el-text-color-primary); text-align:left; font:inherit; cursor:pointer; overflow-wrap:anywhere; }
.clarification-options button:hover, .clarification-options button:focus-visible { border-color:var(--el-color-primary); color:var(--el-color-primary); }
.clarification-options small { color:var(--el-text-color-secondary); }
/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新 */
.edit-receipt > p { margin: 4px 0 0; font-size: 13px; color: var(--el-text-color-regular); }
/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态 */
.activity-files { margin: 8px 0 6px 5px; padding-left: 12px; border-left: 1px solid #d5dfeb; display: grid; gap: 4px; }
.activity-files button { justify-self: start; text-align: left; overflow-wrap: anywhere; font: inherit; color: #325aa0; background: none; border: 0; padding: 0; cursor: pointer; }
.activity-files button:hover { text-decoration: underline; }
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
@supports (interpolate-size: allow-keywords) {
  @media (prefers-reduced-motion: no-preference) {
    .change-details.file-group { interpolate-size: allow-keywords; }
    .change-details.file-group::details-content {
      block-size: 0;
      overflow: clip;
      transition: block-size 160ms ease-out, content-visibility 160ms allow-discrete;
    }
    .change-details.file-group[open]::details-content { block-size: auto; }
  }
}
/* end */
</style>
<!-- end -->
<style scoped>
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 */
.history {
  --avatar-size: 32px;
  --message-gap: 9px;
  --turn-mark-size: 27px;
  --turn-indent: 35px;
  --edit-blue: #0757ea;
  --edit-green: #049353;
  --file-border: #dce3ee;
  padding: 22px 18px 16px;
  color: #162238;
  font-family: inherit;
  font-size: 14px;
  line-height: 1.7;
}
.user-mark { background: #f0f3f8; border-radius: 50%; color: #2c405d; }
.user-mark svg { width: 17px; height: 17px; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.history .question {
  padding: 14px 16px;
  background: #edf1f7;
  border-radius: 10px;
  font-weight: 500;
  letter-spacing: normal;
}
.turn + .turn { margin-top: 26px; }
/* end */
.turn > .reply-body, .turn > .edit-plan { margin-inline-start: var(--turn-indent); }
.turn .edit-announcement { margin: 0; }
.turn .query-activity { margin-bottom: 7px; }
.turn :deep(.turn-heading:has(.activity-summary)) { grid-template-columns: var(--turn-mark-size) minmax(0,1fr); gap: 8px; align-items: center; }
.turn :deep(.turn-heading:has(.activity-summary) .turn-author) { display: none; }
.turn :deep(.turn-brand) { background: none; color: var(--edit-blue); font-size: 19px; font-weight: 850; }
.turn :deep(.activity-summary) { color: #5f6e83; font-size: 14px; gap: 6px; }
.turn :deep(.activity-text > span:first-child:not(.activity-duration)) { color: #101d33; font-size: 16px; line-height: 1.4; font-weight: 620; }
.turn :deep(.activity-failed .activity-text > span:first-child) { color: #ac3728; }
.turn :deep(.activity-summary:hover .activity-text > span:first-child) { color: var(--edit-blue); }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.turn :deep(.activity-summary svg) { width: 13px; height: 13px; stroke: currentColor; stroke-width: 32; }
.turn:has(.generation > li) :deep(.activity-summary[aria-expanded="false"] svg) { transform: rotate(90deg); }
.turn:has(.generation > li) :deep(.activity-summary[aria-expanded="true"] svg) { transform: rotate(-90deg); }
/* end */
.turn :deep(.activity-duration + span) { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
.turn :deep(.activity-detail) { margin-inline-start: var(--turn-indent); }
.turn :deep(.answer p), .turn :deep(.answer p > span), .edit-announcement, .turn > .edit-plan { font-size: 15px; line-height: 1.7; }
.question-row :deep(.answer p), .question-row :deep(.answer p > span) { font-size: 14px; }
.turn :deep(.answer:empty), .generation:empty { display: none; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.generation { list-style: none; padding: 0; margin: 9px 0 18px -8px; }
.generation li, .build-result { font-size: 15px; }
/* end */
.generation li, .build-result { display: flex; align-items: center; gap: 14px; min-height: 42px; position: relative; }
.generation li:not(:last-child)::after { content: ''; position: absolute; width: 1px; top: calc(50% + 12px); bottom: calc(-50% + 12px); left: 8px; background: #bdcee7; }
.generation li.running { color: var(--edit-blue); font-weight: 550; font-variant-numeric: tabular-nums; }
.generation li.waiting { color: #526078; }
.generation svg, .build-result > svg, .stream-check { flex: none; width: 18px; height: 18px; color: var(--edit-green); }
.stage-indicator { box-sizing: border-box; width: 15px; height: 15px; margin: 0 1.5px; border: 1.5px solid #b5c1d2; border-radius: 50%; flex: none; }
.running .stage-indicator, .stage-indicator.running {
  border: 2px solid #cadeff;
  border-top-color: var(--edit-blue);
  border-right-color: var(--edit-blue);
  animation: generating .9s linear infinite;
}
.running .stage-indicator { box-shadow: 0 0 0 3px #e1edff; }
@keyframes generating { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .running .stage-indicator, .stage-indicator.running { animation: none; }
}
/* modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 */
.build-result { margin: 11px 0 0 -9px; min-height: 32px; color: #36465b; gap: 4px 9px; flex-wrap: wrap; }
.build-result button { white-space: nowrap; }
/* end */
.build-result button, .change-details summary button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  border: 0;
  color: var(--edit-blue);
  background: transparent;
  cursor: pointer;
  font: inherit;
  font-weight: 550;
}
.build-result button::before { content: ''; height: 15px; width: 1px; background: var(--file-border); margin-right: 6px; }
.build-result button svg, .change-details summary svg { width: 16px; height: 16px; }
.build-result button:hover, .change-details summary button:hover { color: #003fb6; }
.change-details summary button:disabled { cursor: not-allowed; color: #8996a8; }
/* modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 */
.draft-receipt {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  margin-top: 7px;
  color: #53637a;
  font-size: 13px;
}
.draft-receipt svg { width: 16px; height: 16px; color: var(--edit-green); }
.draft-dot { width: 7px; height: 7px; margin-inline: 4px; border-radius: 50%; background: #c17a14; }
.draft-receipt button {
  margin-left: auto;
  padding: 4px 9px;
  border: 1px solid var(--file-border);
  border-radius: 6px;
  background: white;
  font: inherit;
  font-weight: 500;
  line-height: 20px;
  color: var(--edit-blue);
  cursor: pointer;
}
.draft-receipt button:hover:enabled { background: #eef5ff; border-color: #b6cff9; }
.draft-receipt button:focus-visible { outline: 2px solid var(--edit-blue); outline-offset: 1px; }
.draft-receipt button:disabled { color: #758499; cursor: default; }
/* end */
.change-details { margin: 14px 0 0; }
.change-details:not(.file-group) .result-file + .result-file { margin-top: 10px; }
.change-details.file-group {
  margin: 19px -6px 0;
  border: 1px solid #e1e7f1;
  border-radius: 10px;
  background: #fcfdff;
}
.change-details.file-group > summary {
  display: flex;
  min-height: 39px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 14px;
  color: #182337;
  /* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
  font-size: 16px;
  /* end */
  font-weight: 600;
  list-style: none;
}
.change-details.file-group > summary::-webkit-details-marker { display: none; }
.change-details.file-group > summary:hover > span { color: var(--edit-blue); }
.change-details.file-group:not([open]) > summary > span::before { content: '›'; display: inline-block; padding-right: 7px; font-size: 18px; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.change-details summary button { font-size: 15px; font-weight: 500; color: #475978; gap: 8px; }
.change-details summary button svg {
  width: 18px;
  height: 18px;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  fill: none;
}
/* end */
.history .result-file { margin: 0; border-color: var(--file-border); border-radius: 8px; background: #f8fafd; color: #162238; }
.history .file-group .result-file { background: transparent; border: 0; border-top: 1px solid #e6ebf3; border-radius: 0; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.result-file :deep(.code-toolbar) {
  min-height: 38px;
  gap: 5px;
  padding: 2px 8px 2px 6px;
  font-size: 15px;
  background: transparent;
}
.file-group .result-file :deep(.code-toolbar) { min-height: 41px; border: 0; padding-inline: 13px; }
.result-file :deep(.file-title.file-link) { margin-top: 0; gap: 10px; font-weight: 500; }
.result-file :deep(.code-lines) {
  padding: 11px 0;
  font: 13px/22px ui-monospace, "SFMono-Regular", Consolas, monospace;
}
.result-file :deep(.code-row) { min-height: 22px; }
.result-file :deep(.line-number) {
  box-sizing: border-box;
  width: 40px;
  margin-right: 19px;
  padding-right: 12px;
  font-size: 12px;
}
.result-file :deep(.keyword) { color: #1057e8; }
/* end */
.result-file :deep(.file-basename) { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.result-file :deep(.file-directory) { flex-shrink: 2; }
.result-file.vue-file :deep(.file-link > svg) { display: none; }
.result-file.vue-file :deep(.file-link)::before {
  content: '';
  width: 18px;
  height: 15px;
  flex: none;
  background: center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 16'%3E%3Cpath fill='%231cba88' d='M0 0h4L9 9 14 0h4L9 16z'/%3E%3Cpath fill='%23304057' d='M4 0h3L9 3.6 11 0h3L9 9z'/%3E%3C/svg%3E");
}
.result-file :deep(.code-actions) { display: contents; }
.result-file :deep(.code-actions button[aria-expanded]) { order: -1; min-width: 24px; padding: 2px; }
.result-file :deep(.code-actions button[aria-expanded] svg) { width: 13px; height: 13px; }
.result-file :deep(.code-actions button[aria-expanded]::after) { left: 0; right: auto; }
.result-file :deep(.code-actions button > span) { display: none; }
.result-file :deep(.code-actions button) { min-width: 30px; color: #334766; }
.result-file :deep(.code-actions button svg) { width: 16px; height: 16px; }
.result-file :deep(.code-toolbar button:hover) { background: #e9eef7; }
.stream-check { margin-right: 5px; }
.line-counts {
  display: inline-flex;
  flex: none;
  gap: 12px;
  /* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
  font-size: 15px;
  /* end */
  font-variant-numeric: tabular-nums;
  padding: 0 3px;
  line-height: 1.25;
  color: #008849;
}
.line-counts span + span { min-width: 3ch; color: #d62f2f; text-align: end; }
.result-file:not(.file-closed) .line-counts { padding-right: 12px; border-right: 1px solid #e3e9f2; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
@media (hover: hover) and (pointer: fine) {
  .result-file.file-closed:not(:hover,:focus-within) :deep(.code-actions button:not([aria-expanded])),
  .result-file:not(:hover,:focus-within) :deep(.code-actions .locate-preview) {
    position: absolute;
    width: 1px;
    min-width: 1px;
    height: 1px;
    min-height: 1px;
    padding: 0;
    clip-path: inset(50%);
  }
}
.line-diff { margin: 6px 7px 10px 0; max-height: 240px; overflow: auto; scrollbar-width: thin; overscroll-behavior: contain; }
.diff-lines {
  min-width: 100%; width: max-content;
  font: 14px/24px ui-monospace, 'SFMono-Regular', Consolas, monospace;
  text-align: left; white-space: pre; tab-size: 2;
}
/* end */
.diff-line { display: flex; padding-right: 10px; }
.diff-line code { font: inherit; color: inherit; }
.diff-line.removed { background: #ffe9e9; }
.diff-line.added { background: #e1f9ec; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.diff-line .line-index {
  box-sizing: border-box;
  width: 49px;
  padding-right: 15px;
  text-align: right;
  font-size: 13px;
  color: #748298;
  background: #f3f5f9;
  user-select: none;
}
.line-sign { box-sizing: border-box; width: 38px; padding-left: 9px; color: #008249; user-select: none; }
/* end */
.removed .line-sign { color: #c12e2e; }
.diff-line .keyword { color: #1356e4; }
.diff-line .string { color: #057958; }
.diff-line .comment { color: #65768d; }
@container conversation (max-width: 365px) {
  .turn, .question-row { --turn-indent: 30px; --avatar-size: 28px; --message-gap: 7px; }
  .turn :deep(.activity-text > span:first-child:not(.activity-duration)) { font-size: 14px; }
  .turn :deep(.answer p), .turn :deep(.answer p > span), .turn .edit-announcement { font-size: 14px; }
  .result-file :deep(.code-toolbar), .file-group .result-file :deep(.code-toolbar) { gap: 2px; padding-inline: 3px 5px; font-size: 13px; }
  .result-file :deep(.file-title.file-link) { gap: 5px; }
  .result-file :deep(.code-actions button) { min-width: 26px; }
  .line-counts { gap: 6px; font-size: 12px; }
  .result-file:not(.file-closed) .line-counts { padding-right: 6px; }
}
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
@container conversation (max-width: 365px) {
  .change-details.file-group > summary { padding-inline: 10px; font-size: 14px; }
  .change-details summary button { font-size: 13px; gap: 5px; }
  .generation li, .build-result { font-size: 14px; }
  .result-file :deep(.line-number) { width: 34px; margin-right: 10px; padding-right: 7px; }
  .diff-lines { font-size: 13px; }
  .diff-line .line-index { width: 34px; padding-right: 7px; font-size: 12px; }
  .line-sign { width: 23px; padding-left: 6px; }
}
@media (hover: hover) and (pointer: fine) {
  @container code-file (max-width: 280px) {
    .result-file :deep(.code-toolbar:has(.file-link)) { flex-wrap: nowrap; }
    .result-file :deep(.code-toolbar .file-title.file-link) { flex-basis: auto; }
    .result-file:not(:hover,:focus-within) :deep(.code-actions button:not([aria-expanded])) {
      position: absolute;
      clip-path: inset(50%);
    }
  }
  /* modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 */
  @container code-file (max-width: 410px) {
    .result-file:is(:hover,:focus-within) .line-counts {
      /* end */
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
}
@media (hover: none), (pointer: coarse) {
  @container code-file (max-width: 350px) {
    .result-file :deep(.code-toolbar) { flex-wrap: wrap; }
    .result-file :deep(.file-title.file-link) { flex-basis: calc(100% - 40px); }
    .line-counts { margin-right: auto; }
  }
}
/* end */
@media (pointer: coarse) {
  .result-file :deep(.code-actions button) { min-height: 36px; min-width: 34px; }
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
@supports (interpolate-size: allow-keywords) {
  @media (prefers-reduced-motion: no-preference) {
    .change-details.file-group { interpolate-size: allow-keywords; }
    .change-details.file-group::details-content {
      block-size: 0;
      overflow: clip;
      transition: block-size 160ms ease-out, content-visibility 160ms allow-discrete;
    }
    .change-details.file-group[open]::details-content { block-size: auto; }
  }
}
/* end */
</style>
<style scoped>
/* modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 */
.history-region { position: relative; display: flex; flex: 1; min-width: 0; min-height: 0; }
.history { overscroll-behavior-y: contain; }
.jump-latest, .copy-reply {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  color: #445674;
  background: #fff;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  z-index: 1;
}
.jump-latest {
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  border: 1px solid #d8e2f0;
  border-radius: 18px;
  padding: 0 12px;
  gap: 6px;
  min-height: 32px;
  white-space: nowrap;
  box-shadow: 0 2px 8px #183b7418;
}
.new-content { padding-right: 7px; border-right: 1px solid #d8e2f0; color: #1151cf; }
.jump-latest svg, .copy-reply svg { width: 16px; height: 16px; }
.turn:has(.copy-reply) { position: relative; }
.copy-reply + .query-activity :deep(.turn-heading) { padding-right: 31px; }
.copy-reply { top: 0; right: 0; width: 28px; height: 28px; padding: 0; border-radius: 6px; }
.copy-reply span { position: absolute; right: 100%; background: white; padding: 3px 6px; white-space: nowrap; color: #1151cf; }
.jump-latest:hover, .copy-reply:hover { color: #104bbf; background-color: #f3f7ff; }
.jump-latest:focus-visible, .copy-reply:focus-visible { outline: 2px solid #3169d9; outline-offset: 2px; }
.supplement-receipt { margin-top: 3px; color: #586a80; text-align: right; font-size: 13px; }
.supplement-receipt summary { width: fit-content; margin-left: auto; cursor: pointer; }
.supplement-receipt small { font-size: 12px; }
@media (hover: hover) and (pointer: fine) {
  .turn:not(:hover, :focus-within) .copy-reply:not(.show-feedback) { opacity: 0; }
}
@media (prefers-reduced-motion: no-preference) {
  .copy-reply, .jump-latest { transition: opacity 120ms, background-color 120ms, color 120ms; }
  .just-sent, .jump-latest, .result-file :deep(.code-scroll) { animation: chat-in 140ms ease-out; }
  @keyframes chat-in { from { opacity: 0; } }
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
@supports (interpolate-size: allow-keywords) {
  @media (prefers-reduced-motion: no-preference) {
    .change-details.file-group { interpolate-size: allow-keywords; }
    .change-details.file-group::details-content {
      block-size: 0;
      overflow: clip;
      transition: block-size 160ms ease-out, content-visibility 160ms allow-discrete;
    }
    .change-details.file-group[open]::details-content { block-size: auto; }
  }
}
/* end */
</style>
