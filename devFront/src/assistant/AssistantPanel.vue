<!-- modified by jinlong.feng at 2026-11-20 KF开发助手M1 -->
<script setup>
// modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue';
import { assistantJson, assistantRequest, consumeEvents } from './api.js';
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
import { Expand, CopyDocument } from '@element-plus/icons-vue';
// end
import AssistantCodeBlock from './AssistantCodeBlock.vue';
// modified by jinlong.feng at 2026-11-23 KF对话轮次导航
import TurnNavigator from './TurnNavigator.vue';
// end
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import {useMessageRevision} from '../components/message-revision.js';
import MessageActions from '../components/MessageActions.vue';
import QuoteSelection from '../components/QuoteSelection.vue';
import RevisionContext from '../components/RevisionContext.vue';
// end
import AssistantReply from './AssistantReply.vue';
import AssistantSidebar from './AssistantSidebar.vue';
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import AssistantHistorySearch from './AssistantHistorySearch.vue';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
import { ArrowUp, Search, Right } from '@element-plus/icons-vue';
import AssistantPlanSummary from './AssistantPlanSummary.vue';
import AssistantReviewChoices from './AssistantReviewChoices.vue';
// end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
import AssistantItemMenu from './AssistantItemMenu.vue';
// end
// end
// modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
import {
  ArrowDown,
  ArrowRight,
  Back,
  // modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  BottomRight,
  // end
  ChatLineRound,
  CircleCheck,
  Close,
  DocumentChecked,
  EditPen,
  FolderOpened,
  Minus,
  Plus,
  Tickets,
} from '@element-plus/icons-vue';
import { useAssistantWindow } from './useAssistantWindow.js';
// end
const props = defineProps({
  context: { type: Object, required: true },
  token: { type: Function, required: true },
  embedded: Boolean,
  // modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
  minimized: Boolean,
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  mini: Boolean,
// end
  // end
});
// modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
const emit = defineEmits(['close', 'minimize', 'restore', 'shrink', 'expand']);
// end
// end
const plans = ref([]),
  owner = ref(''),
  model = ref(false),
  planId = ref(''),
  chatId = ref(''),
  data = ref(null),
  tab = ref('chat');
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import ConversationModelPicker from '@/components/ConversationModelPicker.vue';
import {useConversationModel} from '@/components/useConversationModel.js';
const modelScope = () => owner.value && 'assistant/'+(chatId.value || 'new');
const modelChoice = useConversationModel(()=>props.token(),modelScope);
const question = ref(''),
// end
  error = ref(''),
  working = ref(false),
  running = ref(''),
  progress = ref(''),
  partial = ref(''),
  scrollBox = ref(null);
const form = ref(''),
  name = ref(''),
  loading = ref(true);
