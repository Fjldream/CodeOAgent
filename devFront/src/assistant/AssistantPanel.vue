<!-- modified by jinlong.feng at 2026-11-20 KF开发助手M1 -->
<script setup>
// modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue';
import { assistantJson, assistantRequest, consumeEvents } from './api.js';
import { Expand, FullScreen, CopyDocument } from '@element-plus/icons-vue';
import AssistantCodeBlock from './AssistantCodeBlock.vue';
// modified by jinlong.feng at 2026-11-23 KF对话轮次导航
import TurnNavigator from './TurnNavigator.vue';
// end
import AssistantReply from './AssistantReply.vue';
import AssistantSidebar from './AssistantSidebar.vue';
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
import AssistantItemMenu from './AssistantItemMenu.vue';
// end
// end
// modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
import {
  Aim,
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
  Top,
  VideoPause,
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
import { snapshotContext } from './editor-context.js';
import ContextTools from './ContextTools.vue';
// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import PlanHandoff from './PlanHandoff.vue';
// modified by jinlong.feng at 2026-11-24 个人方案目标与跨工程续做
import PlanGoal from './PlanGoal.vue';
// end
// modified by jinlong.feng at 2026-11-24 KF方案接手入口呈现
const supportsHandoff = computed(() =>
  ['alarm', 'calculation', 'period', 'request', 'collection', 'datasource'].includes(props.context.kind),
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
const canAsk = computed(() => modelChoice.ready.value && !modelChoice.unavailable.value && modelAvailable.value && !working.value && !running.value && !!question.value.trim());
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
  question.value='查看当前方案草稿 v'+version;
  void send('ask');
}
function switchTab(id) {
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
  remember(sessionStorage, draftKey(), event.target.value);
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
const latestTurn = computed(() => data.value?.turns.at(-1));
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
    data.value = result;
    return result;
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
  planId.value = p;
  chatId.value = c;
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
                current.control !== e.control ||
                current.object !== e.page
              )
                return;
              const editorObservation = currentEditorText(current);
              const observation = await captureRuntime(token, current);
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
      running.value = '';
      partial.value = '';
      // modified by jinlong.feng at 2026-11-23 KF助手对话底部跟随
      progress.value = '';
      // end
    }
  }
}
async function send(intent) {
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
  if (working.value || running.value) return;
// end
  const q =
    intent === 'lookup'
      ? '核对当前对象的已保存配置'
      : intent === 'propose'
        ? '根据本次配置读回整理一项方案提议'
        : question.value.trim();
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
    ctx = { ...props.context };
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
    const browserTab =
      intent === 'ask' && context.kind === 'page' && context.control ? observerTab : undefined;
    if (generation !== seq || disposed || props.token() !== token) return;
    const { id } = await api('chats/' + c + '/turns', {
      requestId,
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      question: q,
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
    remember(sessionStorage, attemptKey, '');
    if (intent === 'ask') {
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
      if (stored(sessionStorage, key).trim() === q) remember(sessionStorage, key, '');
      if (key === draftKey() && question.value.trim() === q) question.value = '';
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
          <span class="kf-mark" aria-hidden="true">KF</span><strong>开发助手</strong
          ><span class="window-context">{{ contextLabel }}</span>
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
            <component :is="!mini && maximized ? CopyDocument : FullScreen" />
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
        <AssistantSidebar
          v-if="sidebarVisible"
          :plans="plans"
          :plan-id="planId"
          :chat-id="chatId"
          :busy="working"
          @choose="openThread"
          @manage="openMenu"
          @create="startNaming"
          @history="switchTab('history')"
          @collapse="toggleSidebar"
        />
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
            <button
              v-if="currentPlan && !form"
              class="view-action"
              @click="switchTab(tab === 'chat' ? 'plan' : 'chat')"
            >
              <component :is="tab === 'chat' ? Tickets : ChatLineRound" />{{
                tab === 'chat' ? '方案清单' : '返回对话'
              }}
              <span v-if="tab === 'chat' && pending.length" class="pending-count">{{ pending.length }}</span>
            </button>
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
            <PlanHandoff v-if="data && !loading && !form && ['chat','plan'].includes(tab) && supportsHandoff && (tab==='plan' || !data.hasGoal)"
              :key="owner" :plan="planId" :chat="chatId" :context="context" :token="token" :expanded="tab==='plan'"
              :plan-title="currentPlan?.title" @task-shown="boardShowsTask = $event" @review="choosingProjects = $event"
              @open="switchTab('plan')" @continue="continueCalculation" @membership="refresh().catch(showError)" />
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
              <div class="section-heading">
                <h2>对话历史</h2>
                <button class="text-button" @click="editName('plan')"><Plus />新建方案</button>
              </div>
<!-- modified by jinlong.feng at 2026-11-26 KF方案与对话管理 -->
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
                  @click="
                    tab = 'chat';
                    choose(p.id, c.id);
                  "
                >
                  <ChatLineRound /><span>{{ c.title }}</span
                  ><small v-if="c.id === chatId">当前</small><ArrowRight v-else />
                </button>
<!-- end -->
              </div>
            </template>
            <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
            <template v-else-if="!mini && data && tab === 'plan' && !choosingProjects">
              <!-- end -->
              <div class="planbar">
                <FolderOpened /><span>{{ currentPlan.title }}</span
                ><small>第 {{ data.revision }} 版</small>
              </div>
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
              <article v-for="turn in data.turns" :key="turn.id" :data-turn-id="turn.id" class="turn">
              <!-- end -->
                <!-- modified by jinlong.feng at 2026-11-23 KF对话文档格式适配 -->
                <div v-if="turn.question" class="question"><AssistantReply :text="turn.question" /></div>
                <!-- end -->
                <div class="reply-author">
                  <!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
                  <span class="kf-mark reply-mark" aria-hidden="true">KF</span><strong>KF 助手</strong>
                  <!-- end -->
                  <!-- modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据 -->
                  <small v-if="kindLabels[turn.context?.kind]">{{ kindLabels[turn.context.kind] }}</small>
                  <!-- end -->
                </div>
                <!-- modified by jinlong.feng at 2026-11-20 KF助手模型统一答复 -->
                <small
                  v-if="turn.source && turn.status !== 'active'"
                  class="reply-source"
                  :title="[...(turn.source.tools || []), ...(turn.source.basis || [])].join(' · ')"
                >
                  来源 · {{ turn.source.label }}
                </small>
                <!-- end -->
                <!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
                <!-- modified by jinlong.feng at 2026-11-23 KF计算工程业务总览 -->
                <!-- modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤 -->
                <!-- modified by jinlong.feng at 2026-12-07 开发助手实时处理状态 -->
                <QueryActivity
                  show-live-steps
                  v-if="turn.status !== 'hidden' && (turn.status === 'active' || turn.completedAt || turn.activities?.length)"
                  :steps="turnActivities(turn)"
                  :status="turn.status"
                  :created="turn.created"
                  :completed-at="turn.completedAt"
                  :clock-offset="data.clockOffset"
                  :progress="running === turn.id ? (partial ? '正在生成回复' : progress) : ''"
                />
                <!-- end -->
                <AssistantReply v-if="turn.answer || turn.status === 'interrupted'"
                  :text="turn.answer || '本轮已中断，可重新提问。'" />
                <!-- end -->
                <!-- end -->
                <div v-if="turn.evidence" class="evidence">
                  <button
                    type="button"
                    class="text-button"
                    :aria-expanded="expanded === turn.id"
                    @click="reveal(turn.id)"
                  >
                    <DocumentChecked />查看已保存配置证据<component
                      :is="expanded === turn.id ? ArrowDown : ArrowRight"
                    />
                  </button>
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
              </article>
              <!-- modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗 -->
              <AssistantReply v-if="partial" :text="partial" class="streaming-reply" />

              <!-- end -->
            </template>
            </main>
          <!-- modified by jinlong.feng at 2026-11-23 KF对话轮次导航 -->
          </div>
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料 -->
          <footer v-if="(data || (owner && !currentPlan && !loading)) && (mini || (tab === 'chat' && !form))" class="composer-area">
            <!-- end -->
            <div v-if="isObject" class="quick-actions">
              <button :disabled="working || !!running" @click="send('lookup')">
                <DocumentChecked />核对已保存配置</button
              ><button :disabled="working || !!running" @click="send('propose')">
                <Tickets />整理方案提议
              </button>
            </div>
            <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
            <AssistantComposer v-model="question" label="向开发助手提问"
              :placeholder="modelAvailable ? '向开发助手提问…' : '模型未启用，可先记下问题…'"
              :can-send="canAsk" :cancelable="!!running" :action-icon="running ? VideoPause : Top"
              :send-title="modelAvailable ? '发送 · Enter' : '云端模型未启用'"
              @input="saveDraft" @keydown.enter="submitOnEnter" @send="send('ask')" @cancel="cancel">
              <template #tools>
                <ContextTools :key="context.kind" :context="context" :token="token" :chat-id="chatId" />
                <div class="context" :title="contextLabel"><Aim /><span>{{ contextLabel }}</span></div>
              </template>
              <template #status>
                <!-- modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 -->
                <ConversationModelPicker :state="modelChoice" :disabled="working || !!running"/>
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
<!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
<style scoped src="./assistant-message.css"></style>
<!-- end -->
<!-- end -->
<!-- end -->