const expanded = ref('');
const currentPlan = computed(() => plans.value.find((p) => p.id === planId.value));
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
const choosingProjects = ref(false);
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
const boardShowsTask = ref(false);
// end
// end
const confirmed = computed(() => data.value?.proposals.filter((p) => p.status === 'confirmed') ?? []);
const pending = computed(() => data.value?.proposals.filter((p) => p.status === 'pending') ?? []);
// modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
// modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
const {
  surface,
  handle,
  dock,
  geometry,
  windowRect,
  maximized,
  toggleMaximized,
  startDrag,
  moveDrag,
  endDrag,
  moveByKey,
  minimize,
} = useAssistantWindow(props, owner, emit);
const compact = computed(() => windowRect.value.w < 640);
const sidebarCollapsed = ref(false);
const mobileSidebar = ref(false);
const sidebarVisible = computed(
  // modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  () => !props.mini && !!owner.value && (compact.value ? mobileSidebar.value : !sidebarCollapsed.value),
  // end
);
const codeReading = shallowRef(null);
let codeOpener;
function closeCode() {
  codeReading.value = null;
  const opener = codeOpener;
  codeOpener = null;
  nextTick(() => opener?.isConnected && opener.focus({ preventScroll: true }));
}
provide('kfAssistantCodeReader', {
  open(block, opener) {
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    if (props.mini) emit('expand');
// end
    codeOpener = opener;
    codeReading.value = block;
    nextTick(() => surface.value?.querySelector('[data-close-code]')?.focus({ preventScroll: true }));
  },
  close: closeCode,
  release(block) {
    if (block === codeReading.value) closeCode();
  },
});
watch(compact, () => {
  mobileSidebar.value = false;
});
watch(owner, () => {
  sidebarCollapsed.value = stored(sessionStorage, scopeKey() + '.sidebar') === 'closed';
});
function toggleSidebar() {
  if (compact.value) mobileSidebar.value = !mobileSidebar.value;
  else {
    sidebarCollapsed.value = !sidebarCollapsed.value;
    remember(sessionStorage, scopeKey() + '.sidebar', sidebarCollapsed.value ? 'closed' : '');
  }
  if (sidebarVisible.value) loadWorkspace().catch(showError);
}
function openThread(plan, chat) {
  mobileSidebar.value = false;
  tab.value = 'chat';
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
  if (plan !== planId.value || chat !== chatId.value) void choose(plan, chat);
// end
  else form.value = '';
}
function startNaming(type) {
  mobileSidebar.value = false;
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
  if (type === 'plan') editName(type);
  else void create('chat');
// end
}
// end
const contextLabel = computed(() => props.context.label || props.context.object || '开发中心');
// modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
// modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
import { currentEditorText, captureRuntime, observerTab } from './runtime-observation.js';
// end
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
import QueryActivity from './QueryActivity.vue';
const liveActivity=ref(new Map());
function turnActivities(turn){
  const steps=new Map((turn.activities||[]).map(step=>[step.step,step]));
  if(running.value===turn.id)for(const [id,step] of liveActivity.value){
    if(steps.get(id)?.state!=='done' && steps.get(id)?.state!=='failed')steps.set(id,step);
  }
  return [...steps.values()];
}
// end
// modified by jinlong.feng at 2026-12-12 对话界面细节统一
function answerForTurn(turn) {
  if (turn.answer) return turn.answer;
  if (turn.status !== 'hidden' && running.value === turn.id && partial.value) return partial.value;
  return turn.status === 'interrupted' ? '本轮已中断，可重新提问。' : '';
}
// end
import { snapshotContext } from './editor-context.js';
import ContextTools from './ContextTools.vue';
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import PlanHandoff from './PlanHandoff.vue';
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
import PlanGoal from './PlanGoal.vue';
// end
// modified by jinlong.feng at 2026-11-24 KF方案接手入口呈现
const supportsHandoff = computed(() =>
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  ['alarm', 'calculation', 'period', 'request', 'collection', 'datasource', 'smart-client'].includes(props.context.kind),
  // end
);
// end
async function continueCalculation() {
  switchTab('chat');
  await refresh();
}
// end
const isObject = computed(() => props.context.kind !== 'general');
const kindLabels = {
  page: '二维页面',
  period: '周期脚本',
  request: '请求式脚本',
  client: '客户端工程',
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  'smart-client': '智能客户端',
  // end
  calculation: '计算工程',
  collection: '数采工程',
  alarm: '报警工程',
  datasource: '数据源',
  scene: '3D 场景',
  report: '报表',
};
// end
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
const modelAvailable = computed(()=>modelChoice.managed.value ? !!modelChoice.selection.value : model.value);
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
const composer = ref();
const messageRevision = useMessageRevision(question, () => composer.value?.focus());
const {value:messageInput, edit:editing, quote:citation} = messageRevision;
const canAsk = computed(() => modelChoice.ready.value && !modelChoice.unavailable.value && modelAvailable.value && !working.value && !running.value && !!messageInput.value.trim());
// end
// end
// modified by jinlong.feng at 2026-11-20 KF助手浮窗试点交付
function isComposing(event) {
  return event.isComposing || event.keyCode === 229 || event.target?.composing === true;
}
function minimizeOnEscape(event) {
  if (isComposing(event)) return;
  event.preventDefault();
  // modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
  if (props.mini) minimize();
  else if (codeReading.value) closeCode();
  else if (compact.value && mobileSidebar.value) mobileSidebar.value = false;
  else minimize();
  // end
}
// end
function submitOnEnter(event) {
  // modified by jinlong.feng at 2026-11-20 KF助手浮窗试点交付
  if (isComposing(event) || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
  // end
  if (canAsk.value) {
    event.preventDefault();
    void send('ask');
  }
}
// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
function openPlanDraft(version) {
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  if (working.value || running.value || !modelAvailable.value) return;
  // end
  switchTab('chat');
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  void send('ask','查看当前方案草稿 v'+version);
  // end
}
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
const historyQuery = ref('');
const pendingOnly = ref(false);
const historyHighlight = ref('');
const totalPending = computed(() => plans.value.reduce((count, plan) =>
  count + plan.chats.reduce((sum, chat) => sum + (chat.pendingReviews || 0), 0), 0));
function switchTab(id, filter = '') {
  if (id === 'history') {
    pendingOnly.value = filter === 'pending';
    historyQuery.value = '';
  }
// end
  // modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  if (props.mini && id !== 'chat') emit('expand');
  // end
// end
  form.value = '';
  // modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
  mobileSidebar.value = false;
  tab.value = id;
  // end
  if (id === 'history') loadWorkspace().catch(showError);
  if (id === 'plan' && chatId.value) refresh().catch(showError);
}
// end
let generation = 0,
  readSequence = 0,
  controller,
  disposed = false;
// modified by jinlong.feng at 2026-11-23 KF计算连接双端回执
const api = (path, payload, signal) => assistantJson(props.token(), path, payload, signal);
import {listenForConnectionTests} from './connection-test.js';
const stopConnectionListener=listenForConnectionTests(projectId=>{
  if(!chatId.value || props.context.kind!=='calculation' || props.context.projectId!==projectId) return;
  const chat=chatId.value, token=props.token(), context={kind:'calculation',projectId,dirty:false,object:''};
  return async (alias,sourceId,configStamp)=>{
    const {ticket}=await assistantJson(token,'connection-captures/begin',{mode:'development',context,chatId:chat,alias,sourceId,configStamp},AbortSignal.timeout(8000));
    return errorCode=>assistantJson(token,'connection-captures/finish',{chatId:chat,ticket,observation:{errorCode}},AbortSignal.timeout(8000));
  };
});
onBeforeUnmount(stopConnectionListener);
// end
const scopeKey = () => 'kf.assistant.selection.' + owner.value;
const contextDraftKey = (c = props.context) =>
  scopeKey() + '.draft.' + chatId.value + '.' + [c.kind, c.projectId, c.object].join('/');
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
const draftKey = () => scopeKey() + '.chat-draft.' + (chatId.value || 'new');
// end
function stored(storage, key) {
  try {
    return storage.getItem(key) || '';
  } catch {
    return '';
  }
}
function remember(storage, key, value) {
  try {
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch {
    /* storage can be disabled */
  }
}
function selection() {
  const pref = JSON.stringify([planId.value, chatId.value]);
  remember(sessionStorage, scopeKey(), pref);
  remember(localStorage, scopeKey(), pref);
}
function saveDraft(event) {
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  if (!editing.value) remember(sessionStorage, draftKey(), event.target.value);
  // end
}
function recoverDraft() {
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  const saved = stored(sessionStorage, draftKey());
  const legacy = stored(sessionStorage, contextDraftKey());
  question.value = saved || legacy;
  if (!saved && legacy) {
    remember(sessionStorage, draftKey(), legacy);
    remember(sessionStorage, contextDraftKey(), '');
  }
// end
}
// modified by jinlong.feng at 2026-11-23 KF助手对话底部跟随
const chatVisible = computed(() =>
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  Boolean(data.value && !loading.value && !props.minimized && (props.mini || (!form.value && !codeReading.value && tab.value === 'chat'))),
// end
);
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
const reviewCards = ref([]);
const reviewStep = computed(() => reviewCards.value.length === 1 ? reviewCards.value[0]?.activeStep : undefined);

function evidencePreview(evidence) {
  return (evidence.facts || []).slice(0, 2).map(fact => {
    const value = String(fact.value ?? '');
    const segments = evidence.source?.includes('连接') ? value.split(/\s*→\s*/) : [value];
    const isTrend = /趋势|曲线/.test(fact.label);
    const isAlarm = /报警|告警/.test(fact.label);
    return {
      label: fact.label,
      value,
      segments: segments.length <= 4 && segments.every(Boolean) ? segments : [value],
      icon: isTrend === isAlarm ? 'document' : isTrend ? 'trend' : 'alarm',
    };
  });
}
// end
const latestTurn = computed(() => data.value?.turns.at(-1));
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
const handoff = ref(null);
const board = computed(() => handoff.value?.board);
const railCollapsed = ref(false);
const railFits = computed(() => windowRect.value.w >= (sidebarVisible.value ? 906 : 706));
const showRail = computed(() => Boolean(currentPlan.value && data.value && tab.value === 'chat' &&
  !form.value && !props.mini && !railCollapsed.value && railFits.value));
watch(owner, () => {
  railCollapsed.value = stored(sessionStorage, scopeKey() + '.plan-rail') === 'closed';
});
function togglePlan() {
  if (tab.value !== 'chat') return switchTab('chat');
  if (!railFits.value || !data.value) return switchTab('plan');
  railCollapsed.value = !railCollapsed.value;
  remember(sessionStorage, scopeKey() + '.plan-rail', railCollapsed.value ? 'closed' : '');
}
const findOpen = ref(false);
const findField = ref(null);
const findText = ref('');
const matchIndex = ref(0);
const matches = computed(() => {
  const term = findText.value.trim().toLowerCase();
  if (!term) return [];
  return (data.value?.turns || []).filter(turn => turn.status !== 'hidden' &&
    [turn.question, answerForTurn(turn)].some(text => text?.toLowerCase().includes(term)));
});
const matchId = computed(() => matches.value[matchIndex.value]?.id);
function locateTurn(id) {
  const box = scrollBox.value;
  const target = box && Array.from(box.querySelectorAll('[data-turn-id]')).find(item => item.dataset.turnId === id);
  if (!target) return;
  followLatest.value = false;
  box.scrollTop += target.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
}
function advanceMatch(offset) {
  const count = matches.value.length;
  if (!count) return;
  matchIndex.value = (matchIndex.value + count + offset) % count;
  locateTurn(matchId.value);
}
function toggleFind() {
  findOpen.value = !findOpen.value;
  if (findOpen.value) nextTick(() => findField.value?.focus());
  else findText.value = '';
}
watch([chatId, tab, form, () => props.mini], () => {
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  historyHighlight.value = '';
  // end
  if (findOpen.value) toggleFind();
});
watch(findText, () => {
  matchIndex.value = 0;
  if (matchId.value) locateTurn(matchId.value);
}, { flush: 'post' });
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
watch([board, showRail, () => latestTurn.value?.id], () => nextTick(showLatestMessage));
watch(() => latestTurn.value?.id, () => { reviewingId.value = ''; });
// end
async function focusTarget(selection) {
  const review = handoff.value;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  const turn = reviewItem.value?.turn;
  const scope = deferredKey.value;
  // end
  const previous = board.value;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  if (!review || !turn || review.busy || working.value || running.value || !previous) return;
  // end
  // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
  await review.focusTarget({...selection, reviewRunId:turn.id});
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  if (scope !== deferredKey.value || review !== handoff.value || !data.value?.turns.some(item => item.id === turn.id) || review.busy) return;
  // end
  if (review.error) {
    // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
    error.value = review.error;
    // A concurrent confirmation may have changed both the board and the chat.
    void refresh().catch(showError);
    void review.refresh();
    return;
    // end
  }
  const result = board.value;
  if (!result || result === previous) return;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  const target = selection.point ? (result.point === selection.point && result.point) :
    result.app?.appId === selection.appId && [result.app.name || selection.appId, result.app.nodeId].filter(Boolean).join(' · ');
  if (target) completeReview(turn, {label:'已设为核对目标 · ' + target, detail:true});
  // end
}
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
import { Aim, DataAnalysis, Connection, Monitor } from '@element-plus/icons-vue';
import { reviewChoices } from './review-choices.js';

const contextTools = ref(null);
const projectOnly = ref(false);
const smartEntry = computed(() => props.context.kind === 'smart-client');
const contextFile = computed(() => props.context.selectionFile || props.context.smartClient?.file || '');
const contextName = computed(() => props.context.selectionLabel || contextFile.value.split('/').at(-1));
watch([() => props.context.projectId, () => props.context.kind, () => props.context.selectionKey,
  () => props.context.selectionFile, () => props.context.selectionLabel], () => { projectOnly.value = false; });
const queryContext = computed(() => {
  const entry = props.context;
  if (!projectOnly.value || !smartEntry.value) return entry;
  // Clear the assistant scope only. The editor's component and connection remain untouched.
  return {
    ...entry, selectionKey:entry.selectionKey + '|project',
    async readSelection() {
      const snapshot = await snapshotContext(entry);
      return {kind:snapshot.kind, projectId:snapshot.projectId, dirty:snapshot.dirty,
        smartClient:{revision:snapshot.smartClient?.revision}};
    },
  };
});
function inspectContext(action) {
  closeActions();
  contextTools.value?.openInspection(action);
}

// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
// Prefer the history returned by the KF account's assistant service. The legacy key
// is read once per conversation to adopt pending work from a pre-upgrade tab.
const deferredKey = computed(() => scopeKey() + '.deferred.' +
  JSON.stringify([planId.value, chatId.value, props.context.kind, props.context.projectId]));
const savingReview = ref('');
const reviewingId = ref('');
const reviewReceipts = ref(new Map());
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
// Keep the loaded conversation's counter in sync without a separate request per turn.
watch(() => data.value && [data.value.id, data.value.turns.filter(turn =>
  turn.reviewState === 'deferred' && turn.status === 'done' && !reviewReceipts.value.has(turn.id)).length], state => {
  if (!state || state[0] !== chatId.value) return;
  const chat = currentPlan.value?.chats.find(item => item.id === state[0]);
  if (chat) chat.pendingReviews = state[1];
}, {flush:'sync'});

async function openHistoryResult(result) {
  const {planId:plan, chatId:chat, runId} = result;
  if (chat !== chatId.value && (working.value || running.value || savingReview.value)) return;
  switchTab('chat');
  if (chat !== chatId.value || !data.value) await choose(plan, chat);
  else if (runId && !running.value) {
    try { await refresh(); } catch (cause) { showError(cause); return; }
  }
  await nextTick();
  if (!runId || disposed || tab.value !== 'chat' || chatId.value !== chat) return;
  const turn = data.value?.turns.find(item => item.id === runId && item.status !== 'hidden');
  if (!turn) {
    if (!error.value) error.value = '这条消息已删除或当前不可见。';
    return;
  }
  historyHighlight.value = runId;
  locateTurn(runId);
  if (turn.reviewState !== 'deferred') return;
  if (pendingReviews.value.some(item => item.id === runId)) {
    reviewingId.value = runId;
  } else {
    error.value = '请从原' + (kindLabels[turn.context?.kind] || '工程') + '入口继续核对。';
  }
}
// end
watch(deferredKey, () => {
  reviewingId.value = '';
  savingReview.value = '';
  reviewReceipts.value.clear();
});
const pendingReviews = computed(() => (data.value?.turns || []).filter(turn =>
  turn.reviewState === 'deferred' && turn.status === 'done' &&
  turn.context?.kind === props.context.kind && turn.context.projectId === props.context.projectId));
const reviewItem = computed(() => {
  if (!board.value || handoff.value?.otherEntry) return;
  const pending = pendingReviews.value;
  const opened = pending.find(turn => turn.id === reviewingId.value);
  for (const turn of [opened, ...pending, latestTurn.value]) {
    if (!turn || turn.reviewState === 'resolved' || reviewReceipts.value.has(turn.id)) continue;
    const choices = reviewChoices(board.value, turn, props.context);
    if (choices) return { turn, choices,
      identity: JSON.stringify([turn.id, board.value.version, choices.rows.map(row => row.id)]) };
  }
});
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
watch([() => latestTurn.value?.id, findOpen, () => reviewReceipts.value.size], () => {
  historyHighlight.value = '';
});
watch(() => reviewItem.value?.turn.id, id => {
  if (!id || id !== historyHighlight.value || id !== reviewingId.value) return;
  scrollBox.value?.querySelector('.review-prompt')?.scrollIntoView({block:'nearest'});
}, {flush:'post'});
// end
const deferredTitle = computed(() => {
  const current = reviewItem.value;
  return current?.turn.reviewState === 'deferred' && current.turn.id !== reviewingId.value
    ? current.choices.title : '';
});

function forgetLegacyReview(key, id) {
  if (stored(sessionStorage, key) === id) remember(sessionStorage, key, '');
}
async function saveDeferred(turn, key) {
  if (savingReview.value) return;
  const seq = generation;
  const id = turn.id;
  const sameView = () => !disposed && seq === generation && key === deferredKey.value;
  savingReview.value = id;
  try {
    const result = await api('chats/' + chatId.value + '/defer-review', {runId:id});
    if (result?.runId !== id || !['deferred','resolved'].includes(result.reviewState))
      throw new Error('未收到待处理保存回执，请重试。');
    forgetLegacyReview(key, id);
    if (!sameView()) return;
    const current = data.value?.turns.find(item => item.id === id);
    if (current?.status === 'done' && current.reviewState !== 'resolved')
      current.reviewState = result.reviewState;
    reviewingId.value = '';
  } catch (e) {
    if (sameView()) showError(e);
  } finally {
    if (sameView()) savingReview.value = '';
  }
}

watch([deferredKey, () => data.value?.id], ([key, chat]) => {
  if (!chat || chat !== chatId.value) {
    savingReview.value = '';
    return;
  }
  const id = stored(sessionStorage, key);
  if (!id) return;
  const previous = data.value.turns.find(turn => turn.id === id);
  if (previous?.reviewState) return forgetLegacyReview(key, id);
  if (previous?.status === 'done' && previous.context?.kind === props.context.kind &&
      previous.context.projectId === props.context.projectId) void saveDeferred(previous, key);
});

function deferReview(later) {
  const turn = reviewItem.value?.turn;
  if (!turn || savingReview.value) return;
  if (later) {
    if (turn.reviewState === 'deferred') reviewingId.value = '';
    else {
      error.value = '';
      void saveDeferred(turn, deferredKey.value);
    }
    return;
  }
  // Opening a choice is local. Only the accepted action retires it on every device.
  reviewingId.value = turn.id;
  if (tab.value !== 'chat') switchTab('chat');
  nextTick(() => {
    const card = scrollBox.value?.querySelector('.review-prompt');
    card?.querySelector('input:checked, input:not(:disabled)')?.focus({preventScroll:true});
    card?.scrollIntoView({block:'nearest'});
  });
}
function completeReview(turn, receipt) {
  const current = data.value?.turns.find(item => item.id === turn.id);
  if (!current || current.status !== 'done') return;
  current.reviewState = 'resolved';
  reviewReceipts.value.set(turn.id, receipt);
  reviewingId.value = '';
  forgetLegacyReview(deferredKey.value, turn.id);
  nextTick(showLatestMessage);
}
// end
function askAboutSource(text, row) {
  const turn = reviewItem.value?.turn;
  if (!turn || !row.followUp) return;
  // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
  void send('ask', text, () => completeReview(turn, {
    label: '已按此来源继续提问 · ' + [row.label,row.detail].filter(Boolean).join(' · '),
  }), turn.id);
  // end
}

// end
const actionsMenu = ref(null);
function closeActions() {
  if (actionsMenu.value) actionsMenu.value.open = false;
}
function quickAction(intent) {
  closeActions();
  void send(intent);
}
function activityLabel(turn) {
  if (turn.status !== 'done') return '';
  const count = turnActivities(turn).filter(step => step.state === 'done').length;
  return count ? '已核对 ' + count + ' 项' : '';
}
// end
// modified by jinlong.feng at 2026-11-23 KF对话轮次导航
const followLatest=ref(true);
function rememberScroll(){
  const box=scrollBox.value;
  if(box)followLatest.value=box.scrollHeight-box.clientHeight-box.scrollTop<=20;
}
watch(chatId,()=>{followLatest.value=true;});
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
watch(() => props.mini, (mini) => {
  if (mini) {
    followLatest.value = true;
    nextTick(showLatestMessage);
  }
});
// end
function showLatestMessage() {
  if(!followLatest.value)return;
// end
  const box = scrollBox.value;
  if (chatVisible.value && box) box.scrollTop = box.scrollHeight;
}
watch([chatVisible, scrollBox], ([visible, box], previous, onCleanup) => {
  if (!visible || !box) return;
  showLatestMessage();
  const observer = new ResizeObserver(showLatestMessage);
  observer.observe(box);
  onCleanup(() => observer.disconnect());
}, { flush: 'post' });
watch(
  [chatId, () => latestTurn.value?.id, () => latestTurn.value?.status, () => latestTurn.value?.answer, progress, partial],
  showLatestMessage,
  { flush: 'post' },
);
// end
function showError(e) {
  if (!disposed && e.name !== 'AbortError') error.value = e.message || '助手服务暂不可用';
}
async function loadWorkspace() {
  const result = await api('workspace');
  if (disposed) return;
  owner.value = result.owner;
  plans.value = result.plans;
  model.value = result.modelEnabled;
}
async function init() {
  loading.value = true;
  error.value = '';
  try {
    await loadWorkspace();
    if (disposed) return;
    let remembered;
    try {
      remembered = JSON.parse(
        stored(sessionStorage, scopeKey()) || stored(localStorage, scopeKey()) || 'null',
      );
    } catch {
      /* invalid preference */
    }
    const p = plans.value.find((p) => p.id === remembered?.[0]) || plans.value[0];
    if (p) await choose(p.id, p.chats.find((c) => c.id === remembered?.[1])?.id || p.chats[0]?.id);
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
    else recoverDraft();
// end
  } catch (e) {
    showError(e);
  } finally {
    loading.value = false;
  }
}
async function refresh(id = chatId.value) {
  if (!id) return;
  const seq = generation,
    request = ++readSequence,
    result = await api('chats/' + id);
  if (!disposed && id === chatId.value && seq === generation && request === readSequence) {
    // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
    result.clockOffset = Number.isFinite(result.serverNow) ? result.serverNow - Date.now() : 0;
    // end
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
    const listed = currentPlan.value?.chats.find(chat => chat.id === id);
    if (listed) listed.title = result.title;
// end
    // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
    // An older history read may arrive just after the pending action was acknowledged.
    // Review states only progress from unmarked to deferred to resolved.
    for (const pending of pendingReviews.value) {
      const turn = result.turns.find(item => item.id === pending.id);
      if (turn?.status === 'done' && !turn.reviewState) turn.reviewState = 'deferred';
    }
    data.value = result;
    return result;
    // end
  }
}
async function reveal(id) {
  if (expanded.value === id) {
    expanded.value = '';
    return;
  }
  expanded.value = '';
  try {
    const result = await refresh();
    if (result?.turns.some((row) => row.id === id && row.evidence)) expanded.value = id;
  } catch (e) {
    showError(e);
  }
}
async function revisit() {
  if (document.visibilityState !== 'visible' || !chatId.value) return;
  try {
    // modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
    const result = await refresh();
    if (result && !result.turns.some((turn) => turn.id === expanded.value && turn.evidence)) {
      expanded.value = '';
    }
    // end
  } catch (e) {
    data.value = null;
    showError(e);
  }
}
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
async function choose(p = '', c = '') {
// end
  generation++;
  controller?.abort();
  running.value = '';
  working.value = false;
  partial.value = '';
  expanded.value = '';
  error.value = '';
  progress.value = '';
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  messageRevision.reset();
  planId.value = p;
  chatId.value = c;
  // end
  data.value = null;
  form.value = '';
  selection();
  recoverDraft();
  try {
    await refresh(c);
    if (chatId.value !== c || disposed) return;
    const live = data.value?.turns.find((t) => t.status === 'active');
    // modified by jinlong.feng at 2026-11-23 KF助手对话底部跟随
    if (live) void follow(live.id, c);
    // end
  } catch (e) {
    showError(e);
  }
}
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
async function create(type = 'plan') {
  const plan = planId.value;
  if (working.value || (type === 'plan' && !name.value.trim())) return;
  const seq = generation;
  working.value = true;
  error.value = '';
  try {
    let selected;
    if (type === 'plan') selected = await api('plans', { title: name.value.trim() });
    else if (!plan) selected = await api('personal-conversation', {});
    else {
      const chat = await api('plans/' + plan + '/chats', {});
      selected = { id: plan, chatId: chat.id };
    }
    await loadWorkspace();
    if (disposed || seq !== generation) return;
    tab.value = 'chat';
    await choose(selected.id, selected.chatId);
    if (chatId.value === selected.chatId) {
      await nextTick();
      surface.value?.querySelector('.composer textarea')?.focus({ preventScroll: true });
    }
  } catch (e) {
    if (seq === generation) showError(e);
  } finally {
    if (seq === generation) working.value = false;
  }
}
const itemMenu = shallowRef(null);
let menuOpener;
function openMenu(event, kind, item) {
  menuOpener = event.currentTarget;
  const rect = menuOpener.getBoundingClientRect();
  const pointer = event.clientX || event.clientY;
  itemMenu.value = { kind, id: item.id, title: item.title,
    x: pointer ? event.clientX : rect.left, y: pointer ? event.clientY : rect.bottom };
}
function closeMenu() {
  itemMenu.value = null;
  nextTick(() => {
    const focusTarget = menuOpener?.isConnected ? menuOpener : surface.value?.querySelector('.new-thread, .composer textarea');
    focusTarget?.focus({ preventScroll: true });
  });
}
async function manageItem(item, action, title) {
// modified by jinlong.feng at 2026-11-26 KF方案与对话物理删除
  const result = await api(item.kind + '/' + item.id + '/' + action, action === 'rename' ? { title } : {});
  await loadWorkspace();
  if (disposed) return;
  const plan = plans.value.find(p => p.id === planId.value);
  if (action === 'rename') {
    if (item.kind === 'chats' && item.id === chatId.value) await refresh();
    return;
  }
  if (!plan || (chatId.value && !plan.chats.some(chat => chat.id === chatId.value))) {
    const next = plan ?? plans.value[0];
    tab.value = 'chat';
    await choose(next?.id ?? '', next?.chats[0]?.id ?? '');
  }
  if (result.cleanupPending) error.value = '数据库记录已删除，本机会话文件正等待自动重试清理。';
// end
}
// end
function editName(type) {
  // modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  if (props.mini) emit('expand');
  // end
  form.value = type;
  name.value = '';
  error.value = '';
}
async function follow(id, c) {
  controller?.abort();
  const guard = new AbortController();
  controller = guard;
  const seq = generation;
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
  liveActivity.value=new Map();
// end
  running.value = id;
  partial.value = '';
  let after = 0;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (guard.signal.aborted) return;
      try {
        const response = await assistantRequest(
          props.token(),
          'runs/' + id + '/events?after=' + after,
          undefined,
          guard.signal,
        );
        await consumeEvents(response, (e) => {
          // modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
          if (guard.signal.aborted || seq !== generation || chatId.value !== c) return;
          if (e.type === 'end' && Number.isFinite(e.completedAt)) {
            const turn = data.value?.turns.find(item => item.id === id);
            if (turn?.status === 'active') {
              turn.completedAt = e.completedAt;
              turn.activities = turnActivities(turn);
              turn.status = e.status;
            }
          }
          // end
          after = e.seq;
// modified by jinlong.feng at 2026-11-23 KF计算工程业务总览
          if(e.type==='activity')liveActivity.value.set(e.step,e);
// end
          if (e.type === 'status') progress.value = e.message;
          // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
          if (e.type === 'observe-screen' && e.tab === observerTab) {
            const token = props.token();
            void (async () => {
              const current = await snapshotContext(props.context);
              if (
                current.projectId !== e.projectId ||
                // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
                (e.kind === 'smart-client' ? current.kind !== e.kind :
                  current.control !== e.control || current.object !== e.page)
                // end
              )
                return;
              const editorObservation = currentEditorText(current);
              // modified by jinlong.feng at 2026-12-12 开发助手上线准备
              const observation = await captureRuntime(token, current, {runId:id}).catch(() => null);
              // end
              if (!guard.signal.aborted && generation === seq && props.token() === token)
                await assistantJson(
                  token,
                  'runs/' + id + '/screen',
                  { ticket: e.ticket, observation, editorObservation },
                  guard.signal,
                );
            })().catch(() => {});
          }
          // end
          // modified by jinlong.feng at 2026-11-23 KF助手对话底部跟随
          if (e.type === 'delta') partial.value += e.text;
          // end
        });
        await refresh(c);
        if (!data.value?.turns.some((t) => t.id === id && t.status === 'active')) break;
      } catch (e) {
        if (guard.signal.aborted) throw e;
        if (attempt === 2) throw e;
      }
      await new Promise((r) => setTimeout(r, 450));
    }
  } catch (e) {
    showError(e);
  } finally {
    if (seq === generation && !disposed) {
      // modified by jinlong.feng at 2026-12-12 对话界面细节统一
      const turn = data.value?.turns.find(row => row.id === id);
      if (turn && turn.status !== 'hidden' && !turn.answer && partial.value) turn.answer = partial.value;
      // end
      running.value = '';
      partial.value = '';
      // modified by jinlong.feng at 2026-11-23 KF助手对话底部跟随
      progress.value = '';
      // end
    }
  }
}
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
async function send(intent, followUp = '', acknowledged, reviewRunId) {
// end
// end
// end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  if (working.value || running.value) return;
// end
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  const outgoing = intent === 'ask' && !followUp ? messageRevision.submission() : null;
  // end
  const q =
    intent === 'lookup'
      ? '核对当前对象的已保存配置'
      : intent === 'propose'
        ? '根据本次配置读回整理一项方案提议'
        // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
        // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
        : followUp || outgoing.text;
        // end
        // end
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  if (!q) return;
  const chosen = intent === 'ask' ? modelChoice.selection.value : null;
  const chosenRow = modelChoice.current.value;
  if (intent === 'ask' && modelChoice.managed.value && !chosen) { error.value='请选择可用的模型。';return; }
  // end
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  if (!chatId.value) {
    // modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    const emptyDraft = draftKey();
    // end
    const startGeneration = generation;
    working.value = true;
    try {
      const first = await api('personal-conversation', {});
      await loadWorkspace();
      if (disposed || startGeneration !== generation) return;
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      await choose(first.id, first.chatId);
      if (chosenRow && chosen) await modelChoice.choose(chosenRow,chosen.effort,modelScope());
      // end
      if (disposed || chatId.value !== first.chatId || running.value) return;
      question.value = q;
      remember(sessionStorage, draftKey(), q);
      // modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
      if (stored(sessionStorage, emptyDraft).trim() === q) remember(sessionStorage, emptyDraft, '');
      // end
    } catch (e) {
      showError(e);
      return;
    } finally {
      working.value = false;
    }
  }
// end
// modified by jinlong.feng at 2026-11-23 KF对话轮次导航
  followLatest.value=true;
// end
  const c = chatId.value,
    seq = generation,
    key = draftKey(),
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
    ctx = { ...queryContext.value };
    // end
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  const attemptKey = contextDraftKey() + '.attempt';
// end
  // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
  working.value = true;
  let context;
  try {
    // modified by jinlong.feng at 2026-12-01 二维选区属性问答
    context = await snapshotContext(ctx, intent === 'ask');
    // end
  } catch (error) {
    working.value = false;
    showError(error);
    return;
  }
  if (seq !== generation || disposed) return;
  const signature = JSON.stringify([intent, q, context]);
  // end
  let last;
  try {
    last = JSON.parse(stored(sessionStorage, attemptKey) || 'null');
  } catch {
    /* stale preference */
  }
  const requestId = last?.signature === signature ? last.requestId : crypto.randomUUID();
  remember(sessionStorage, attemptKey, JSON.stringify({ signature, requestId }));
  working.value = true;
  error.value = '';
  try {
    // modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
    // modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
    const token = props.token();
    // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
    const browserTab = intent === 'ask' &&
      (context.kind === 'smart-client' || context.kind === 'page' && context.control) ? observerTab : undefined;
    // end
    if (generation !== seq || disposed || props.token() !== token) return;
    const { id } = await api('chats/' + c + '/turns', {
      // modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
      requestId,
      ...(reviewRunId ? {reviewRunId} : {}),
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      question: q,
      // end
      ...(chosen && {modelSelection:chosen}),
      intent,
      // end
      context,
// modified by jinlong.feng at 2026-11-23 KF选中脚本通用解释
      ...(intent==='ask' && context.dirty && context.editor?.digest && typeof ctx.scriptText==='string' && {scriptDraft:ctx.scriptText}),
// end
      browserTab,
    });
    // end
    // end
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
    if (id && generation === seq && !disposed) acknowledged?.();
    // end
    remember(sessionStorage, attemptKey, '');
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
    if (intent === 'ask' && !followUp) {
    // end
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
      // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
      if (!outgoing.editing && stored(sessionStorage, key) === outgoing.input) remember(sessionStorage, key, '');
      if (id && seq === generation && key === draftKey()) outgoing.accept();
      // end
// end
    }
    if (generation !== seq || disposed) return;
    await refresh(c);
    await follow(id, c);
  } catch (e) {
    showError(e);
  } finally {
    if (generation === seq) working.value = false;
  }
}
async function decide(id, decision) {
  if (working.value) return;
  working.value = true;
  error.value = '';
  try {
    await api('proposals/' + id + '/decision', { decision });
    await refresh();
  } catch (e) {
    showError(e);
    await refresh().catch(showError);
  } finally {
    working.value = false;
  }
}
async function cancel() {
  try {
    await api('runs/' + running.value + '/cancel', {});
  } catch (e) {
    showError(e);
  }
}
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
watch(() => [props.context.kind, props.context.projectId, props.context.object], () => {
  if (!question.value) recoverDraft();
});
// end
onMounted(() => {
  void init();
  window.addEventListener('focus', revisit);
  document.addEventListener('visibilitychange', revisit);
});
onBeforeUnmount(() => {
  disposed = true;
  generation++;
  controller?.abort();
  window.removeEventListener('focus', revisit);
  document.removeEventListener('visibilitychange', revisit);
});
</script>
<!-- modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗 -->
<template>
<!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
  <div
    ref="surface"
    class="assistant-float"
    :class="{ 'in-editor': embedded, 'is-docked': minimized, 'is-mini': mini }"
    :style="embedded ? undefined : geometry"
  >
    <button
      v-show="minimized"
      ref="dock"
      class="assistant-dock"
      :title="running ? '正在回复 · 恢复小窗' : '恢复开发助手小窗'"
      aria-label="恢复开发助手小窗"
      @click="emit('restore')"
    >
      <span class="kf-mark" aria-hidden="true">KF</span>
      <span v-if="running" class="dock-running" aria-hidden="true"></span>
    </button>
<!-- end -->
    <section
      v-show="!minimized"
      class="kf-assistant"
      role="dialog"
      aria-modal="false"
      aria-label="开发助手"
      @keydown.esc.stop="minimizeOnEscape"
    >
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
      <header class="window-bar">
<!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
        <div
          ref="handle"
          class="window-handle"
          tabindex="0"
          role="group"
          :aria-label="mini ? '开发助手小窗' : '移动开发助手窗口，使用方向键或拖动，Shift 加方向键调整大小'"
          :title="mini ? '双击放大' : '拖动移动，双击最大化，Shift 加方向键调整大小'"
          @pointerdown="startDrag($event)"
          @pointermove="moveDrag"
          @pointerup="endDrag"
          @pointercancel="endDrag"
          @lostpointercapture="endDrag"
          @keydown="moveByKey"
          @dblclick="toggleMaximized"
        >
          <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
          <span class="kf-mark" aria-hidden="true">KF</span><strong>开发助手</strong
          ><span class="window-context" :title="contextLabel">{{ contextLabel }}</span>
          <!-- end -->
        </div>
        <div class="window-controls">
          <button v-if="!mini" type="button" aria-label="切换到右下角小窗" title="切换到右下角小窗" @click="emit('shrink')"><BottomRight /></button>
          <button type="button" aria-label="最小化开发助手" title="最小化到右下角" @click="minimize">
            <Minus />
          </button>
          <button
            type="button"
            :aria-label="mini ? '放大开发助手' : maximized ? '还原窗口' : '最大化窗口'"
            :title="mini ? '放大开发助手' : maximized ? '还原窗口' : '最大化窗口'"
            @click="toggleMaximized"
          >
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
            <CopyDocument v-if="!mini && maximized" />
            <span v-else class="window-maximize" aria-hidden="true"></span>
            <!-- end -->
          </button>
          <button type="button" aria-label="关闭开发助手" title="关闭" @click="emit('close')">
            <Close />
          </button>
        </div>
      </header>
<!-- end -->
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
      <AssistantItemMenu v-if="itemMenu && !mini" :item="itemMenu" :save="manageItem" @close="closeMenu" />
<!-- end -->
      <div v-show="mini || !codeReading" class="assistant-body">
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
        <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
        <AssistantSidebar
          v-if="sidebarVisible"
          :plans="plans"
          :plan-id="planId"
          :chat-id="chatId"
          :busy="working"
          @choose="openThread"
          @manage="openMenu"
          @create="startNaming"
          :pending-count="totalPending"
          @history="switchTab('history', $event)"
          @collapse="toggleSidebar"
        />
        <!-- end -->
<!-- end -->
        <button
          v-if="compact && sidebarVisible"
          class="sidebar-scrim"
          aria-label="关闭会话导航"
          @click="toggleSidebar"
        />
        <div class="assistant-main">
<!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
          <div v-if="owner && !mini" class="thread-heading">
<!-- end -->
            <button
              v-if="!sidebarVisible"
              class="icon-button"
              title="展开会话栏"
              aria-label="展开会话栏"
              @click="toggleSidebar"
            >
              <Expand />
            </button>
            <button
              v-if="currentPlan && data && tab === 'chat' && !form"
              class="thread-name"
              aria-label="切换方案或对话"
              :title="currentPlan.title + ' / ' + data.title"
              @click="switchTab('history')"
            >
              {{ data.title }}<ArrowDown />
            </button>
            <strong v-else>{{
              form
                ? form === 'plan'
                  ? '新建方案'
                  : '新建对话'
                : tab === 'plan'
                  ? '方案清单'
                  : tab === 'history'
                    ? '对话历史'
                    : '对话'
            }}</strong>
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
            <button v-if="data && tab === 'chat' && !form" type="button" class="icon-button find-trigger"
              title="搜索当前对话" aria-label="搜索当前对话" :aria-expanded="findOpen" @click="toggleFind"><Search /></button>
            <button
              v-if="currentPlan && !form && !showRail"
              class="view-action"
              @click="togglePlan"
            >
              <!-- end -->
              <component :is="tab === 'chat' ? Tickets : ChatLineRound" />{{
                tab === 'chat' ? '方案清单' : '返回对话'
              }}
              <span v-if="tab === 'chat' && pending.length" class="pending-count">{{ pending.length }}</span>
            </button>
          </div>
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <div v-if="findOpen" class="thread-find" role="search" @keydown.esc.stop.prevent="toggleFind">
            <input ref="findField" v-model="findText" type="search" aria-label="查找消息" placeholder="查找当前对话"
              @keydown.enter.prevent="!isComposing($event) && advanceMatch($event.shiftKey ? -1 : 1)" />
            <span v-if="findText.trim()" aria-live="polite">{{ matchId ? matchIndex + 1 : 0 }} / {{ matches.length }}</span>
            <button type="button" class="icon-button" aria-label="上一轮" :disabled="!matches.length" @click="advanceMatch(-1)"><ArrowUp /></button>
            <button type="button" class="icon-button" aria-label="下一轮" :disabled="!matches.length" @click="advanceMatch(1)"><ArrowDown /></button>
            <button type="button" class="icon-button" aria-label="关闭搜索" @click="toggleFind"><Close /></button>
          </div>
          <!-- end -->
          <div v-if="error" class="error" role="alert">
            {{ error }} <button v-if="!data" class="text-button" @click="init">重试</button>
          </div>
          <!-- modified by jinlong.feng at 2026-11-23 KF对话轮次导航 -->
          <div class="conversation-layout">
            <!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
            <TurnNavigator v-if="chatVisible && !mini" :turns="data.turns" :scroller="scrollBox" @navigate="followLatest=false" />
            <!-- end -->
            <main ref="scrollBox" class="conversation" @scroll.passive="rememberScroll">
              <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
              <QuoteSelection v-if="chatVisible" :disabled="!!running || working" @cite="messageRevision.cite"/>
              <!-- end -->
          <!-- end -->
            <!-- modified by jinlong.feng at 2026-11-24 KF半成品方案接手 -->
            <!-- modified by jinlong.feng at 2026-11-24 KF方案接手入口呈现 -->
            <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
            <!-- modified by jinlong.feng at 2026-11-24 新建方案与工程接手分离 -->
            <!-- modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做 -->
            <!-- modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离 -->
            <!-- modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性 -->
            <!-- modified by jinlong.feng at 2026-11-26 方案背景与草稿确认 -->
<!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
            <div v-show="!mini" class="assistant-plan-widgets">
<!-- end -->
            <PlanGoal v-if="data && !loading && !form && ['chat','plan'].includes(tab)"
              :key="owner + planId + chatId" :plan="planId" :chat="chatId" :context="context" :token="token"
              :editable="tab==='plan'" :description="data.description" @open-draft="openPlanDraft"
              :show-task="data.hasGoal && !boardShowsTask && (tab==='plan' || !data.turns.length || data.turns.at(-1)?.source?.delivery==='plan-guide')"
              :revision="data.turns.at(-1)?.id + '/' + data.turns.at(-1)?.status" @saved="refresh().catch(showError)" />
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
            <!-- modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化 -->
            <PlanHandoff ref="handoff" v-if="data && !loading && !form && ['chat','plan'].includes(tab) && supportsHandoff && (tab==='plan' || !data.hasGoal || pendingReviews.length)"
              :summarized="showRail"
              :key="owner" :plan="planId" :chat="chatId" :context="context" :token="token" :expanded="tab==='plan'"
              :plan-title="currentPlan?.title" @task-shown="boardShowsTask = $event" @review="choosingProjects = $event"
              @open="switchTab('plan')" @continue="continueCalculation" @membership="refresh().catch(showError)" />
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- end -->
<!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
            </div>
<!-- end -->
            <p v-if="loading" class="muted">正在读取个人工作区…</p>
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
            <form v-else-if="!mini && form" class="name-form" @submit.prevent="create()">
              <button type="button" class="text-button back" @click="form = ''"><Back />返回</button>
              <label
                >新方案名称<input v-model="name" maxlength="80" autofocus required
              /></label>
              <div class="actions">
                <button class="primary" :disabled="working || !name.trim()">创建</button
                ><button type="button" class="secondary" @click="form = ''">取消</button>
              </div>
            </form>
<!-- end -->
            <div v-else-if="!currentPlan && owner" class="empty-state">
              <FolderOpened class="empty-icon" />
              <!-- modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料 -->
              <p>你想了解什么，或准备做哪项工作？</p>
              <button class="text-button" @click="editName('plan')"><Plus />新建方案</button>
              <!-- end -->
            </div>
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
            <div v-else-if="currentPlan && !chatId && (mini || tab !== 'history')" class="empty-state">
              <p>此方案暂无对话</p>
              <button class="text-button" :disabled="working" @click="startNaming('chat')"><Plus />新建对话</button>
            </div>
<!-- end -->
            <template v-else-if="!mini && currentPlan && tab === 'history'">
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
              <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
              <AssistantHistorySearch :key="owner" :plans="plans" :api="api" :chat-id="chatId"
                :busy="working || !!running || !!savingReview" :pending-count="totalPending"
                v-model:pending-only="pendingOnly" v-model:query="historyQuery" @open="openHistoryResult" />
              <template v-if="!historyQuery.trim() && !pendingOnly">
                <div class="section-heading">
                  <h2>个人方案</h2>
                  <button class="text-button" @click="editName('plan')"><Plus />新建方案</button>
                </div>
                <button class="secondary new-chat" :disabled="working" @click="startNaming('chat')">
                  <EditPen />在此方案新开对话
                </button>
                <div v-for="p in plans" :key="p.id" class="group">
                  <h3 tabindex="0" @contextmenu.prevent.stop="openMenu($event, 'plans', p)"><FolderOpened />{{ p.title }}</h3>
                  <button
                    v-for="c in p.chats"
                    :key="c.id"
                    class="history-row"
                    @contextmenu.prevent.stop="openMenu($event, 'chats', c)"
                    :class="{ current: c.id === chatId }"
                    @click="openThread(p.id, c.id)"
                  >
                    <ChatLineRound /><span>{{ c.title }}</span
                    ><small v-if="c.pendingReviews">{{ c.pendingReviews }} 待处理</small>
                    <small v-if="c.id === chatId">当前</small><ArrowRight v-else />
                  </button>
                </div>
              </template>
              <!-- end -->
<!-- end -->
            </template>
            <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
            <template v-else-if="!mini && data && tab === 'plan' && !choosingProjects">
              <!-- end -->
              <div class="planbar">
                <FolderOpened /><span>{{ currentPlan.title }}</span
                ><small>第 {{ data.revision }} 版</small>
              </div>
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
              <button v-if="deferredTitle" type="button" class="deferred-action" @click="deferReview(false)">
                待处理 · {{ deferredTitle }} <ArrowRight />
              </button>
              <!-- end -->
              <h2>已确认清单</h2>
              <p v-if="!confirmed.length" class="muted">确认后的方案条目会出现在这里。</p>
              <div v-for="p in confirmed" :key="p.id" class="item">
                <CircleCheck />
                <div>
                  <p>{{ p.body }}</p>
                  <small>第 {{ p.version }} 版</small>
                </div>
              </div>
              <h2 v-if="pending.length" class="pending-heading">待本人确认</h2>
              <article v-for="p in pending" :key="p.id" class="proposal">
                <small>新增 · 基于第 {{ p.base }} 版</small>
                <p>{{ p.body }}</p>
                <div class="actions">
                  <button
                    class="primary"
                    :disabled="working || p.base !== data.revision"
                    @click="decide(p.id, 'confirmed')"
                  >
                    确认加入清单</button
                  ><button class="secondary" :disabled="working" @click="decide(p.id, 'rejected')">
                    拒绝
                  </button>
                </div>
                <small v-if="p.base !== data.revision">方案已更新，请重新核对并生成提议。</small>
              </article>
            </template>
            <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
            <template v-else-if="data && (mini || tab === 'chat')">
              <!-- end -->
              <!-- modified by jinlong.feng at 2026-11-24 新建方案与工程接手分离 -->
              <!-- modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做 -->
              <div v-if="!data.turns.length && !data.hasGoal" class="empty-state chat-empty">
              <!-- end -->
                <ChatLineRound class="empty-icon" />
                <p>
                  {{
                    model
                      ? '你想了解什么，或准备做哪项工作？'
                      : isObject
                        ? '可以先核对当前对象的已保存配置。'
                        : '进入工程，或在数据源管理中单选一个工程，即可核对已保存配置。'
                  }}
                </p>
              </div>
              <!-- end -->
              <!-- modified by jinlong.feng at 2026-11-23 KF对话轮次导航 -->
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
              <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
              <article v-for="turn in data.turns" :key="turn.id" :data-turn-id="turn.id" class="turn"
                :class="{ 'found-turn': (findOpen ? matchId : historyHighlight) === turn.id }">
              <!-- end -->
              <!-- end -->
              <!-- end -->
                <!-- modified by jinlong.feng at 2026-11-23 KF对话文档格式适配 -->
                <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
                <div v-if="turn.question" class="question" style="position:relative">
                  <AssistantReply :text="turn.question" />
                  <MessageActions :text="turn.question" :disabled="!!running || working || !!editing"
                    @edit="messageRevision.revise"/>
                </div>
                <!-- end -->
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
                <QueryActivity
                  :phase-label="activityLabel(turn)"
                  :steps="turnActivities(turn)"
                  :status="turn.status"
                  :created="turn.created"
                  :completed-at="turn.completedAt"
                  :clock-offset="data.clockOffset"
                  :progress="running === turn.id ? (partial ? '正在生成回复' : progress) : ''"
                  :has-details="!!(kindLabels[turn.context?.kind] || (turn.source && turn.status !== 'active'))"
                >
                  <template #details>
                    <div v-if="kindLabels[turn.context?.kind]">{{ kindLabels[turn.context.kind] }}</div>
                    <div v-if="turn.source && turn.status !== 'active'" class="reply-source"
                      :title="[...(turn.source.tools || []), ...(turn.source.basis || [])].join(' · ')">
                      来源 · {{ turn.source.label }}
                    </div>
                  </template>
                </QueryActivity>
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
                <AssistantReply v-if="answerForTurn(turn)" :text="answerForTurn(turn)"
                  :foldable="turn.status === 'done' && running !== turn.id"
                  :reveal="(findOpen ? matchId : historyHighlight) === turn.id" />
                <!-- end -->
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
                <div v-if="turn.evidence" class="evidence">
                  <button type="button" class="evidence-toggle" :aria-expanded="expanded === turn.id" @click="reveal(turn.id)">
                    <strong>{{ turn.evidence.source?.includes('连接') ? '绑定路径' : '已保存配置' }}</strong>
                    查看依据 <component :is="expanded === turn.id ? ArrowDown : ArrowRight" />
                  </button>
                  <div v-if="expanded !== turn.id" class="evidence-preview">
                    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
                    <div v-for="(fact, index) in evidencePreview(turn.evidence)" :key="index">
                      <DocumentChecked v-if="fact.icon === 'document'" aria-hidden="true"/>
                      <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path v-if="fact.icon === 'trend'" d="M2 18 9 10l5 5 8-9m-4 0h4v4"/>
                        <path v-else d="M5 10a7 7 0 0 1 14 0v3l2 4v1H3v-1l2-4zM10 21a3 3 0 0 0 4 0M12 2v1"/>
                      </svg>
                      <strong :title="fact.label">{{ fact.label }}</strong>
                      <Right aria-hidden="true"/>
                      <div class="evidence-path" :title="fact.value" :aria-label="fact.value" role="group">
                        <template v-for="(part, position) in fact.segments" :key="position">
                          <Right v-if="position" aria-hidden="true"/>
                          <span>{{ part }}</span>
                        </template>
                      </div>
                    </div>
                    <!-- end -->
                  </div>
                  <!-- end -->
                  <div v-if="expanded === turn.id" class="evidence-detail">
                    <!-- modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据 -->
                    <small>{{ turn.evidence.at }} · {{ turn.evidence.id }}</small>
                    <p v-if="turn.evidence.digest">
                      来源 {{ turn.evidence.source }} · 指纹 {{ turn.evidence.digest.slice(0, 12) }}
                    </p>
                    <!-- end -->
                    <dl>
                      <template v-for="(f, i) in turn.evidence.facts" :key="i"
                        ><dt>{{ f.label }}</dt>
                        <dd>{{ f.value }}</dd></template
                      >
                    </dl>
                    <p v-for="g in turn.evidence.gaps" :key="g">{{ g }}</p>
                  </div>
                </div>
                <button
                  v-if="data.proposals.some((p) => p.run === turn.id)"
                  class="text-button"
                  @click="switchTab('plan')"
                >
                  <Tickets />查看方案差异<ArrowRight />
                </button>
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
                <!-- modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化 -->
                <AssistantReviewChoices ref="reviewCards" v-if="turn.id === reviewItem?.turn.id"
                  :identity="reviewItem.identity" :choices="reviewItem.choices" :deferred="!!deferredTitle"
                  :busy="working || !!running || handoff?.busy || !!savingReview"
                  :can-ask="modelAvailable && modelChoice.ready.value && !modelChoice.unavailable.value"
                  @focus="focusTarget" @follow-up="askAboutSource" @defer="deferReview"
                  @resize="nextTick(showLatestMessage)" />
                <!-- end -->
                <div v-if="reviewReceipts.has(turn.id) && turn.status === 'done'" class="review-result" role="status">
                  <CircleCheck aria-hidden="true" />
                  <span :title="reviewReceipts.get(turn.id).label">{{ reviewReceipts.get(turn.id).label }}</span>
                  <button v-if="reviewReceipts.get(turn.id).detail" type="button" class="text-button"
                    @click="switchTab('plan')">查看回读详情 <ArrowRight /></button>
                </div>
                <!-- end -->
                <!-- end -->
                <!-- end -->
              </article>
            </template>
            </main>
          <!-- modified by jinlong.feng at 2026-11-23 KF对话轮次导航 -->
          </div>
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料 -->
          <footer v-if="(data || (owner && !currentPlan && !loading)) && (mini || (tab === 'chat' && !form))" class="composer-area">
            <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
            <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
            <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
            <AssistantComposer ref="composer" v-model="messageInput" label="向开发助手提问"
              :placeholder="modelAvailable ? '向开发助手提问…' : '模型未启用，可先记下问题…'"
              :can-send="canAsk" :cancelable="!!running" cancel-label="停止"
              :send-title="modelAvailable ? '发送 · Enter' : '云端模型未启用'"
              @input="saveDraft" @keydown.enter="submitOnEnter" @send="send('ask')" @cancel="cancel">
            <!-- end -->
              <!-- end -->
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
              <template #selection>
                <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
                <RevisionContext :editing="!!editing" :quote="citation" :scope="contextLabel"
                  @dismiss="messageRevision.cancel" @remove="citation=null"/>
                <!-- end -->
                <div v-if="smartEntry" class="scope-line" role="group" aria-label="当前核对范围">
                  <Aim aria-hidden="true" />
                  <template v-if="contextName && !projectOnly">
                    <span :title="contextName">{{ contextName }}</span>
                    <small v-if="context.selectionLabel && contextFile" :title="contextFile">{{ contextFile.split('/').at(-1) }}</small>
                    <button type="button" aria-label="取消本次选区" title="仅在助手中取消选区，改为核对工程"
                      @click="projectOnly=true"><Close /></button>
                  </template>
                  <template v-else>
                    <span :title="contextLabel">{{ contextLabel }}</span>
                    <button v-if="projectOnly" type="button" @click="projectOnly=false">恢复选区</button>
                    <small v-else>当前工程</small>
                  </template>
                </div>
              </template>
              <!-- end -->
              <template #tools>
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
                <details v-if="isObject && (!mini || smartEntry)" ref="actionsMenu" class="assistant-quick-menu"
                  @keydown.esc.stop="closeActions" @focusout="!$event.currentTarget.contains($event.relatedTarget) && closeActions()">
                <!-- end -->
                  <summary title="快捷操作" aria-label="快捷操作"><Plus /></summary>
                  <div class="quick-actions" @mousedown.prevent>
                    <button type="button" :disabled="working || !!running" @click="quickAction('lookup')">
                      <DocumentChecked />{{ context.kind === 'smart-client' ? '追踪页面绑定' : '核对已保存配置' }}
                    </button>
                    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
                    <template v-if="smartEntry">
                      <button type="button" :disabled="working || !!running || contextTools?.busy" @click="inspectContext('variables')">
                        <DataAnalysis />核对工程变量
                      </button>
                      <button type="button" :disabled="working || !!running || contextTools?.busy" @click="inspectContext('forward')">
                        <Connection />查看数据来源
                      </button>
                      <button type="button" :disabled="working || !!running || contextTools?.busy" @click="inspectContext('read_runtime')">
                        <Monitor />检查部署状态
                      </button>
                    </template>
                    <!-- end -->
                    <button v-if="context.kind !== 'smart-client'" type="button" :disabled="working || !!running"
                      @click="quickAction('propose')"><Tickets />整理方案提议</button>
                  </div>
                </details>
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端开发操作指导 -->
                <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
                <ContextTools ref="contextTools" :key="context.guideModule || context.kind" :context="queryContext" :token="token" :chat-id="chatId" />
                <!-- end -->
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
              </template>
              <template #model>
                <ConversationModelPicker :state="modelChoice" :disabled="working || !!running"/>
              </template>
              <template #status>
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 -->
                <small v-if="!modelChoice.managed.value && !modelChoice.error.value" :title="model ? '自由提问由模型回答，每条回复单独标注来源' : '仍可核对已保存配置'">
                  {{ model ? '模型已启用' : '只读查询' }}
                </small>
                <!-- end -->
              </template>
            </AssistantComposer>
            <!-- end -->
            <small v-if="context.dirty" class="unsaved">有未保存修改 · 当前查询读取上次保存的版本</small>
          </footer>
          <!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
        </div>
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <AssistantPlanSummary v-if="showRail" :key="chatId" :title="currentPlan.title" :board="board" :data="data"
          :deferred-title="deferredTitle" @resume-review="deferReview(false)"
          :review-step="reviewStep" :confirmed="confirmed" :pending="pending" :busy="working || !!running || handoff?.busy"
          @collapse="togglePlan" @open="switchTab('plan')" @decide="decide" @locate="locateTurn" />
        <!-- end -->
        <!-- end -->
        <!-- end -->
      </div>
      <AssistantCodeBlock
        v-if="codeReading && !mini"
        :code="codeReading.code"
        :language="codeReading.language"
        :title="codeReading.title"
        reading
      />
<!-- modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口 -->
<!-- modified by jinlong.feng at 2026-11-27 KF助手小窗尺寸记忆 -->
      <template v-if="mini || !maximized">
        <span
          v-for="edge in mini ? ['n', 'w', 'nw'] : ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']"
          :key="edge"
          class="resize-edge"
          :data-edge="edge"
          :title="mini ? '拖动调整小窗大小' : undefined"
          aria-hidden="true"
          @pointerdown.prevent="startDrag($event, edge)"
          @pointermove="moveDrag"
          @pointerup="endDrag"
          @pointercancel="endDrag"
          @lostpointercapture="endDrag"
        />
      </template>
<!-- end -->
<!-- end -->
      <!-- end -->
    </section>
  </div>
</template>
<style scoped src="./assistant-window.css"></style>
<!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
<style scoped src="./assistant-workbench.css"></style>
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
<style scoped src="./assistant-message.css"></style>
<!-- end -->
<!-- end -->
<!-- end -->
