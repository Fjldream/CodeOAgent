<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
import StudioVersions from './StudioVersions.vue';
import StudioWelcome from './StudioWelcome.vue';
import StudioToolMenu from './StudioToolMenu.vue';
// end
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
import {useClientProjectConfirmation} from '@/composables/useClientProjectConfirmation.js';
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import { requestWorkbenchEdit } from './assistant-edit.js';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿

// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// end
// end
// end
// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import { useStudioConversation } from './studio-conversation.js';
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
import {shallowRef} from 'vue';
import {matchesTurnEdit,recordTurnEdit,turnChanges} from './studio-turn-changes.js';
// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
import {mergePointBindings,pointDescription,verifiedPendingPoints} from '../../../dev/ai-client/src/point-binding.mjs';
// end
// end
import { browserHistory, withProjectHistory } from './studio-history-store.js';
// end
// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
import { attemptEvidence, canResumeTurn, liveStudioPhase, runStudioReply } from './studio-chat-progress.js';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import {recordTaskUsage,taskMeterFor,taskResumeLabel} from './studio-task-meter.js';
// end
// end
// end
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
// modified by jinlong.feng at 2026-12-02 预览原位最大化
import { FullScreen, CopyDocument } from '@element-plus/icons-vue';
// end
// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
import { publishClientProject } from './client-api.js';
// end
import { ElMessage, ElMessageBox } from 'element-plus';
// end
// modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import { Connection, Document, Folder } from '@element-plus/icons-vue';
import { Picture, ZoomIn, ZoomOut, Close } from '@element-plus/icons-vue';
import {ElImageViewer} from 'element-plus';
import ReferencePicture from './ReferencePicture.vue';
// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
import {useReferencePicture} from './use-reference-picture.js';
import {picturePurpose,picturePurposeQuestion} from './picture-purpose.js';
// end
// end
// end
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { aiClientProjectPath, aiClientRequest } from './client-api.js';
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
import PreviewProgress from './PreviewProgress.vue';
// end
import LiveSnapshot from './LiveSnapshot.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
import ProjectVariables from './ProjectVariables.vue';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
import BindingPicker from './BindingPicker.vue';
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
import ProjectInspector from './ProjectInspector.vue';
import ProjectModels from './ProjectModels.vue';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
import { Setting, Box } from '@element-plus/icons-vue';
// end
// end
import ProjectDataSources from './ProjectDataSources.vue';
// end
// end

const Editor = defineAsyncComponent(() => import('./SmartClientEditor.vue'));
const props = defineProps({ initial: { type: Object, required: true } });
defineEmits(['back']);
const login = useLoginUserStore(), projectId = props.initial.projectId;
// modified by jinlong.feng at 2026-12-02 移除供水站示例入口
// modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
const draft = props.initial;
const publishesToCenter = draft.publishToCenter || draft.lifecycle === 'native';
// modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口
// end
// end
// end
const files = ref({ ...draft.files }), bindings = ref(structuredClone(JSON.parse(JSON.stringify(draft.bindings || {}))));
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { isModel, modelSummary } from '../../../dev/ai-client/src/glb-model.mjs';
import { assetType, validSourcePath } from '../../../dev/ai-client/src/project-assets.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import {loginAppearancePath, resolveLoginAppearance} from '../../../dev/ai-client/src/login-appearance.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {isLoginTarget, loginPagePath, loginPageSource} from '../../../dev/ai-client/src/login-page.mjs';
import {previewLoginPage} from './login-page.js';
// end
import {mentionsRuntimeLoginPage} from './login-edit-target.js';
const LoginAppearancePreview = defineAsyncComponent(() => import('./LoginAppearancePreview.vue'));
// end
// end
// end
const modeKey = 'kf-smart-client-mode:' + JSON.stringify([login.tenantId,login.loginInfo.userId,projectId]);
function initialMode() {
  try {
    const saved = localStorage.getItem(modeKey);
    if (saved === 'code' || saved === 'chat') return saved;
  } catch { /* Browser storage may be unavailable. */ }
  return draft.defaultMode === 'code' ? 'code' : 'chat';
}
const revision = ref(draft.revision), dirty = ref(false), mode = ref(initialMode()), dataMode = ref('mock');
// modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
const showsDraft = computed(() => ['mock','live'].includes(dataMode.value));
const previewDevice = ref('desktop');
const previewDevices = [
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
  { key: 'desktop', label: '桌面', path: 'M4 4h16q1.5 0 1.5 1.5v10Q21.5 17 20 17H4q-1.5 0-1.5-1.5v-10Q2.5 4 4 4ZM12 17v3.5m-4 0h8' },
  // end
  { key: 'tablet', label: '平板', path: 'M5 2.5h14a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1ZM12 18.5h.01' },
  { key: 'phone', label: '手机', path: 'M7 2.5h10a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1ZM11 18.5h2' },
];
const lastAppMode = ref('mock');
const previewPage = computed({
  get: () => showsDraft.value ? 'app' : 'login',
  set: page => { dataMode.value = page === 'login' ? 'login' : lastAppMode.value; },
});
const keepLivePreview = computed(() => dataMode.value === 'live' ||
  (mode.value === 'chat' && dataMode.value === 'login' && lastAppMode.value === 'live'));
watch(dataMode, next => {
  if (next === 'mock' || next === 'live') lastAppMode.value = next;
  if (next === 'login' && selection.value) clearSelection();
});
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
const unsavedEditRound = ref(null);
const savingRound = ref(null);
const savedRound = ref(null);
// end
watch(dirty, value => { if (!value) unsavedEditRound.value = null; });
// end
watch(mode, value => {
  try { localStorage.setItem(modeKey,value); } catch { /* Editing remains available. */ }
});
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
const inspectorOpen = ref(false), inspector = ref(), inspectorButton = ref();
const needsBuild = ref(false), picking = ref(false), locateOptions = ref(null);
function closeInspector() {
  inspectorOpen.value = false;
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  nextTick(() => {
    const button = inspectorButton.value?.$el;
    if (button?.getClientRects().length) button.focus({preventScroll:true});
    else projectTools.value?.focus();
  });
  // end
}
function toggleInspector() {
  if (inspectorOpen.value) inspector.value?.close();
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  else {
    if (mode.value === 'chat') smallPane.value = 'preview';
    inspectorOpen.value = true;
  }
  // end
}
function visibleFrame() {
  // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
  if (!showsDraft.value) return null;
  // end
  return previewPanel.value?.querySelector(dataMode.value === 'mock' ? '.viewport iframe:not(.staged)' : '.live-canvas iframe');
}
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
async function conversationPreview() {
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  if (dataMode.value === 'login') return {preview:'当前查看运行登录页外观；预览使用模拟登录状态。'};
  // end
  const frame = visibleFrame();
  // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
  const mode = dataMode.value === 'mock' ? '模拟数据' : '草稿联调（真实 KF 数据）';
  // end
  const state = mode + (previewOutdated.value ? '（当前预览待重新构建）' : '');
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  if (!frame?.contentWindow || frame.inert || previewMinimized.value) return {preview:state+'，预览尚未就绪。'};
// end
  const channel = new MessageChannel();
  try {
    const snapshot = await new Promise(resolve => {
      const timer = setTimeout(() => resolve(null),450);
      channel.port1.onmessage = ({data}) => {
        clearTimeout(timer);
        resolve(data && Array.isArray(data.elements) && visibleFrame() === frame ? data : null);
      };
      frame.contentWindow.postMessage({channel:'kf-preview-inspect',action:'conversation-snapshot'},'*',[channel.port2]);
    });
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (!snapshot) return {preview:state+'，当前预览未返回画面信息。'};
// end
    const {width,height} = snapshot;
    const elements = snapshot.elements.slice(0,30);
    const text = Array.isArray(snapshot.text) ? snapshot.text.slice(0,24) : [];
    while (JSON.stringify({width,height,elements,text}).length > 5400 && (text.length || elements.length)) {
      if (text.length) text.pop(); else elements.pop();
    }
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    return {preview:state+'，'+JSON.stringify({width,height,elements,text}), sceneSelection:snapshot.sceneSelection};
// end
  } finally {
    channel.port1.close();
  }
}
function previewCommand(action, data = {}) {
// end
  visibleFrame()?.contentWindow?.postMessage({channel:'kf-preview-inspect', action, ...data}, '*');
}
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import StudioSelectionTools from './StudioSelectionTools.vue';
const selectionAnchor = shallowRef(null);
let anchorId = 0;
function updateSelectionAnchor(data) {
  if (data?.anchorId !== anchorId || !selection.value) return;
  const frame = visibleFrame();
  const {box} = data;
  const validRect = rect => rect && [rect.left,rect.top,rect.right,rect.bottom].every(Number.isFinite) &&
    rect.left >= 0 && rect.top >= 0 && rect.right > rect.left && rect.bottom > rect.top;
  selectionAnchor.value = frame && validRect(box) && (!box.label || validRect(box.label))
    ? {...box,frame} : null;
}
async function useSelectionTool(action) {
  if (!selection.value || pending.value || pictureBusy.value || building.value || resizingPreview ||
      selectionAnchor.value?.frame !== visibleFrame()) return;
  if (action === 'clear') return clearSelection();
  if (action === 'source') return openFile(selectedFile.value);
  const target = anchorId;
  if (maximized.value) await togglePreviewSize();
  if (anchorId !== target || !selection.value || !promptComposer.value) return;
  smallPane.value = 'chat';
  preparePrompt(action);
}
function refreshSelectionFrame() {
  selectionAnchor.value = null;
  anchorId++;
  // end
  const instance = selectedInstance.value;
  previewCommand('selection-frame', mode.value === 'chat' && selection.value ? {
    file: selectedFile.value,
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    anchorId,
    // end
    id: instance?.regionElementId || selectionId.value,
    index: instance?.instanceIndex ?? 0,
    count: instance?.instanceCount,
    identity: instance?.identity,
  } : {});
}
function selectTool() {
// end
  picking.value = !picking.value;
  previewCommand('pick', {enabled:picking.value});
}
function locateFile(file) {
  if (!visibleFrame()) { ElMessage.info('当前预览尚未就绪。'); return; }
  locateOptions.value = null;
  previewCommand('locate', {file});
}
watch([dataMode,mode], async () => {
  picking.value = false;
  locateOptions.value = null;
  await nextTick();
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  previewCommand('pick',{enabled:mode.value === 'chat' ? false : null});
  refreshSelectionFrame();
  // end
});
const previewPanel = ref();
// end
// modified by jinlong.feng at 2026-12-02 预览原位最大化
const maximized = ref(false);
const maximizeButton = ref();
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
let resizingPreview = false;
const previewMinimized = ref(false);
const editorPane = ref();
function showIdePreview() {
  const panel = previewPanel.value;
  if (!panel || mode.value !== 'code') return;
  previewMinimized.value = false;
  if (!panel.matches(':popover-open')) panel.showPopover();
  nextTick(() => maximizeButton.value?.focus({preventScroll:true}));
}
function hideIdePreview(minimize = false) {
  if (resizingPreview) return;
  previewMinimized.value = minimize;
  // Hiding a popover removes its layout box and can reset nested document scroll offsets.
  if (!minimize) {
    maximized.value = false;
    previewPanel.value?.hidePopover();
  }
  nextTick(() => {
    const workbench = editorPane.value?.querySelector('iframe');
    if (workbench) workbench.contentWindow.focus();
    else editorPane.value?.focus({preventScroll:true});
  });
}
function previewToggled(event) {
  if (event.newState === 'closed' && !previewMinimized.value && !event.currentTarget.matches(':popover-open')) maximized.value = false;
}
// end
async function togglePreviewSize() {
  const panel = previewPanel.value;
  if (!panel || resizingPreview) return;
  resizingPreview = true;
  const expanding = !maximized.value;
  const originalMode = mode.value;
  const frame = panel.querySelector(dataMode.value === 'mock' ? '.viewport iframe:not(.staged)' : '.live-canvas iframe');
  const channel = new MessageChannel();
  try {
    if (frame?.contentWindow) {
      // The sandbox owns its scroll positions. Snapshot before the browser clamps them to the new viewport.
      await new Promise(resolve => {
        const timeout = setTimeout(resolve, 100);
        channel.port1.onmessage = () => { clearTimeout(timeout); resolve(); };
        frame.contentWindow.postMessage({channel:'kf-preview-resize', expanding}, '*', [channel.port2]);
      });
    }
    if (!panel.isConnected || originalMode !== mode.value) return;
    if (!expanding && originalMode === 'chat') panel.hidePopover();
    maximized.value = expanding;
    await nextTick();
    if (expanding && panel.isConnected && !panel.matches(':popover-open')) panel.showPopover();
    channel.port1.postMessage('resized');
    maximizeButton.value?.focus({preventScroll:true});
  } finally {
    channel.port1.close();
    resizingPreview = false;
  }
}
function restoreOnEscape(event) {
  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  if (comparison.value) return;
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  if (event.key === 'Escape' && locateOptions.value?.labels?.length && !event.defaultPrevented) {
    event.preventDefault();
    locateOptions.value = null;
    return;
  }
  if (inspectorOpen.value && mode.value === 'chat') return;
  // end
  // end
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  if (!previewMinimized.value && maximized.value && previewPanel.value?.matches(':popover-open') && event.key === 'Escape' && !event.defaultPrevented) {
// end
    event.preventDefault();
    togglePreviewSize();
  }
}
onMounted(() => window.addEventListener('keydown', restoreOnEscape));
onBeforeUnmount(() => window.removeEventListener('keydown', restoreOnEscape));
function leaveMaximizedPreview() {
  if (!maximized.value) return;
  const panel = previewPanel.value;
  if (panel?.matches(':popover-open')) panel.hidePopover();
  maximized.value = false;
}
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
watch(mode, () => {
  previewMinimized.value = false;
  leaveMaximizedPreview();
});
// end
// end
const pendingDiagnostic = ref();
let interactiveBuild = 0;
function failBuild(issue, id) {
  if (id !== interactiveBuild || !issue) return;
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  maximized.value = false;
  if (previewPanel.value?.matches(':popover-open')) previewPanel.value.hidePopover();
  // end
  locate(issue);
}
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
function buildChatPreview() {
  if (pending.value) return;
  interactiveBuild = sequence + 1;
  build();
}
// end
function requestPreview() {
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  if (pending.value || building.value) return;
  interactiveBuild = sequence + 1;
  showIdePreview();
  build();
// end
}
function editorReady() {
  const issue = pendingDiagnostic.value;
  if (issue && editor.value && activeFile.value === issue.file) {
    editor.value.focusLine(issue.line);
    pendingDiagnostic.value = null;
  }
}

// end
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
// modified by jinlong.feng at 2026-12-11 智能客户端候选稿自动消重
import {projectPageLayout,mountedVueFiles,redundantNewComposables} from './variable-usage.js';
// modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
import {checkpointCandidate, diagnosticText, draftCodeChanges, repairResumeLabel, restoreCandidate, restoreDraftCode, verifyWithRepairs} from './candidate-repair.js';
// end
// end
// end
// end
import {applicationModule} from '../../../dev/ai-client/src/project-assets.mjs';
// end
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
const pageLayout = computed(() => projectPageLayout(files.value));
// modified by jinlong.feng at 2026-12-11 精简工作台页面入口
const smallPane = ref('preview');
// end
// end
const paths = Object.keys(files.value);
const defaultFile = pageLayout.value.home !== pageLayout.value.entry ? pageLayout.value.home :
  paths.find(path => path.endsWith('/PressureCard.vue')) || (files.value[pageLayout.value.entry] && pageLayout.value.entry) || paths[0];
// end
const activeFile = ref(defaultFile), selectedFile = ref(defaultFile), selection = ref('');
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import {useMessageRevision} from '../components/message-revision.js';
import RevisionContext from '../components/RevisionContext.vue';
const issues = ref([]), editor = ref(), pending = ref(false), message = ref(''), originalPrompt = ref('');
const messageRevision = useMessageRevision(originalPrompt, () => promptComposer.value?.focus());
const {value:prompt, edit:editingMessage, quote:citation} = messageRevision;
// end
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
const blank = props.initial.template === 2;
const selectionId = ref('');
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
const selectedInstance = ref(null);
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
import { smartClientEntry } from '@/assistant/entry.js';
import { elementRange as assistantElementRange } from './element-locations.js';

function visibleAssistantPage(layout) {
  const frame = visibleFrame();
  if (!frame?.contentWindow || previewMinimized.value) return Promise.resolve(undefined);
  const candidates = new Set(layout.pages?.map(page => page.file) ?? [layout.home]);
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = file => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(file);
    };
    const timer = setTimeout(() => finish(undefined), 450);
    channel.port1.onmessage = ({ data }) => {
      const matching = Array.isArray(data) ? [...new Set(data.filter(file => candidates.has(file)))] : [];
      finish(visibleFrame() === frame && matching.length === 1 ? matching[0] : undefined);
    };
    frame.contentWindow.postMessage({channel:'kf-preview-inspect', action:'assistant-visible-files'}, '*', [channel.port2]);
  });
}

const assistantEntry = {
  kind: 'smart-client', guideModule: 'smart-client', projectId, label: draft.name || '智能客户端',
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  get selectionLabel() {
    return mode.value === 'chat' && selection.value ? selectedInstance.value?.instanceLabel || selection.value : '';
  },
  get selectionFile() {
    return mode.value === 'chat' ? (selection.value ? selectedFile.value : '') : activeFile.value;
  },
  get dirty() { return dirty.value; },
  get selectionKey() {
    return JSON.stringify([revision.value, mode.value, activeFile.value, selectionId.value,
      selectedFile.value, selection.value, selectedInstance.value?.identity, dataMode.value, dirty.value]);
  },
  // end
  async readSelection() {
    const currentRevision = revision.value;
    const hasUnsavedChanges = dirty.value;
    const selected = mode.value === 'chat' && Boolean(selection.value);
    const selectedElement = selectedInstance.value;
    const selectionIdAtSend = selectionId.value;
    const layout = pageLayout.value;
    const file = selected ? selectedFile.value : mode.value === 'code'
      ? activeFile.value : await visibleAssistantPage(layout);
    const baseContext = {kind:'smart-client', projectId, dirty:hasUnsavedChanges};
    if (currentRevision !== revision.value || hasUnsavedChanges !== dirty.value)
      return {...baseContext, dirty:true, smartClient:{revision:currentRevision}};
    if (file && !file.endsWith('.vue') && !file.endsWith('.js'))
      return {...baseContext, smartClient:{revision:currentRevision}};
    let range;
    if (selected) {
      if (typeof files.value[file] !== 'string' || !selectionIdAtSend)
        return {...baseContext, smartClient:{revision:currentRevision}};
      try {
        range = assistantElementRange(file, files.value[file], selectedElement?.regionElementId || selectionIdAtSend);
      } catch {
        return {...baseContext, smartClient:{revision:currentRevision}};
      }
    }
    return {...baseContext, smartClient:{revision:currentRevision, file, ...range}};
  },
};
onMounted(() => { smartClientEntry.value = assistantEntry; });
onBeforeUnmount(() => {
  if (smartClientEntry.value?.projectId === projectId) smartClientEntry.value = null;
});
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
function selectRenderedElement({file, id, label, selectedInstance:instance, scenePart}) {
  if (scenePart) {
    clearSelection();
    selectedFile.value = file;
    return;
  }
// end
  selectedFile.value = file;
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
  forgetPart();
// end
  selectionId.value = id || label;
  selectedInstance.value = instance?.file === file && instance.elementId === id ? instance : null;
  const cardTitle = selectedInstance.value?.instanceLabel;
  selection.value = cardTitle && cardTitle !== label ? (cardTitle + ' · ' + label).slice(0,100) : String(label || file).slice(0,80);
}
// end
// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
const historyIdentity = JSON.stringify([login.tenantId, login.loginInfo.userId]);
const initialHistoryToken = login.accessToken;
function historyToken() {
  return historyIdentity === JSON.stringify([login.tenantId, login.loginInfo.userId]) ? login.accessToken : initialHistoryToken;
}
const conversationPath = aiClientProjectPath(projectId) + '/conversation';
const localHistory = browserHistory(login.tenantId, login.loginInfo.userId, projectId);
const conversation = useStudioConversation(props.initial.capabilities?.conversationHistory ? withProjectHistory(localHistory, {
  page:before => aiClientRequest(historyToken(), conversationPath + (before ? '?before=' + encodeURIComponent(before) : ''), {signal:request.signal}),
  put:record => aiClientRequest(historyToken(), conversationPath, {method:'PUT', data:record}),
}) : localHistory);
const {turns, ready:historyReady, loading:historyLoading, before:earlierHistory, loadError:historyError, unsaved:unsavedHistory} = conversation;
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
onMounted(conversation.load);
// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import StudioProjectMemory from './StudioProjectMemory.vue';
import {confirmedDecision,useProjectMemory} from './studio-project-memory.js';
const memory = useProjectMemory({
  enabled:!!props.initial.capabilities?.projectMemory, files, bindings, revision, turns,
  request:(method,data)=>aiClientRequest(historyToken(),aiClientProjectPath(projectId)+'/memory',
    {method,data,signal:request.signal}),
  warn:text=>ElMessage.warning(text),
});
// end
import ConversationModelPicker from '@/components/ConversationModelPicker.vue';
import {useConversationModel} from '@/components/useConversationModel.js';
const modelScope = () => 'studio/'+projectId+'/'+(turns.value.at(-1)?.topicId || 'initial');
const modelChoice = useConversationModel(()=>login.accessToken,modelScope);
// end
// end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
function clearSelection() {
  selection.value = '';
  selectionId.value = '';
  selectedInstance.value = null;
  selectedFile.value = pageLayout.value.home;
}
watch([selection, selectionId, selectedFile, selectedInstance], refreshSelectionFrame, {flush:'post'});
// end
// end
// end
async function addComponent() {
  try {
    const {value} = await ElMessageBox.prompt('输入 src 下的 Vue、JS 或 CSS 文件路径','新建文件',{
      inputPlaceholder:'src/components/Overview.vue', confirmButtonText:'新建', cancelButtonText:'取消',
      inputValidator:path => typeof path === 'string' && path.length <= 180 &&
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        validSourcePath(path) && !assetType(path) &&
// end
        !Object.keys(files.value).some(key=>key.normalize('NFC').toLowerCase() === path.normalize('NFC').toLowerCase()) || '请输入尚未使用的源码路径',
    });
    files.value[value] = value.endsWith('.vue') ? '<template>\n  <section></section>\n</template>\n' : 'export {};\n';
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    if (value.endsWith('.css')) files.value[value] = '';
    dirty.value = true; openFile(value);
    // end
  } catch { /* User cancelled. */ }
}
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
const bindingTab = ref('variables');
const showSources = ref(false);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import {mergeSavedSourceBindings, sourceBindingsForSave} from './project-source-panel.js';
const returnToBindings = ref(false);
// modified by jinlong.feng at 2026-12-10 移除工程公共能力面板
function openVariableSources() {
// end
  returnToBindings.value = showBindings.value;
  showBindings.value = false;
  showSources.value = true;
}
function closeSources() {
  showSources.value = false;
  if (returnToBindings.value) { returnToBindings.value = false; showBindings.value = true; }
}
async function saveSources(dataSources, replaceLegacyAlarm) {
  if (pending.value) throw Error('工程正在处理请求，请稍后再保存。');
  pending.value = true;
  try {
    const current = await api('', 'GET');
    if (current.projectId !== projectId || current.revision !== revision.value) throw Error('草稿已变化，请重新打开工程后核对来源。');
    const saved = await api('', 'PUT', {revision:current.revision, bindings:sourceBindingsForSave(current.bindings, dataSources, replaceLegacyAlarm)});
    if (saved.projectId !== projectId || !saved.revision || !Array.isArray(saved.bindings?.dataSources)) throw Error('未取得当前工程的数据源保存回执，请重开工程核对。');
    sourceTree.value?.acceptSavedBindings(saved.bindings);
    bindings.value = mergeSavedSourceBindings(bindings.value, current.bindings, saved.bindings);
    revision.value = saved.revision;
    // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
if (mode.value === 'chat') { needsBuild.value = true; ElMessage.success('已保存到工程草稿'); }
    // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
    else if (sourceNeedsBuild.value) needsBuild.value = true;
    else build();
    // end
// end
  } finally { pending.value = false; }
}
// end
// end
// modified by jinlong.feng at 2026-12-02 工程变量维护
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
const sourceTree = ref(null);
// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import StudioDraftRecords from './StudioDraftRecords.vue';
import {draftCapacityIssue} from '../../../dev/ai-client/src/project-assets.mjs';
const draftRecords = ref(null);
function checkCapacity(candidate) {
  const problem = draftCapacityIssue(candidate);
  if (problem) throw Error(problem+'已保留当前编辑。');
}
function restoreDraft(next) {
  if (pending.value || dirty.value || !sourceTree.value) throw Error('请先保存当前修改再恢复。');
  const restoredBindings = JSON.parse(next.bindings);
  sourceTree.value.restoreFolders(next.folders);
  files.value = {...next.files};
  bindings.value = restoredBindings;
  if (!Object.hasOwn(files.value,activeFile.value)) activeFile.value = pageLayout.value.home;
  clearSelection();
  latestEdit.value = null;
  dirty.value = true;
  dataMode.value = 'mock';
  void build();
}
// end
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
import ScenePartInspector from './ScenePartInspector.vue';
import {sceneBindingSource} from './element-locations.js';
const sceneTarget = ref(null), showPart = ref(false);
const sceneEdits = new Map();
function forgetPart() { sceneTarget.value=null; showPart.value=false; }
function pickScenePart(data) {
  if (!data?.part) { forgetPart(); return; }
  const {file, elementId, part} = data;
  if (!Object.hasOwn(files.value,file) || typeof part.id !== 'string' || !/^vue(?:\.\d+)+$/.test(elementId)) return;
  clearSelection();
  selectedFile.value=file;
  sceneTarget.value={file,elementId,id:part.id,node:part.node,name:part.name,label:part.label,scope:part.scope || ''};
}
function matchesPart(row,part) { return row.id===part.id && (row.node??null)===(part.node??null); }
const sceneConfig = computed(()=>{
  const part=sceneTarget.value;
  if (!part) return {};
  try {
    const source=files.value[part.file];
    if (source !== displayed.value?.files[part.file] && sceneEdits.get(part.file)!==source)
      throw Error('源码已变化，请构建最新草稿后重新点选。');
    const config=sceneBindingSource(part.file,source,part.elementId);
    const row=config.rows.find(r=>matchesPart(r,part) && r.scope===part.scope) || config.rows.find(r=>matchesPart(r,part) && !r.scope);
    return {...config,row};
  } catch (e) {return {problem:e.message};}
});
function applyScenePart(values) {
  const part=sceneTarget.value, config=sceneConfig.value;
  if (!part || config.problem || pending.value || building.value) return;
  const rows=config.rows.filter(row=>!(matchesPart(row,part) && (row.scope || '')===part.scope));
  if (values.fields.length || (part.scope && rows.some(row=>matchesPart(row,part) && !row.scope))) rows.push({id:part.id,...(part.scope && {scope:part.scope}),...(Number.isInteger(part.node)&&{node:part.node,name:part.name}),...values});
  const source=config.replace(rows);
  files.value[part.file]=source; sceneEdits.set(part.file,source);
  dirty.value=true;
  previewCommand('apply-scene-bindings',{file:part.file,elementId:part.elementId,rows});
  showPart.value=false;
  ElMessage.success('已应用到草稿');
}
function askAboutPart() {
  showPart.value=false;
  if (maximized.value) leaveMaximizedPreview();
  const part = sceneTarget.value;
  if (part && !prompt.value.trim()) prompt.value = '请修改「' + (part.name || part.label) + '」的部件绑定：';
  nextTick(()=>previewPanel.value?.closest('.studio')?.querySelector('textarea')?.focus());
}
// end
const modelPickerOpen = ref(false), selectedModel = ref('');
function chooseSceneModel(path) {
  if (pending.value || !isModel(path) || !Object.hasOwn(files.value,path)) return;
  selectedModel.value = path;
  modelPickerOpen.value = false;
}
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
async function uploadSceneModel(file) {
  if (!sourceTree.value) throw Error('工程尚未就绪。');
  const [path] = await sourceTree.value.importAssets([file], 'src/assets', true);
  return path;
}
function remapSceneModels(change) {
  const next = change.moved[selectedModel.value] || selectedModel.value;
  selectedModel.value = Object.hasOwn(change.files, next) ? next : '';
}
// end
// end
// end
async function commitVariables(write) {
  if (pending.value) throw Error('工程正在保存，请稍后重试。');
  pending.value = true;
  try {
    const {saved, variables} = await write();
    if (saved.projectId !== projectId || !saved.revision) throw Error('变量保存回执与工程不匹配。');
    sourceTree.value?.acceptSavedVariables(variables);
    bindings.value = {...bindings.value, variables};
    revision.value = saved.revision;
    // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
if (mode.value === 'chat') { needsBuild.value = true; ElMessage.success('已保存到工程草稿'); }
    // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
    else if (sourceNeedsBuild.value) needsBuild.value = true;
    else build();
    // end
// end
  } finally { pending.value = false; }
}
function saveVariables(additions) {
  return commitVariables(async () => {
    const saved = await api('/variables', 'PUT', {revision:revision.value, additions});
    return {saved, variables:saved.variables};
  });
}
function maintainVariable(draft, previous, target) {
  return commitVariables(async () => {
    if (draft.projectId !== projectId || draft.revision !== revision.value) throw Error('草稿已变化，请重新打开并核对。');
    const variables = [...draft.bindings.variables];
    const index = variables.findIndex(p => p.alias === previous.alias && p.ref === previous.ref);
    if (index < 0) throw Error('原变量绑定已变化，请重新核对。');
    if (target) variables[index] = {...target, alias:previous.alias};
    else variables.splice(index, 1);
    const saved = await api('', 'PUT', {revision:draft.revision, bindings:{...draft.bindings, variables}});
    return {saved, variables};
  });
}
// end
// end
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
function applyBindingChoice(next) {
  bindings.value = next; dirty.value = true; showBindings.value = false;
  if (sourceNeedsBuild.value && mode.value === 'code') needsBuild.value = true;
  else build();
}
// end
// end
const staging = ref(null), displayed = ref(null), frames = ref([]), building = ref(false);
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
watch([displayed,dataMode,mode],()=>{forgetPart();sceneEdits.clear();});
// end
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
// Draft saving and preview building have independent baselines.
const sourceNeedsBuild = computed(() => {
  const built = displayed.value?.files;
  if (!built) return !building.value;
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  const paths = Object.keys(files.value).filter(path => !isLoginTarget(path));
  return paths.length !== Object.keys(built).filter(path => !isLoginTarget(path)).length ||
  // end
    paths.some(path => files.value[path] !== built[path]);
  // end
});
const previewOutdated = computed(() => needsBuild.value || sourceNeedsBuild.value);
// A live IDE preview can keep reading the saved version while the editor contains newer code.
const savedLivePreview = ref(null);
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
// A validated edit can replace the mock frame before the user saves.
// Pin the last saved document while that same revision is still being streamed.
watch([keepLivePreview, displayed, dirty, revision], () => {
  if (!keepLivePreview.value || savedLivePreview.value?.revision !== revision.value)
    savedLivePreview.value = null;
  if (keepLivePreview.value && !dirty.value && displayed.value && !previewOutdated.value)
    savedLivePreview.value = {revision:revision.value, document:displayed.value};
});
// end
const retainedLiveDocument = computed(() =>
  blank && dirty.value && savedLivePreview.value?.revision === revision.value
    ? savedLivePreview.value.document : null);
const showBindings = ref(false), showRelease = ref(false), bindingText = ref('');
// end
// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
const release = ref(props.initial.releases?.[0]);
// end
const deployment = ref(props.initial.deployment), runtimeUrl = ref(props.initial.runtimeUrl);
const liveUrl = computed(() => {
  if (!runtimeUrl.value) return '';
  try {
    const url = new URL(runtimeUrl.value, location.origin);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
});
const request = new AbortController();
// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
import {runSteerableRound} from './steerable-round.js';
const activeEdit = ref(null);
const supplementSender = ref(null);
function sendSupplement() {
  try {
    if (supplementSender.value?.(prompt.value)) prompt.value = '';
  } catch (error) { ElMessage.warning(error.message); }
}
// end
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
const canDetach = ref(false);
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
const api = (action, method, data) => aiClientRequest(login.accessToken, aiClientProjectPath(projectId) + action, { method, data, signal: request.signal });
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const pictureInput = ref(null);
const promptComposer = ref();
const starterImageInput = ref();
const projectTools = ref();
const starterText = {
  dashboard: '创建一个数据监控页面，包含实时读数、历史趋势和报警列表。',
  discuss: '先讨论工程方案，暂时不要修改代码。我的需求是',
  style: '请调整选中组件的样式，',
  binding: '请核对并修改选中组件的数据绑定，',
};
function preparePrompt(kind) {
  if (pending.value || pictureBusy.value || !promptComposer.value) return;
  if (kind === 'image') {
    starterImageInput.value?.click();
    return;
  }
  const text = starterText[kind];
  if (!text) return;
  if (!prompt.value.includes(text))
    prompt.value = prompt.value.trim() ? prompt.value + '\n' + text : text;
  nextTick(() => promptComposer.value?.focus());
}
async function addStarterImage(event) {
  if (pending.value || !event.target.files.length) return;
  const before = attachedPicture.value;
  const files = Array.from(event.target.files);
  event.target.value = '';
  await reference.add(files);
  if (!attachedPicture.value || before === attachedPicture.value || pending.value) return;
  if (!prompt.value.trim()) prompt.value = '参考这张图生成可编辑的页面，保留图中的布局和配色。';
  nextTick(() => promptComposer.value?.focus());
}
// end
const reference = useReferencePicture(api);
const {picture:attachedPicture,busy:pictureBusy,viewer:pictureViewer,dragging:draggingPicture} = reference;
// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
const choosingPicturePurpose = ref(false);
watch(attachedPicture, () => { choosingPicturePurpose.value = false; });
function answerPicturePurpose({action,option,note}) {
  if (action === 'stop') { choosingPicturePurpose.value = false; return; }
  const purpose = option?.value || picturePurpose(note);
  if (!purpose) { ElMessage.info('请选择展示原图或参考设计。'); return; }
  choosingPicturePurpose.value = false;
  if (note) prompt.value = [prompt.value.trim(),note].filter(Boolean).join('\n');
  attachedPicture.value.choice = {text:prompt.value.trim(),purpose};
  void send();
}
function choosePicture(event) {
// end
  if (!pending.value) void reference.add(Array.from(event.target.files));
  event.target.value = '';
}
function pictureDrag(event, phase) {
  if (pending.value) { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); return; }
  reference.drag(event, phase);
}
// end
const fileTree = computed(() => {
  const nodes = [];
  for (const path of [...Object.keys(files.value), 'bindings.json']) {
    let children = nodes, key = '';
    for (const part of path.split('/')) {
      key = key ? key + '/' + part : part;
      let node = children.find(item => item.path === key);
      if (!node) { node = { label: part, path: key, children: [] }; children.push(node); }
      children = node.children;
    }
  }
  return nodes;
});
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
function importAssets(batch) {
  const paths = Object.keys(batch);
  files.value = {...files.value,...batch};
  dirty.value = true;
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  if (paths.every(isModel) && (modelPickerOpen.value || inspectorOpen.value || showBindings.value || mode.value === 'chat')) {
// end
    ElMessage.success('模型已加入草稿，可在对话中引用');
    return;
  }
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  if (mode.value === 'code') openFile(paths[0]);
  // end
}
// end
function openFile(path) {
  if (path === 'bindings.json') { openBindings(); return; }
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  if (isLoginTarget(path)) dataMode.value = 'login';
  else if (dataMode.value === 'login' && path.endsWith('.vue')) dataMode.value = 'mock';
  // end
  if (!Object.hasOwn(files.value,path)) return;
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  if (!previewMinimized.value) leaveMaximizedPreview();
  // end
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  if (selectedFile.value !== path) { clearSelection(); selectedFile.value = path; }
  // end
  // end
  activeFile.value = path; mode.value = 'code';
}
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
function openLoginPage() {
  if (pending.value) return;
  if (!Object.hasOwn(files.value, loginPagePath)) {
    try {
      files.value[loginPagePath] = loginPageSource(files.value);
      dirty.value = true;
    } catch (error) { ElMessage.error(error.message); return; }
  }
  openFile(loginPagePath);
}
watch(dataMode, mode => {
  if (mode !== 'login' && isLoginTarget(selectedFile.value)) clearSelection();
});
// end
function edit(value) {
  if (files.value[activeFile.value] === value) return;
  files.value[activeFile.value] = value; dirty.value = true;
}
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
function openBindings() {
  if (blank && mode.value === 'chat') {
    inspectorOpen.value = true;
    return;
  }
  bindingText.value = JSON.stringify(bindings.value, null, 2);
  showBindings.value = true;
}
// end
function confirmBindings() {
  try {
    const parsed = JSON.parse(bindingText.value);
    if (!parsed.pressure?.source || !parsed.pressure?.tag || !parsed.alarm?.tag || !parsed.alarm?.serverId) throw Error('请填写压力源、压力点、报警服务和报警点。');
    bindings.value = parsed; dirty.value = true; showBindings.value = false;
  } catch (error) { message.value = error.message; }
}
let sequence = 0, deadline;
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
let trialPreview;
// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
async function checkedPointBindings(plan,expected) {
  if (!plan?.length) return bindings.value;
  const verified = await verifiedPendingPoints(plan,requests=>
    api('/point-bindings','POST',{revision:expected,requests}));
  const next = mergePointBindings(bindings.value,verified);
  next.variables = next.variables.map(point=>{
    const bound = plan.find(item=>item.ref===point.ref);
    return bound ? {...point,checkOnSave:bound.readHistory ? 'history' : 'realtime'} : point;
  });
  return next;
}

async function verifyCandidate(candidate, signal, checkCurrent, candidateBindings) {
// end
  const {buildPreviewDocument} = await import('./preview-build.js');
  signal.throwIfAborted();
  checkCurrent();
  const id = ++sequence;
  clearTimeout(deadline);
  // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
  const currentBindings = JSON.parse(JSON.stringify(candidateBindings));
  // end
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
  const result = buildPreviewDocument(candidate,id,currentBindings,undefined,true);
// end
  if (result.issues.length) {
    issues.value = result.issues;
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
    throw Object.assign(Error(result.issues.map(diagnosticText).join('\n')), {findings:result.issues});
    // end
  }
  await new Promise((resolve,reject) => {
    const cancel = () => finish(signal.reason || Error('预览已被新的构建替换。'));
    function finish(error) {
      clearTimeout(deadline);
      signal.removeEventListener('abort',cancel);
      trialPreview = undefined;
      building.value = false;
      try {
        signal.throwIfAborted();
        if (error) throw error;
        checkCurrent();
        // Publish the validated code and its actual running preview together.
        // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
        bindings.value = candidateBindings;
        // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
        files.value = candidate;
        dirty.value = true;
        displayed.value = staging.value;
        needsBuild.value = false;
        // end
        // end
        resolve();
      } catch (reason) { reject(reason); }
      staging.value = null;
    }
    trialPreview = {id,finish,cancel};
    signal.addEventListener('abort',cancel,{once:true});
    building.value = true;
    staging.value = {id,html:result.html,bindings:currentBindings,files:candidate};
    deadline = setTimeout(()=>finish(Error('候选页面预览启动超时，原稿已保留。')),12000);
  });
}
// end
async function build() {
  // modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  trialPreview?.cancel();
  // end
  const id = ++sequence;
  clearTimeout(deadline); building.value = true; staging.value = null; message.value = ''; issues.value = [];
  const candidate = { ...files.value };
  const currentBindings = JSON.parse(JSON.stringify(bindings.value));
  try {
    const { buildPreviewDocument } = await import('./preview-build.js');
    if (id !== sequence) return;
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
    const result = buildPreviewDocument(candidate, id, currentBindings);
// end
    issues.value = result.issues;
    if (result.issues.length) {
      building.value = false;
      // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
      message.value = '预览构建失败，请查看代码编辑区的问题。'; failBuild(result.issues[0], id); return;
      // end
    }
    staging.value = { id, html: result.html, bindings: currentBindings, files: candidate };
    deadline = setTimeout(() => {
      if (id === sequence && staging.value) { staging.value = null; building.value = false; message.value = '预览启动超时。'; }
    }, 12000);
  } catch (error) {
    if (id === sequence) { building.value = false; message.value = error.message; }
  }
}
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
const previews = computed(() => [displayed.value, staging.value].filter(Boolean));
// end
function frameEvent(event) {
  const payload = event.data;
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  if (payload?.channel !== 'kf-vue-preview') return;
  if (payload.event === 'escape' && locateOptions.value?.labels?.length && event.source === visibleFrame()?.contentWindow) {
    locateOptions.value = null;
    return;
  }
  // end
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  if (event.source === visibleFrame()?.contentWindow && mode.value === 'chat') {
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    if (payload.event === 'selection-bounds') {
      updateSelectionAnchor(payload.data);
      return;
    }
    // end
    if (payload.event === 'scene-part') {pickScenePart(payload.data);return;}
// end
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
    // modified by jinlong.feng at 2026-12-11 精简工作台页面入口
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
    if (payload.event === 'ready') {
      previewCommand('pick', {enabled: picking.value});
      refreshSelectionFrame();
    }
    // end
    // end
// end
    if (payload.event === 'escape' && inspectorOpen.value) { inspector.value?.close(); return; }
    // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
    if (payload.event === 'change-locations') {
      receiveChangeLocations(payload.data);
      return;
    }
    // end
    if (payload.event === 'locations') {
      const data = payload.data;
      if (!Array.isArray(data?.labels)) return;
      // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
      if (!data.labels.length) {
        showLocateHint('当前页面未显示对应组件，请切到修改的页面再查看。');
      } else {
        locateOptions.value = data;
      }
      // end
      return;
    }
    if (payload.event === 'select') {
      if (!picking.value) return;
      picking.value = false; previewCommand('pick',{enabled:false});
      if (dataMode.value === 'live') {
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        const {file} = payload.data || {};
        // end
        if (Object.hasOwn(files.value,file) && displayed.value?.files[file] === files.value[file]) {
          // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
          selectRenderedElement(payload.data);
          // end
        }
        return;
      }
    }
  }
// end
// modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
  if (payload.event === 'escape' && mode.value === 'code' && !previewMinimized.value && !maximized.value &&
      previewPanel.value?.matches(':popover-open') && event.source === visibleFrame()?.contentWindow) {
    hideIdePreview();
    return;
  }
  if (payload.event === 'escape' && !previewMinimized.value && maximized.value && previewPanel.value?.matches(':popover-open')) {
// end
    const visible = previewPanel.value?.querySelector(dataMode.value === 'mock' ? '.viewport iframe:not(.staged)' : '.live-canvas iframe');
    if (visible?.contentWindow === event.source) togglePreviewSize();
    return;
  }
  // end
  const frame = frames.value.find(el => el?.contentWindow === event.source);
  if (!frame || String(payload.buildId) !== frame.dataset.build) return;
  if (payload.event === 'select' && displayed.value?.id === payload.buildId && Object.hasOwn(files.value,payload.data?.file)) {
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    if (files.value[payload.data.file] !== displayed.value.files[payload.data.file]) { message.value = '源码已有更改，请构建预览后重新点选。'; return; }
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    selectRenderedElement(payload.data); return;
    // end
    // end
  }
  if (staging.value?.id !== payload.buildId) return;
  if (!['error','ready'].includes(payload.event)) return;
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  if (trialPreview?.id === payload.buildId) {
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
    if (payload.event === 'error') {
      const issue = {file:payload.data?.file, line:payload.data?.line, message:String(payload.data?.message || payload.data)};
      trialPreview.finish(Object.assign(Error(diagnosticText(issue)), {findings:[issue]}));
    } else trialPreview.finish();
    // end
    return;
  }
  // end
  clearTimeout(deadline); building.value = false;
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  if (payload.event === 'ready') {
    displayed.value = staging.value;
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
    nextTick(() => {
      previewCommand('pick',{enabled:mode.value==='chat' ? picking.value : null});
      refreshSelectionFrame();
    });
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
needsBuild.value = false;
// end
  } else {
    const detail = payload.data;
    message.value = '预览启动失败。' + String(detail?.message || detail);
    if (detail?.file && Object.hasOwn(files.value,detail.file) && Number.isInteger(detail.line)) {
      issues.value = [{file:detail.file,line:detail.line,message:String(detail.message)}];
      failBuild(issues.value[0],payload.buildId);
    }
  }
  // end
  staging.value = null;
}
// modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
async function perform(work, reportError = error => { message.value = error.message; }) {
  if (pending.value) return;
  pending.value = true; message.value = '';
  try { await work(); } catch (error) {
    if (!request.signal.aborted) reportError(error);
  } finally { pending.value = false; }
}
// end
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// Only the latest applied local edit holds a reversible snapshot. Never write to the server on undo.
const latestEdit = shallowRef(null);
const matchingEdit = computed(() => matchesTurnEdit(latestEdit.value,files.value,bindings.value)
  ? latestEdit.value : null);
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
import StudioChangeComparison from './StudioChangeComparison.vue';
const comparison = shallowRef(null);
function openTurnComparison(turn) {
  const edit = matchingEdit.value;
  if (!edit || (turn?.roundId && edit.roundId !== turn.roundId)) return;
  const review = changeReview.value;
  const file = review?.options[review.index]?.file || edit.target?.file ||
    turn?.changedFiles?.find(path => path.endsWith('.vue'));
  comparison.value = {edit, file, target:review?.options[review.index]?.target || edit.target};
}
watch([matchingEdit,mode], () => {
  if (mode.value !== 'chat' || matchingEdit.value?.roundId !== comparison.value?.edit.roundId) comparison.value = null;
});
// end
const canViewChange = computed(() => {
  if (!matchingEdit.value || building.value) return false;
  if (matchingEdit.value.loginPage) return dataMode.value === 'login';
  if (dataMode.value === 'live' && dirty.value) return false;
  return showsDraft.value && !previewOutdated.value;
});
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
// Never reuse a menu from a previous document, device layout or preview size.
watch([displayed, previewDevice, maximized, revision], () => { locateOptions.value = null; });
function showLocateHint(hint) {
  if (maximized.value) locateOptions.value = {labels: [], hint};
  else ElMessage.info(hint);
}
function chooseLocation(index) {
  const {file, files, locateId} = locateOptions.value;
  locateOptions.value = null;
  previewCommand('locate', {file, files: Array.isArray(files) ? [...files] : undefined, locateId, index});
}
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
import StudioChangeNavigator from './StudioChangeNavigator.vue';
const changeReview = shallowRef(null);
let reviewSequence = 0;
const canEditLocation = computed(() => !pending.value && !pictureBusy.value && !building.value &&
  !openQuestion.value && !choosingPicturePurpose.value && !!promptComposer.value);
function stopChangeReview() {
  const review = changeReview.value;
  if (!review) return;
  changeReview.value = null;
  review.frame.contentWindow?.postMessage({channel:'kf-preview-inspect', action:'locate', endReview:true}, '*');
  refreshSelectionFrame();
}
watch([displayed, previewDevice, maximized, revision, dataMode, mode, matchingEdit, canViewChange, picking], stopChangeReview);
watch(changeReview, (review, _, onCleanup) => {
  if (!review?.waiting) return;
  const timer = setTimeout(() => {
    if (changeReview.value !== review) return;
    stopChangeReview();
    showLocateHint('预览暂未响应，请在画面加载后重试。');
  }, 2500);
  onCleanup(() => clearTimeout(timer));
});
function chooseChangeLocation(index, edit = false) {
  const review = changeReview.value;
  if (!review || review.waiting || !review.options[index] || review.frame !== visibleFrame() ||
      !canViewChange.value || (edit && (!canEditLocation.value || review.index !== index))) return;
  changeReview.value = {...review, waiting:true, edit};
  previewCommand('locate',{reviewId:review.id, locateId:review.locateId, index, edit,
    files:review.files, target:matchingEdit.value.target});
}
async function receiveChangeLocations(data) {
  const review = changeReview.value;
  if (!review?.waiting || data?.reviewId !== review.id || review.frame !== visibleFrame() ||
      !canViewChange.value || !maximized.value || !Array.isArray(data.options)) return;
  const {options, index, locateId} = data;
  if (!options.length || !options.every(option => review.files.includes(option?.file) && typeof option.label === 'string') ||
      !Number.isInteger(index) || index < -1 || index >= options.length) {
    stopChangeReview();
    showLocateHint('当前页面未显示对应组件，请切到修改的页面再查看。');
    return;
  }
  const chosen = data.selection;
  if (review.edit && index === review.index && chosen?.file && options[index]?.file === chosen.file &&
      review.options[index]?.file === chosen.file &&
      Object.hasOwn(files.value,chosen.file) && displayed.value?.files[chosen.file] === files.value[chosen.file] &&
      canEditLocation.value && !resizingPreview) {
    selectRenderedElement(chosen);
    await togglePreviewSize();
    smallPane.value = 'chat';
    await nextTick();
    promptComposer.value?.focus();
    return;
  }
  changeReview.value = {...review, options, index, locateId, waiting:false, edit:false, stale:!!review.locateId && index < 0};
}
// end
async function viewChange(turn) {
  const edit = matchingEdit.value;
  if (!edit || !canViewChange.value || turn.roundId !== edit.roundId || resizingPreview) return;
  const source = dataMode.value;
  smallPane.value = 'preview';
  await nextTick();
  if (mode.value === 'chat' && !maximized.value) await togglePreviewSize();
  if (edit.loginPage) return;
  // Wait for the preview to lay out after the popover changes size.
  await new Promise(resolve => requestAnimationFrame(resolve));
  if (matchingEdit.value !== edit || mode.value !== 'chat' || source !== dataMode.value ||
      !maximized.value || !canViewChange.value) return;
  const frame = visibleFrame();
  if (!frame || frame.inert || !frame.getClientRects().length) {
    showLocateHint('当前预览尚未就绪，请在画面加载后重试。');
    return;
  }
  const components = turn.changedFiles.filter(path => path.endsWith('.vue'));
  if (!components.length) {
    showLocateHint('本轮未直接修改 Vue 组件，请在预览中查看整体效果。');
    return;
  }
  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  if (picking.value) selectTool();
  locateOptions.value = null;
  await nextTick();
  const id = ++reviewSequence;
  changeReview.value = {id,frame,files:components,index:-1,options:[],waiting:true};
  previewCommand('selection-frame');
  await nextTick();
  if (changeReview.value?.id === id) previewCommand('locate', {reviewId:id,files:components,target:edit.target});
  // end
}

async function saveTurnDraft(turn) {
  if (pending.value || building.value || savingRound.value || !dirty.value || !sourceTree.value ||
      turn.roundId !== unsavedEditRound.value || turn.roundId !== matchingEdit.value?.roundId) return;
  savingRound.value = turn.roundId;
  try {
    // Use the same capacity checks, folder handling and revision guard as the toolbar.
    await sourceTree.value.saveDraft(save);
  } finally {
    savingRound.value = null;
  }
}
// end
async function undoChange(turn) {
  const edit = matchingEdit.value;
  if (!edit || !dirty.value || edit.roundId !== unsavedEditRound.value || edit.roundId !== turn.roundId || pending.value || building.value) return;
  const version = revision.value;
  await perform(async () => {
    try {
      await ElMessageBox.confirm(
        '将本轮修改的 ' + turn.changedFiles.length + ' 个文件恢复到改稿前，移除本轮新建的文件。仅更改本地草稿，不会改动已保存或已发布的版本。',
        '撤销本轮修改？', {confirmButtonText:'撤销本轮', cancelButtonText:'取消', type:'warning'},
      );
    } catch { return; }
    const head = await api('?view=source','GET');
    request.signal.throwIfAborted();
    if (head.projectId !== projectId || head.revision !== version || revision.value !== version ||
        matchingEdit.value !== edit || !dirty.value || unsavedEditRound.value !== edit.roundId || building.value || mode.value !== 'chat')
      throw Error('工程或预览已变化，已取消撤销，当前草稿已保留。');
    files.value = {...edit.before};
    // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
    if (edit.beforeBindings) bindings.value = JSON.parse(edit.beforeBindings);
    // end
    dirty.value = true;
    unsavedEditRound.value = null;
    latestEdit.value = null;
    turn[turnChanges].reverted = true;
    if (activeFile.value && !Object.hasOwn(files.value,activeFile.value)) activeFile.value = pageLayout.value.home;
    if (!Object.hasOwn(files.value,selectedFile.value) || turn.changedFiles.includes(selectedFile.value)) clearSelection();
    if (!edit.loginPage) await build();
    ElMessage.success('已撤销本轮修改。');
  }, error => ElMessage.error(error.message));
}
// end
// modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
function acceptDraftSave(version, confirmed) {
  const edit = matchingEdit.value;
  if (confirmed && bindings.value.variables?.some(point => point.checkOnSave) &&
      sourceTree.value?.acceptSubmittedBindings(confirmed)) {
    bindings.value = confirmed;
    if (edit) latestEdit.value = {...edit, bindings: JSON.stringify(confirmed)};
  }
  if (edit && edit.roundId === unsavedEditRound.value) savedRound.value = edit.roundId;
  revision.value = version;
  dirty.value = false;
}
// end
async function save() {
// end
  await perform(async () => {
    const data = { revision: revision.value, files: { ...files.value } };
    // modified by jinlong.feng at 2026-12-02 移除供水站示例入口
    if (props.initial.capabilities?.editBindings) data.bindings = bindings.value;
    const saved = await api('', 'PUT', data);
    if (saved.projectId !== projectId || !saved.revision) throw Error('保存回执与当前工程不匹配。');
    // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
    acceptDraftSave(saved.revision,saved.bindings);
    // end
    // end
    dirty.value = false;
  });
}
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口
// end
// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
const publishThroughGateway = () => publishClientProject(login.accessToken, projectId, revision.value, request.signal);
// end
// end
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
const confirmProjectUpdate = useClientProjectConfirmation('smart');
async function updateNodes(expectedReleaseId) {
  await perform(async () => {
    if (dirty.value || !expectedReleaseId || !await confirmProjectUpdate('update', [draft])) return;
    const savedRevision = revision.value;
    const result = await api('/update', 'POST', {revision:savedRevision, expectedReleaseId, redeploy:true});
    if (result.projectId !== projectId || result.revision !== savedRevision || !result.releaseId || !Array.isArray(result.deployments))
      throw Error('未收到完整的节点更新回执，请刷新状态。');
    release.value = result;
    const failures = result.deployments.filter(item => item.error);
    const updated = result.deployments.length - failures.length;
    if (failures.length) throw Error('已更新 ' + updated + ' 个实例。' + failures.map(item => item.error).join('；'));
    ElMessage.success(updated ? '已更新 ' + updated + ' 个节点实例' : '已部署的实例均为最新版本');
  }, error => { message.value = error.message; ElMessage.error(error.message); });
}

// end
async function deliver(action) {
  await perform(async () => {
    if (action === 'publish') {
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      release.value = publishesToCenter ? await publishThroughGateway() : await api('/publish','POST',{ revision:revision.value });
// modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口
// end
      // end
      // end
      // modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
      message.value = '发布成功';
      ElMessage.success(message.value);
      // end
    // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
    } else if (action === 'deploy') {
      const result = await api('/deploy','POST',{ expected:deployment.value?.releaseId ?? null });
      deployment.value = result; runtimeUrl.value = result.url; message.value = '工程已部署。';
    }
    // end
  });
}
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
import StudioQuestionPanel from './StudioQuestionPanel.vue';
const submittingQuestion = ref(false);
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
// The backend has already suspended the task. Close its action in history without submitting a model request.
async function stopPausedTask(turn) {
  if (pending.value || !turn?.usage?.pause || !canResumeTurn(turn,turns.value)) return;
  const text = '停止本次任务';
  const record = conversation.begin(text);
  await perform(()=>runStudioReply(turns.value,text,async answer=>{
    answer.stoppedMeter = turn.usage.id;
    if (turn.taskId) answer.taskId = turn.taskId;
    answer.text = '已停止任务，未继续调用模型。已记录的用量保留在上方。';
  },record));
}
// end
const openQuestion = computed(() => {
// end
  const turn=turns.value.at(-1);
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  return turn?.role==='assistant' && turn.status !== 'active' && Array.isArray(turn.clarification?.options) ? turn.clarification : undefined;
  // end
});

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
// modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
async function respondToQuestion(response) {
  if (pending.value || submittingQuestion.value || !openQuestion.value) return;
  submittingQuestion.value = true;
  try {
    await send(response.option,undefined,response);
  } finally {
    submittingQuestion.value = false;
  }
}
// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
async function send(option, resume, response) {
// end
// end
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  const resumeTurn = resume && turns.value.findLast(turn=>turn.resume===resume);
  if (resume && (pending.value || !canResumeTurn(resumeTurn,turns.value))) return;
  if (resumeTurn?.usage?.retryAt>Date.now()) return;
  // end
  // end
  if (resume && resume.revision !== revision.value) { ElMessage.warning('草稿已变化，请重新核对修改范围。'); return; }
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  const pendingQuestion = openQuestion.value;
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  if (response?.action !== 'stop' && (option || response) && pendingQuestion && pendingQuestion.revision !== revision.value) {
  // end
    ElMessage.warning('工程草稿已变化，请按当前页面重新描述需求。');
    return;
  }
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  const question = !resume && (pendingQuestion?.revision === revision.value || response?.action === 'stop') ? pendingQuestion : undefined;
  // end
  // end
// end
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  const picked=question?.options.find(item=>item.value===option?.value);
  // end
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  const withPicture = !resume && !question && !!attachedPicture.value;
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  const responseText = response?.action === 'stop' ? '停止本次任务' : response?.action === 'deny' ? '拒绝本次操作' :
    response?.action === 'allow' ? '允许本次操作' : response?.action === 'start' ? '开始实施' :
  // end
    [picked && [picked.label,picked.detail].filter(Boolean).join(' · '),response?.note].filter(Boolean).join('\n');
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  const choice = attachedPicture.value?.choice;
  const purpose = withPicture && (choice?.text === prompt.value.trim() ? choice.purpose : picturePurpose(prompt.value));
  if (withPicture && !purpose) { choosingPicturePurpose.value = true; return; }
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  const outgoing = !resume && !question && !response && !option ? messageRevision.submission() : null;
  const text = resume ? taskResumeLabel(resumeTurn?.usage?.pause) || repairResumeLabel(resume) : responseText || outgoing?.text || prompt.value.trim() ||
  // end
  // end
    (purpose === 'asset' ? '在当前页面显示这张原图。' : purpose === 'reference' ? '参照这张图修改当前页面或选区。' : '');
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  if (question?.taskResume && response) {
    const saved = question.taskResume;
    const supplements = [...(saved.supplements || [])];
    if (response.action !== 'stop')
      supplements.push('助手询问：' + question.key + '\n客户答复：' + text);
    resume = {...saved,supplements,stopAmendment:response.action === 'stop'};
  }
  // end
  // end
  // end
// end
  // end
  if (pictureBusy.value) return;
// end
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  if (!text || pending.value) return;
  if (!modelChoice.ready.value) { ElMessage.info('正在读取对话模型，请稍后发送。');return; }
  if (modelChoice.unavailable.value) { ElMessage.warning(modelChoice.error.value);return; }
  // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
  const chosen = resume?.modelSelection || question?.modelSelection || modelChoice.selection.value;
  // end
  if (modelChoice.managed.value && !chosen) { ElMessage.warning('请选择可用的模型。');return; }
  const chosenRow = modelChoice.models.value.find(row=>row.id===chosen?.id);
  if (chosen && (!chosenRow || chosenRow.version!==chosen.version)) {
    ElMessage.warning('本轮模型已停用或配置已更新，请重新选择后发起新一轮。');return;
  }
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  if (chosenRow && !chosenRow.image && (purpose === 'reference' || question?.referenceId || resume?.referenceId)) {
  // end
    ElMessage.warning('所选模型不支持图片，请更换模型或移除参考图。');return;
  }
  // end
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  let goal=resume?.goal || question?.goal || text;
  // end
// end
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  const loginEdit = blank && (resume || question ? isLoginTarget((resume || question).file) :
    dataMode.value === 'login' || mentionsRuntimeLoginPage(goal));
  // end
  if (loginEdit) dataMode.value = 'login';
  const modelPath = loginEdit ? undefined : resume ? resume.conversation?.modelPath : selectedModel.value || question?.modelPath;
  const editSelection=loginEdit ? undefined : resume ? resume.selection : question ? question.selection : selectionId.value || selection.value;
  // end
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  const editInstance = loginEdit ? undefined : resume ? resume.selectedInstance : question ? question.selectedInstance : selectedInstance.value;
  // end
  // end
  let decisions=resume?.decisions || [];
  // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  if (question && !question.taskResume && question.revision===revision.value) {
  // end
    decisions=question.decisions.filter(d=>d.kind!==question.kind || d.key!==question.key);
    // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
    decisions.push({kind:question.kind,key:question.key,answer:picked ? picked.value : text,picked:!!picked});
    if (picked && response?.note) decisions.push({kind:'choice',key:'对本次选择的补充',answer:response.note,picked:false});
    // end
  }
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  const selectedPart = !loginEdit && sceneTarget.value && {...sceneTarget.value,fields:sceneConfig.value.row?.fields || []};
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  let file = loginEdit ? (resume?.file || question?.file || loginPagePath) : resume?.file || question?.file || selectedPart?.file || (assetType(selectedFile.value || '') ? pageLayout.value.home : selectedFile.value || activeFile.value);
  // end
  // end
// end
// end
// end
  // end
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  if (!historyReady.value) return;
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  const originalPicture = withPicture ? attachedPicture.value : null;
  // end
  let attachment;
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  let imagePath;
  if (withPicture) {
    try {
      if (purpose === 'asset') {
        if (!blank || !props.initial.capabilities?.assets) throw Error('当前工程模板不支持添加图片资源。');
        pictureBusy.value = true;
        if (originalPicture.assetPath && Object.hasOwn(files.value,originalPicture.assetPath)) imagePath = originalPicture.assetPath;
        else {
          [imagePath] = await sourceTree.value.importAssets([originalPicture.original],'src/assets',false,true);
          originalPicture.assetPath = imagePath;
        }
        // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
        goal += loginEdit ? '\n使用已导入的登录页图片 '+imagePath+'。' :
          '\n使用已导入的工程原图 ' + imagePath + '，在目标 Vue 页面的 img src 或 CSS url 中使用相对资源路径。';
        // end
      } else attachment = await reference.upload();
    } catch (error) { ElMessage.error(error.message || '添加图片失败，请重试。'); return; }
    finally { pictureBusy.value = false; }
    attachedPicture.value = null;
  }
  // end
  const referenceId = resume?.referenceId || attachment?.id || question?.referenceId;
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  const userText = [text, imagePath && '工程原图：' + imagePath, modelPath && !resume && '已选三维模型：' + modelPath].filter(Boolean).join('\n');
  // end
  const round = conversation.begin(userText, attachment);
  // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
  const meter = taskMeterFor(round.meta.roundId,resume,question,resumeTurn?.usage);
  // end
  // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
  const decision = confirmedDecision(question,response,text);
  // end
// end
  if (!resume) selectedModel.value = '';
// end
// end
  const history = resume?.history || round.history;
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  const controller = new AbortController();
  activeEdit.value = controller;
  // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
  outgoing?.accept();
  // end
  // end
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  await perform(() => runStudioReply(turns.value, userText, async (answer, step) => {
// end
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
    // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
    const initialResume = resume;
    // modified by jinlong.feng at 2026-12-11 改稿同步最新草稿
    const readHead = signal => aiClientRequest(login.accessToken,aiClientProjectPath(projectId)+'?view=source',{signal});
    const signal = controller.signal;
    step('核对工程草稿',file);
    // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
    let [firstRead,loadedMemory] = await Promise.all([
      readHead(signal), memory.enabled && memory.refresh(),
    ]);
    if (memory.enabled && !loadedMemory && !initialResume && response?.action!=='stop')
      throw Error(memory.error.value || '工程记忆未能读取，请稍后重试。');
    if (loadedMemory) round.applyCutoff(memory.cutoff.value);
    // end
    let synchronized = false;
    signal.throwIfAborted();
    if (firstRead.projectId !== projectId || !firstRead.revision) throw Error('工程回执与当前工程不匹配。');
    if (firstRead.revision !== revision.value) {
      // Source-only responses omit GLB bytes. Only load the full draft when the revision changes.
      const latest = await aiClientRequest(login.accessToken,aiClientProjectPath(projectId),{signal});
      signal.throwIfAborted();
      if (latest.projectId !== projectId || !latest.files || !latest.revision || !latest.bindings)
        throw Error('未取得完整的最新草稿，请重新发送。');
      const merged = sourceTree.value.synchronizeDraft(latest);
      files.value = merged.files;
      bindings.value = merged.bindings;
      revision.value = latest.revision;
// modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口
// end
      release.value = latest.releases?.[0];
      if (!Object.hasOwn(merged.files,activeFile.value)) activeFile.value = pageLayout.value.home;
      if (!Object.hasOwn(merged.files,selectedFile.value)) clearSelection();
      firstRead = latest;
      synchronized = true;
      step('已同步最新草稿',latest.revision.slice(0,8));
      await build();
      signal.throwIfAborted();
      // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
      if (response?.action !== 'stop' && (resume || question || editSelection || selectedPart || (!loginEdit && !Object.hasOwn(merged.files,file))))
        throw Error('已同步最新草稿。请按当前页面重新选择目标或发起新请求。');
      // end
    }
    // end
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    if (initialResume?.draftCode) {
      const restored = restoreDraftCode(firstRead.files,files.value,initialResume.draftCode);
      if (Object.keys(draftCodeChanges(files.value,restored)).length) {
        files.value = restored;
        dirty.value = true;
      }
    }
    const originalFiles = {...files.value};
    const draftCode = draftCodeChanges(firstRead.files,originalFiles);
    // end
    const originalBindings = JSON.stringify(bindings.value);
    const expected = revision.value;
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    const planWorkspace = blank && !loginEdit && (file?.endsWith('.vue') || applicationModule(file)) && file !== 'src/KfLocalForm.vue' &&
    // end
      (modelChoice.managed.value || props.initial.capabilities?.workspaceEdit || import.meta.env.VITE_KF_AI_CLIENT_MODEL_SOURCE === 'assistant');
    const durable = planWorkspace && !editSelection;
    const taskId = initialResume?.taskId || round.meta.roundId.split('-')[1];
    const originalGoal = goal;
    const baseConversation = initialResume ? initialResume.conversation : {
      ...(synchronized && building.value ? {preview:'已同步最新工程，预览正在重新构建。'} : await conversationPreview()),
      topic:round.meta.topicId, questionPanel:true, text:imagePath ? originalGoal : text,
      ...(modelPath && {modelPath}), ...(selectedPart && {sceneSelection:selectedPart}),
      ...(question?.id && response && {response:{id:question.id,action:response.action,selectionOnly:!!picked && !response.note}})
    };
    const baseResume = {taskId,goal:originalGoal,file,revision:expected,selection:editSelection,history,decisions,referenceId,
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      meterId:meter.id,
      // end
      ...(chosen && {modelSelection:chosen}), ...(baseConversation && {conversation:baseConversation}),
      ...(Object.keys(draftCode).length > 0 && {draftCode}),
      ...(initialResume?.stopAmendment && {stopAmendment:true}),
      ...(initialResume?.checkpoint && {checkpoint:initialResume.checkpoint})};
    let reviewedFiles = {...initialResume?.reviewedFiles};
    if (initialResume?.fileProgress) answer.fileProgress = {...initialResume.fileProgress};
    function taskResume(supplements) {
      return {...baseResume,supplements,...(answer.fileProgress && {fileProgress:answer.fileProgress}),
        ...(Object.keys(reviewedFiles).length > 0 && {reviewedFiles})};
    }
    await runSteerableRound({
      goal:originalGoal, supplements:initialResume?.supplements, signal:controller.signal,
    // end
      setSender(sender) { supplementSender.value = sender; },
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      onReceipt(text, supplements) {
        (answer.supplements ||= []).push({text, receivedAt:Date.now()});
        if (durable) {
          answer.taskId = taskId;
          answer.resume = taskResume(supplements);
        }
      // end
        void round.snapshot({...answer, preview:undefined, planDraft:undefined});
      },
      onRestart() {
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        for (const field of ['preview','editAnnouncement','editPlan','planDraft','failedAttempts','clarification'])
        // end
          delete answer[field];
        answer.text = '';
        // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
        const last = answer.steps.at(-1);
        if (last?.state === 'running') last.state = 'paused';
        // end
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        step(answer.fileProgress?.count ? '保留已生成文件，核对补充要求' : '核对补充要求');
        // end
      },
      execute:runAttempt
    });
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    async function runAttempt({signal, goal, supplements, generation}) {
    const resume = generation ? undefined : initialResume;
    // end
    function acknowledge(message, kind) {
      if (!generation || signal.aborted) return;
      const now = Date.now();
      let changed = false;
      for (const item of answer.supplements.slice(0,generation)) {
        if (!item.deliveredAt) { item.deliveredAt = now; changed = true; }
        if (message && !item.respondedAt) {
          item.respondedAt = now;
          item.responseKind = kind;
          changed = true;
        }
      }
      if (changed) {
        if (message) answer.supplements[generation-1].reply = message;
        void round.snapshot({...answer, preview:undefined, planDraft:undefined});
      }
    }
// end
    // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    if (question && !question.taskResume) answer.clarification=question;
    // end
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    if (response?.action === 'stop' && !question?.id && !initialResume?.stopAmendment) {
    // end
      delete answer.clarification;
      answer.text = '已停止本次任务。';
      return;
    }
    // end
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    step('准备工程上下文', file);
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
    // modified by jinlong.feng at 2026-12-03 智能客户端多页工程
    // end
    // end
    // end
    // end

    // end

  // end
    // modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    const nativeChat = modelChoice.managed.value ? !!chosen : props.initial.capabilities?.chat;
    // end
    const sharedChat = import.meta.env.VITE_KF_AI_CLIENT_MODEL_SOURCE === 'assistant';
    if (!nativeChat && !sharedChat) {
      // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
      // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
      throw Error('此工程服务尚未提供 AI 改稿接口。');
      // end
      // end
    }
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    // modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    const original = file === loginPagePath ? loginPageSource(originalFiles) :
      originalFiles[file] ?? (file === loginAppearancePath ? '{}' : undefined);
    // end
    // end
    // end
    if (typeof original !== 'string') throw Error('原问题指向的文件已变更，请重新打开目标文件。');
    if (editSelection && displayed.value?.files[file] !== original) throw Error('源码已变化，请重新构建并点选元素。');
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    const turnContext = durable || !supplements.length || !baseConversation
      ? baseConversation : {...baseConversation,text:goal,response:undefined};
    const requestGoal = durable ? originalGoal : goal;
    signal.throwIfAborted();
    // end
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    const payload = {revision:expected,message:requestGoal,file,selection:loginEdit ? '' : editSelection,source:original,history,
    // end
    // end
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      ...(chosen && {modelSelection:chosen}),
      ...(turnContext && {conversation:turnContext}),
      // end
    // end
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      ...(!planWorkspace && decisions.length && {decisions}),
      // end
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
      ...(referenceId && {referenceId}), ...(blank && {paths:Object.keys(files.value)})};
// end
// end
    // end
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    let savedBase;
// end
    async function checkProject() {
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      // modified by jinlong.feng at 2026-12-11 改稿同步最新草稿
      const current = firstRead || await readHead(signal);
      firstRead = undefined;
      signal.throwIfAborted();
      // end
// end
      // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
      // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
      // modified by jinlong.feng at 2026-12-11 改稿同步最新草稿
      if (current.projectId !== projectId || current.revision !== expected) throw Error('改稿期间工程版本发生变化。请重新发送，工作台会先同步最新草稿。');
      // end
      // end
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
      savedBase = current.files;
// end
      return current;
// end
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
    // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
    let attempt = 0;
    // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
    async function requestEdit(editPayload, workingFiles = originalFiles) {
      try { return await requestCandidate(editPayload,workingFiles); }
      catch (error) {
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        if (signal.aborted) throw error;
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        if (error.attempts?.length) answer.failedAttempts = error.attempts;
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        recordTaskUsage(answer,meter.id,error.usage);
        if (error.taskPause) {
          recordTaskUsage(answer,meter.id,{...(answer.usage || {missing:1}),id:meter.id,pause:error.taskPause});
          if (!answer.resume) {
            if (durable) {
              answer.taskId = taskId;
              answer.resume = taskResume(supplements);
            } else {
              const {taskId:unused,...saved} = baseResume;
              answer.resume = {...saved,supplements,selectedInstance:editInstance};
            }
          }
          answer.resume.meterId = meter.id;
          // Durable tasks already track the latest checkpoint under their original workspace task ID.
          if (!durable && error.checkpoint) answer.resume.checkpoint = error.checkpoint;
          delete answer.clarification;
          throw error;
        }
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
        if (answer.resume?.candidateReview || (answer.resume?.review && editPayload.repairFile)) {
// end
          answer.text = error.message;
          throw error;
        }
        // end
        if (error.name === 'RepairExhausted' || error.checkpoint) {
        // end
          // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
          const diagnostic = {role:'assistant',text:'上次修正未应用。'+error.message+' 请根据失败原因继续完成原需求。'};
          // end
          // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
          // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
          answer.resume = durable && answer.taskId ? taskResume(supplements) : {goal,file,revision:expected,selection:editSelection,selectedInstance:editInstance,
          // end
            ...(editPayload.conversation && {conversation:editPayload.conversation}),
// end
            ...(chosen && {modelSelection:chosen}),
          // end
            // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
            decisions,referenceId,history:error.checkpoint ? editPayload.history : [...history.slice(-5),diagnostic],
            ...(error.checkpoint && {checkpoint:error.checkpoint})};
            // end
          delete answer.clarification;
          answer.text = error.message;
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        } else {
          if (resume?.checkpoint && !editPayload.repairFile) answer.resume = resume;
          answer.text = '';
        }
        // end
        throw error;
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
      } finally {
        delete answer.planDraft;
      }
      // end
    }
// end
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
    async function requestCandidate(editPayload, workingFiles) {
      if (attempt || editPayload.repairFile) {
        editPayload = {...editPayload};
        delete editPayload.conversation;
      }
    // end
    // end
      // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
      // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
      let streamFile = editPayload.file;
      let phase;
      let phaseFile;
      // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
      let correctingPlan = false;
      // end
      // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
      let previousBlocks = answer.preview?.blocks || [];
      if (answer.preview) answer.preview = {...answer.preview, currentFile:streamFile};
      // end
      let receivedContent = false;
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
      function showPhase(label, target, category) {
// end
        if (phase === label && phaseFile === target) return;
        phase = label;
        phaseFile = target;
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
        step(label, target, 'running', category);
// end
      }
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      function persistProgress() {
        if (answer.resume?.taskId) void round.snapshot({...answer,preview:undefined,planDraft:undefined});
      }
      // end
      function onDelta(preview) {
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        if (preview.activity==='task-usage') {
          if (signal.aborted) return;
          recordTaskUsage(answer,meter.id,preview.usage);
          void round.snapshot({...answer,preview:undefined,planDraft:undefined});
          return;
        }
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
        if (signal.aborted) return;
        // modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
        if (preview.activity === 'thinking' || (preview.activity === 'processing' && ['read','preview'].includes(preview.operation)))
          acknowledge();
        // end
        if (preview.activity === 'thinking') {
          answer[liveStudioPhase] = '模型正在思考';
          return;
        }
        if (preview.activity !== 'task-link') delete answer[liveStudioPhase];
        // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// end
        if (preview.activity === 'task-link') {
          canDetach.value = preview.supported;
          if (!preview.supported) {
            delete answer.resume;
            delete answer.taskId;
            void round.snapshot(answer);
          }
          return;
        }
        if (preview.activity === 'files-completed') {
          answer.fileProgress = {count:preview.count,total:preview.total};
          // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
          if (answer.resume?.taskId) answer.resume.fileProgress = answer.fileProgress;
          // end
          persistProgress();
          return;
        }
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
        if (preview.activity === 'edit-announcement' || preview.activity === 'plan') acknowledge(preview.message,'plan');
        if (preview.activity === 'edit-announcement') {
// end
          if (!answer.editAnnouncement) {
            answer.editAnnouncement = preview.message;
            void round.snapshot({...answer,preview:undefined,planDraft:undefined});
          }
          return;
        }
        if (preview.activity === 'plan-preview') {
          if (!answer.editAnnouncement) answer.planDraft = preview.message;
        // end
          return;
        }
        // end
        if (preview.activity === 'plan') {
          // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
          // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
          if (!answer.editAnnouncement && !answer.editPlan) { answer.editPlan = preview.message; persistProgress(); }
          // end
          // end
          return;
        }
        // end
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
        if (preview.activity === 'validate') {
          const subject = {brief:'需求说明',plan:'修改计划',answer:'答复'}[preview.operation] || '文件草稿';
          showPhase('校验' + subject, preview.file);
          persistProgress();
          return;
        }
// end
// end
        if (preview.activity === 'repair') {
          // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
          delete answer.planDraft;
          if (answer.preview) answer.preview = {...answer.preview, message:''};
          phase = undefined;
          // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
          // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
          correctingPlan = preview.previous?.stage === 'plan';
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
// modified by jinlong.feng at 2026-12-07 智能客户端沿用候选稿修正
          const subject = correctingPlan ? '修改计划' : '改稿';
          step(subject + '第 ' + (preview.attempt - 1) + ' 版校验未通过，修正第 ' + preview.attempt + ' 版',
            [preview.previous?.file,preview.reason,attemptEvidence(preview.previous)].filter(Boolean).join(' · '), 'failed');
// end
          persistProgress();
// end
          // end
          // end
          // end
          return;
        }
        // modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
        if (preview.file && !preview.activity) {
        // end
// end
          streamFile = preview.file;
          receivedContent = false;
          // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
          previousBlocks = answer.preview?.blocks || [];
          answer.preview = {...answer.preview, currentFile:streamFile, blocks:previousBlocks};
          // end
          // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
          const page = pageLayout.value.pages?.find(item => item.file === streamFile);
          const target = page ? '「'+page.title+'」' : editSelection ? '所选区域'
            : streamFile === pageLayout.value.home ? '当前页面' : streamFile.split('/').at(-1);
          const action = preview.operation === 'create' ? '创建' : '修改';
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
          showPhase(preview.operation ? preview.progress || action + target : '等待模型回复', streamFile, preview.operation ? 'write' : undefined);
// end
          // end
          return;
        }
        if (preview.activity === 'processing') {
          // modified by jinlong.feng at 2026-12-04 智能客户端规划校验自修正
          if (correctingPlan && preview.operation === 'plan') return;
          // end
          const planLabel = referenceId ? '识别参考图并规划改稿' : '规划修改范围';
          // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
          const dialoguePhase = {dialogue:'理解当前消息',read:'读取工程源码',preview:'查看当前运行预览'}[preview.operation];
// modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤
          if (preview.operation === 'read' && preview.readKind) {
            const readLabel = {directory:'查看工程目录',source:'读取源码',cached:'复用已读源码',search:'检索源码'};
            step(readLabel[preview.readKind], preview.file || '', 'done', 'read');
            persistProgress();
            return;
          }
          if (dialoguePhase) { showPhase(dialoguePhase, undefined, preview.operation === 'read' ? 'read' : undefined); return; }
// end
          const operation = {plan:planLabel, answer:'组织答复', create:'编写新文件', patch:'修改文件'}[preview.operation];
          // end
          // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
          if (!receivedContent && !answer.editPlan) showPhase(operation || (referenceId && firstAttempt ? planLabel : '模型处理'), streamFile);
          // end
          return;
        }
        const code = preview.blocks?.findLast(block => block.code);
        if (!code && !preview.message) return;
        receivedContent = true;
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
        if (!answer.editPlan) showPhase(code ? '收到代码片段，等待校验' : '接收模型回复', code?.file || streamFile);
        // end
        // modified by jinlong.feng at 2026-12-03 智能客户端多文件代码跟随
        // A stage can revisit a file during repair. Keep its earlier preview until its replacement arrives.
        const updatedFiles = new Set(preview.blocks.map(block => block.file));
        const retainedBlocks = previousBlocks.filter(block => !updatedFiles.has(block.file));
        answer.preview = {...preview, currentFile:code?.file || streamFile, blocks:[...retainedBlocks, ...preview.blocks]};
        // end
      }
      // end
      // end
      const viaAssistant = !nativeChat || (blank && sharedChat);
      // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
      // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
      // Both entry points use the same saved baseline for overrides, repairs and task recovery.
      {
      // end
      // end
        // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
        // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
        step(editPayload.conversation ? '读取当前工程' : '核对工程草稿');
        // end
        // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
        // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
        const saved = await checkProject();
        if (editPayload.conversation) {
          const readOverrides = Object.fromEntries(Object.entries(workingFiles).filter(([path,source]) =>
            path !== editPayload.file && /\.(vue|js|css)$/i.test(path) && source !== saved.files[path]));
          if (Object.keys(readOverrides).length) editPayload = {...editPayload,readOverrides};
        }
        // end
        if (planWorkspace) {
          const {workspaceOutline} = await import('./variable-usage.js');
          // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
          // modified by jinlong.feng at 2026-12-04 智能客户端默认 macOS 页面风格
          const styleFiles = editPayload.selection ? [] : [editPayload.file,pageLayout.value.home];
          // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
          const outline = workspaceOutline(workingFiles,styleFiles).filter(item => item.file !== loginPagePath);
          // end
          // end
          const overrides = Object.fromEntries(outline.filter(item=>item.file!==editPayload.file && workingFiles[item.file]!==saved.files[item.file])
            .map(item=>[item.file,workingFiles[item.file]]));
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
          const {elementRange} = await import('./element-locations.js');
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
          if (typeof workingFiles['src/main.js']==='string' && workingFiles['src/main.js']!==saved.files['src/main.js']) {
            overrides['src/main.js'] = workingFiles['src/main.js'];
          }
          // end
          // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
          // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
          editPayload = {...editPayload,workspace:{
            outline,overrides,...(decisions.length && !editPayload.repairFile ? {decisions} : {}),
            ...(editPayload.repairFile && {repairFile:editPayload.repairFile}),
          }};
          // end
          // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
          const pendingPoints = (bindings.value.variables || []).filter(point=>point.checkOnSave).map(
            ({ref,alias,sourceId,tag,type,unit,checkOnSave})=>({ref,alias,sourceId,tag,type,unit,readHistory:checkOnSave==='history'}));
          if (editPayload.repairFile && reply?.bindingPlan) pendingPoints.push(...reply.bindingPlan);
          if (pendingPoints.length) editPayload.workspace.pendingPoints = [...new Map(pendingPoints.map(row=>[row.ref,row])).values()];
          // end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
          const paths = Object.keys(workingFiles).filter(isModel);
          if (modelPath && paths.includes(modelPath)) {
            paths.splice(paths.indexOf(modelPath),1);
            paths.unshift(modelPath);
          }
          const models = paths.map(path => modelSummary(path,workingFiles[path]));
// end
          if (models.length) editPayload.workspace.sceneModels = models;
          if (editPayload.readOverrides) {
// end
            for (const path of Object.keys(overrides)) delete editPayload.readOverrides[path];
          }
          // end
          // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
          if (!editPayload.repairFile && !editSelection) {
            editPayload.workspace.retainCompleted = true;
            // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
            if (baseResume.checkpoint && !attempt) editPayload.workspace.checkpoint = baseResume.checkpoint.id;
            // end
            // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
            if (!attempt) {
              // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
              editPayload.workspace.taskId = taskId;
              if (supplements.length) editPayload.workspace.supplements = supplements;
              if (initialResume?.stopAmendment) editPayload.workspace.stopAmendment = true;
              if (supplements.length && Object.keys(reviewedFiles).length) editPayload.workspace.reviewedFiles = reviewedFiles;
              answer.taskId = taskId;
              answer.resume = taskResume(supplements);
              // end
              await round.snapshot(answer);
              signal.throwIfAborted();
            }
            // end
          }
          // end
          // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
          if (editInstance && editSelection && editInstance.file === editPayload.file && editInstance.elementId === editSelection) {
            editPayload.workspace.selectedInstance = {...editInstance,
              regionRange:elementRange(editPayload.file,editPayload.source,editInstance.regionElementId)};
          }
          // end
// end
// end
          // end
// end
        }
        // end
      }
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
      // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
      const firstAttempt = ++attempt === 1;
      // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
      showPhase(firstAttempt ? '等待模型回复' : '等待模型修正文件', editPayload.file);
      // end
      // end
// end
      // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
      const edit = await requestWorkbenchEdit({
        ...editPayload, viaAssistant, token:login.accessToken, projectId, signal, onDelta,
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        taskMeter:meter.next(),
        // end
        // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
        ...(loadedMemory && {projectMemory:memory.context(workingFiles)}),
        // end
      });
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      recordTaskUsage(answer,meter.id,edit.usage);
      if (edit.file || !edit.dialogueReply) step('复核工程草稿');
      // end
      await checkProject();
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
      if (edit.file || !edit.dialogueReply) step('检查改稿回包');
      // end
      return edit;
    }
    // end
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
    // modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    const {newFormIssue} = await import('./generated-form-check.js');
    // end
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
    let reply;
    if (resume?.candidateReview) {
      answer.resume = {...resume};
      if (resume.taskId) answer.taskId = resume.taskId;
      step('恢复候选稿，复查剩余问题', resume.candidateReview.findings.map(diagnosticText).join('；'));
      await checkProject();
      reply = restoreCandidate(resume.candidateReview, originalFiles, savedBase, originalBindings);
      attempt++; // The next request repairs a retained candidate.
    } else {
      reply = await requestEdit(payload, originalFiles);
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      signal.throwIfAborted();
      if (reply.file) {
        reviewedFiles = {};
        if (answer.resume) delete answer.resume.reviewedFiles;
      }
      // end
    }
// end
    // end
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
    signal.throwIfAborted();
    acknowledge(reply.editAnnouncement || reply.message,reply.editAnnouncement ? 'plan' : 'reply');
    if (chosen) answer.modelSelection = reply.modelSelection || chosen;
// end
    // end
    if (!answer.editAnnouncement && reply.editAnnouncement) answer.editAnnouncement = reply.editAnnouncement;
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    signal.throwIfAborted();
    // end
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    if (reply.workspaceResult && (!planWorkspace || (editSelection && reply.file !== file))) throw Error('回执不属于本轮改稿范围。');
// end
    // end
    if (reply.file !== undefined && ((!reply.workspaceResult && reply.file !== file) || typeof reply.source !== 'string')) throw Error('助手回包中的文件与选中对象不匹配。');
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    delete answer.clarification;
    if (!reply.file && reply.clarification) {
      const {kind,key,options}=reply.clarification;
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
      // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
      answer.clarification={...(modelPath && {modelPath}),kind,key,options,goal,file,revision:expected,selection:editSelection,decisions,...(referenceId && {referenceId}),
        id:reply.clarification.id,mode:reply.clarification.mode,title:reply.message,modelSelection:chosen};
      // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
      answer.clarification.meterId=meter.id;
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      if (durable && reply.clarification.incremental)
        answer.clarification.taskResume = taskResume(supplements);
      // end
      // end
// end
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (editInstance) answer.clarification.selectedInstance = {...editInstance};
      // end
// end
    }
    // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
    if (loginEdit && reply.file) {
      if (Object.keys(reply.files || {}).length || Object.keys(reply.updated || {}).length)
        throw Error('登录页改稿回执含有外观以外的文件。');
      // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
      // requestEdit and restored candidates have already rechecked the project revision.
      signal.throwIfAborted();
      // end
      if (revision.value !== expected || files.value[file] !== originalFiles[file])
        throw Error('等待改稿时登录页外观已变化，请基于当前草稿重试。');
      const next = {...files.value,[file]:reply.source};
      // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
      checkCapacity(next);
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
      if (file === loginPagePath) previewLoginPage(next);
      else resolveLoginAppearance(next);
      // end
      step('校验运行登录页外观',file,'done','preview');
      if (reply.source !== original) {
        // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
        const beforeLoginEdit = {...files.value};
        // end
        files.value = next;
        dirty.value = true;
        unsavedEditRound.value = answer.roundId;
        answer.changedFiles = [file];
        // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
        latestEdit.value = recordTurnEdit(answer,beforeLoginEdit,next,originalBindings,true);
        // end
        answer.blocks = [{file,code:reply.source}];
      }
      answer.text = reply.message || '已更新运行登录页外观。';
      answer.file = file;
      answer.previewHint = '可在「运行登录页」预览外观和登录状态。';
      return;
    }
    // end
    if (reply.file) {
// end

      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
      // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
      step('核对文件变更', file);
      if (files.value[file] !== original || revision.value !== expected) throw Error('等待改稿时源码已变化，已保留当前编辑。');
      // end
      // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
      const additions = reply.files || {}, updates = reply.updated || {};
      for (const path of Object.keys(additions)) {
        if (!blank || Object.hasOwn(originalFiles,path)) throw Error('组件文件已存在，已保留当前编辑。');
      }
      for (const path of Object.keys(updates)) {
        if (!reply.workspaceResult || !Object.hasOwn(originalFiles,path)) throw Error('回执中的文件与编辑区不一致。');
      }
      const edits = {...updates,...additions,[reply.file]:reply.source};
      const candidate = {...originalFiles,...edits};
      // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
      if (reply.bindingPlan?.length) step('核对 KF 点位权限与单位',reply.file);
      const candidateBindings = await checkedPointBindings(reply.bindingPlan,expected);
      signal.throwIfAborted();
      checkCurrent();
      // end
      function checkCurrent() {
        if (revision.value !== expected || JSON.stringify(bindings.value)!==originalBindings ||
            Object.keys(files.value).length !== Object.keys(originalFiles).length ||
            Object.keys(originalFiles).some(path=>files.value[path]!==originalFiles[path]))
          throw Error('等待改稿时工程已有修改，已保留当前编辑。');
      }
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      if (answer.resume?.taskId && reply.workspaceResult) answer.resume.review = true;
      // end
      // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
      const isChanged = path => Object.hasOwn(edits,path) && candidate[path] !== originalFiles[path];
      let connectionTarget;
      // modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
      const {createNavigationAcceptance} = await import('./navigation-acceptance.js');
      // modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
      // modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
      let interactionNotes = [];
      // modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
      const {createOperationAcceptance} = await import('./operation-review.js');
      const operations = createOperationAcceptance({goal:originalGoal,supplements,previous:resume?.candidateReview?.operations});
      // end
      // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
      const {createDutyAcceptance} = await import('./duty-review.js');
      const duty = createDutyAcceptance({goal:originalGoal,supplements,previous:resume?.candidateReview?.duty});
      // end
      const {createDataAcceptance} = await import('./data-review.js');
      const dataReview = createDataAcceptance({goal:originalGoal,supplements,previous:resume?.candidateReview?.data});
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
      const {createVisualAcceptance} = await import('./visual-acceptance.js');
      const visual = createVisualAcceptance({original:originalFiles,previous:resume?.candidateReview?.visual});
      // end
      // end
      const navigation = createNavigationAcceptance({original:originalFiles, goal:originalGoal, supplements,
        tasks:reply.review || [], previous:resume?.candidateReview?.navigation});
      const canRepair = path => Boolean(path && (isChanged(path) || path === connectionTarget || navigation.canRepair(path)) && (!editSelection || path === file));
      // end
      async function inspectCandidate(version) {
        const newFiles = Object.keys(additions).filter(path => Object.hasOwn(edits,path));
        connectionTarget = undefined;
        let missing = [];
        if (reply.workspaceResult && newFiles.length) {
          const reachable = mountedVueFiles(candidate,'src/main.js');
          for (const path of redundantNewComposables(candidate, Object.fromEntries(newFiles.map(path => [path,candidate[path]])), reachable, goal)) {
            if (!Object.hasOwn(edits,path)) continue;
            delete edits[path];
            delete candidate[path];
            step('自动略过重复脚本', path + ' · 页面已使用本地实现，工程中没有引用此新增脚本。');
          }
          missing = newFiles.filter(path => isChanged(path) && !reachable.has(path));
        }
        if (!Object.keys(edits).some(isChanged)) return [];
        // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
        checkCapacity(candidate);
        // end
        step('构建预览文档', '', 'running', 'preview');
        // modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
        step('校验第 ' + version + ' 版候选画面', '', 'running', 'preview');
        const formIssue = newFormIssue(edits,originalFiles);
        if (formIssue) return [formIssue];
        // end
        if (reply.workspaceResult) {
          const {reviewDelivery} = await import('./delivery-review.js');
          // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
          const report = await reviewDelivery(candidate,Object.keys(edits),candidateBindings,reply.review || [],signal,originalFiles,
          // end
            // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
            reply.selectedDataEdit ? editInstance : undefined,true);
            // end
          if (report.findings.length) return locate(report.findings);
          if (report.notes.length) step(report.notes.join('；'));
          if (missing.length) {
            const layout = projectPageLayout(candidate);
            const page = file === layout.entry ? layout.home : file;
            const host = [page,file].find(path => path?.endsWith('.vue') && typeof candidate[path] === 'string' && !missing.includes(path));
            connectionTarget = editSelection ? undefined : host;
            return [{file:connectionTarget,message:'新增文件未接入页面：' + missing.join('、') + '。请按照原需求在现有页面接入并使用。'}];
          }
        }
        // modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
        // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
        const navigationFindings = await navigation.inspect(candidate, Object.keys(edits).filter(isChanged), candidateBindings, signal, step);
        // end
        if (navigationFindings.length) return navigationFindings;
        // modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
        if (reply.workspaceResult) {
          const {reviewInteractions} = await import('./interaction-review.js');
          // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
          const report = await reviewInteractions(candidate,candidateBindings,reply.review || [],
          // end
            [originalGoal,...supplements].join('\n'),signal,step);
          interactionNotes = report.notes;
          if (report.findings.length) return locate(report.findings);
        }
        // end
        // end
        // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
        // modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
        // modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
        // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
        const dutyFindings = await duty.inspect(candidate,Object.keys(edits).filter(isChanged),candidateBindings,signal,step);
        checkCurrent();
        if (dutyFindings.length) return dutyFindings;
        const operationFindings = await operations.inspect(candidate,Object.keys(edits).filter(isChanged),candidateBindings,signal,step,duty.coverage);
        // end
        checkCurrent();
        if (operationFindings.length) return operationFindings;
        const dataFindings = await dataReview.inspect(candidate,Object.keys(edits).filter(isChanged),candidateBindings,signal,step);
        // end
        checkCurrent();
        if (dataFindings.length) return dataFindings;
        const visualFindings = await visual.inspect(candidate,Object.keys(edits).filter(isChanged),candidateBindings,signal,step);
        // end
        checkCurrent();
        if (visualFindings.length) return visualFindings;
        // end
        step('验证候选画面可以运行', '', 'running', 'preview');
        try {
          // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
          await verifyCandidate(candidate,signal,checkCurrent,candidateBindings);
          // end
        } catch (error) {
          if (!error.findings) throw error;
          return locate(error.findings);
        }
        step('预览校验通过', '候选页面已在运行预览中启动。', 'done', 'preview');
        return [];
      }
      function locate(findings) {
        const changed = Object.keys(edits).filter(isChanged);
        return findings.map(issue => issue.file || changed.length !== 1 ? issue : {...issue,file:changed[0]});
      }
      async function repairCandidate(target, feedback, roundNumber) {
        step('自动修正 · 第 ' + roundNumber + ' 轮',feedback,'running','preview');
        // modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
        // Structured selection receipts rebuild the guarded element and setup from the original.
        const working = reply.selectedDataEdit ? originalFiles : candidate;
        // end
        const request = {...payload,file:target,source:working[target],paths:Object.keys(working),
          ...(!reply.selectedDataEdit && {repairFile:target}),history:[...history.slice(-5),{role:'assistant',text:feedback.slice(0,4000)}],
          message:reply.selectedDataEdit ? payload.message : ('修正候选稿中 ' + target + ' 的问题，保留原需求、其余文件和已有交互。\n' + feedback +
            '\n本轮需求：' + goal).slice(0,2400)};
        // modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
        const fix = await requestEdit(request,working);
        // end
        signal.throwIfAborted();
        checkCurrent();
        if (fix.file !== target || typeof fix.source !== 'string' || !fix.source.trim() ||
            Object.keys(fix.files || {}).length || Object.keys(fix.updated || {}).some(path=>path!==target) ||
            (reply.selectedDataEdit && !fix.selectedDataEdit))
          throw Error(feedback + ' 修正回执与本轮范围不一致，原稿已保留。');
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
        if (fix.source === candidate[target]) return;
// end
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        if (durable) {
          let beforeHash = reviewedFiles[target]?.beforeHash || fix.repairBaseHash;
          if (!beforeHash && crypto.subtle) {
            const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(candidate[target]));
            beforeHash = Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,'0')).join('');
          }
          signal.throwIfAborted();
          if (beforeHash) reviewedFiles[target] = {beforeHash,source:fix.source};
        }
        edits[target] = candidate[target] = fix.source;
        // end
      }
// modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
      async function checkpoint(findings) {
        if (!savedBase) await checkProject();
        signal.throwIfAborted();
        checkCurrent();
        answer.resume ||= {goal,file,revision:expected,selection:editSelection,selectedInstance:editInstance,
          history,decisions,referenceId,modelSelection:chosen,conversation:turnContext};
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        answer.resume.meterId = meter.id;
        // end
        answer.resume.review = true;
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        if (durable && Object.keys(reviewedFiles).length) answer.resume.reviewedFiles = reviewedFiles;
        // end
        answer.resume.candidateReview = checkpointCandidate(reply, edits, originalFiles, savedBase, originalBindings, findings);
        // modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
        if (navigation.expected) answer.resume.candidateReview.navigation = navigation.expected;
        // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
        // modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
        if (visual.expected) answer.resume.candidateReview.visual = visual.expected;
        if (dataReview.expected) answer.resume.candidateReview.data = dataReview.expected;
        // modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
        // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
        if (duty.expected) answer.resume.candidateReview.duty = duty.expected;
        // end
        if (operations.expected) answer.resume.candidateReview.operations = operations.expected;
        // end
        // end
        // end
        // end
        await round.snapshot({...answer,preview:undefined,planDraft:undefined});
      }
      await verifyWithRepairs({inspect:inspectCandidate,repair:repairCandidate,canRepair,checkCurrent,signal,checkpoint,
        sourceFor:path => candidate[path]});
// end
      // end
      const changedPaths = Object.keys(edits).filter(path => candidate[path] !== originalFiles[path]);
      if (!changedPaths.length) {
        checkCurrent();
        answer.text = '已核对当前草稿，本轮没有产生文件改动。';
        return;
      }
      let resultText = reply.message || '已更新本轮修改的文件。';
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      const pages = projectPageLayout(candidate).pages || [];
      const changedPages = pages.filter(page => changedPaths.includes(page.file));
      const previewHint = pages.length > 1 && changedPages.length
        ? '在「运行预览」的页面导航中打开'+changedPages.map(page => '「'+page.title+'」').join('、')+'查看效果。'
        : '可在「运行预览」查看本轮效果。';
      // end
      if (reply.workspaceResult && !reply.dialogueReply) {
        try {
          const {summarizeAppliedVue} = await import('./studio-edit-summary.js');
          resultText = summarizeAppliedVue(originalFiles, candidate, changedPaths, bindings.value.variables);
        } catch {
          // The verified edit can still be delivered with its original receipt.
        }
      }
      // end
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      // The old leaf may have moved inside a guarded branch. Keep the verified card selected for the next instruction.
      const regionId = reply.selectedDataEdit?.regionElementId;
      if (regionId && editInstance && selectionId.value === editSelection && selectedFile.value === file) {
        selectRenderedElement({file,id:regionId,label:editInstance.instanceLabel,
          selectedInstance:{...editInstance,elementId:regionId,label:editInstance.instanceLabel}});
      }
      // end
// end
      activeEdit.value = null;
      // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
      answer.changedFiles = changedPaths;
      // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
      // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
      latestEdit.value = recordTurnEdit(answer,originalFiles,candidate,JSON.stringify(candidateBindings),false);
      // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
      latestEdit.value.comparisonBindings = originalBindings;
      // end
      if (reply.bindingPlan?.length) latestEdit.value.beforeBindings = originalBindings;
      // end
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
      // Pin the component from the request, even if the user later selects another one.
      if (editSelection && changedPaths.includes(file)) {
        latestEdit.value.target = {
          file, id: regionId || editInstance?.regionElementId || editSelection,
          count: editInstance?.instanceCount, identity: editInstance?.identity,
        };
      }
      answer.previewHint = previewHint;
      // end
      // end
      unsavedEditRound.value = answer.roundId;
      // end
      // end
      step('应用改稿',reply.file);
      // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
      // modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
      answer.blocks = changedPaths.map(file => ({file, code:candidate[file]}));
      // end
      // end
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
      // modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
      // modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
      // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
      const bindingNote = reply.bindingPlan?.length
        ? '已绑定 '+reply.bindingPlan.map(point=>point.alias+'（'+pointDescription(point)+'）').join('、')+'。预览使用模拟数据，保存草稿时会一并保存变量和数据源。'
        : '';
      // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
      // modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
      // modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
      // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
      answer.text = [resultText, bindingNote, ...navigation.notes, ...duty.notes, ...operations.mergeNotes(interactionNotes), ...dataReview.notes, ...visual.notes].filter(Boolean).join('\n\n');
      // end
      // end
      // end
      // end
      // end
      // end
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
      // The turn owns the result. A live preview may still be showing the previous saved draft.
      answer.file = reply.file;
      // end
      return;
      // end

// end
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
    answer.text = reply.message;
// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
    answer.file = reply.file;
    }
// end
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  }, round), error => {
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return;
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    if (error.taskPause) return;
    // end
    // end
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    // modified by jinlong.feng at 2026-12-11 改稿同步最新草稿
    // A submitted message already lives in history. Leave any new composer text with its author.
    // end
    if (originalPicture && !attachedPicture.value) attachedPicture.value=originalPicture;
    if (message.value === error.message) message.value = '';
    // end
    ElMessage.error(error.message || '本轮改稿未完成，请重试。');
    // end
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  }).finally(() => { activeEdit.value = null; canDetach.value = false; });
  // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
  const reply = turns.value.at(-1);
  if (decision && reply?.roundId===round.meta.roundId && ['completed','waiting'].includes(reply.status))
    await memory.confirm(decision);
  // end
  // end
  // end
  // end
}
async function locate(issue) {
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  pendingDiagnostic.value = issue; openFile(issue.file); await nextTick(); editorReady();
  // end
}
async function canLeave() {
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  if (pending.value && !canDetach.value) return false;
  // end
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  if (inspector.value && !await inspector.value.canDismiss()) return false;
  // end
  if (!dirty.value) return true;
  // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
  const protectedLocally = await draftRecords.value?.flush();
  const warning = protectedLocally ? '未保存的修改已保留在此浏览器，下次打开可从草稿记录恢复。' : '有修改尚未备份，离开可能丢失。';
  try { await ElMessageBox.confirm(warning,'离开工程',{confirmButtonText:'离开',cancelButtonText:'继续编辑'}); return true; }
  // end
  catch { return false; }
}
function unload(event) { if (dirty.value) event.preventDefault(); }
onBeforeRouteLeave(canLeave); onBeforeRouteUpdate(canLeave);
onMounted(() => { window.addEventListener('message',frameEvent); window.addEventListener('beforeunload',unload); build(); });
// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
onBeforeUnmount(() => {
  ++sequence;
  activeEdit.value?.abort(canDetach.value ? new DOMException('离开工程','TaskDetached') : undefined);
  request.abort(); clearTimeout(deadline);
  window.removeEventListener('message',frameEvent); window.removeEventListener('beforeunload',unload);
});
// end
// end
</script>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<template>
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端右键与文件格式化 -->
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
  <section class="studio" :class="{ 'ai-mode': mode === 'chat' }" @contextmenu.capture="mode === 'code' && $event.preventDefault()">
  <!-- end -->
  <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端工作台布局 -->
    <header class="project">
      <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<b v-if="mode==='chat'" class="brand-kf" aria-hidden="true">KF</b>
<!-- end -->
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <button class="crumb" aria-label="智能客户端" title="返回智能客户端" @click="$emit('back')">智能客户端</button><span>/</span>
      <!-- end -->
      <b :title="initial.name">{{ initial.name }}</b>
    </header>
    <div class="toolbar">
      <el-radio-group v-model="mode" class="studio-modes" aria-label="开发模式">
        <el-radio-button value="chat">AI 开发</el-radio-button><el-radio-button value="code">代码编辑</el-radio-button>
      </el-radio-group>
      <!-- modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一 -->
      <div v-if="mode === 'code'" class="commands ide-preview-commands" role="group" aria-label="代码预览">
        <span v-if="previewOutdated" class="build-state" role="status">待构建</span>
        <el-button @click="showIdePreview">查看预览</el-button>
        <el-button :disabled="pending" :loading="building" @click="requestPreview">构建预览</el-button>
      </div>
      <!-- end -->
      <div class="commands">
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 -->
        <el-button v-if="mode === 'code' && activeEdit" @click="activeEdit.abort()">停止改稿</el-button>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理 -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
        <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <StudioToolMenu ref="projectTools" label="更多工程操作">
          <StudioDraftRecords ref="draftRecords" :manager="sourceTree" :dirty="dirty" :busy="pending"
            :api="api" :project="initial" :tenant="login.tenantId" :user="login.loginInfo.userId" :restore="restoreDraft"/>
          <el-button v-if="blank" ref="inspectorButton" :icon="Setting" :aria-expanded="inspectorOpen" @click="toggleInspector">工程配置</el-button>
          <el-button v-else :disabled="pending" @click="openBindings">数据绑定</el-button>
        </StudioToolMenu>
        <!-- end -->
        <el-button v-if="dirty" class="draft-save" :disabled="pending" @click="$refs.sourceTree.saveDraft(save)">保存草稿</el-button>
        <!-- end -->
        <!-- end -->
<!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一 -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复 -->
<!-- modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口 -->
<!-- end -->
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一 -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复 -->
        <el-button type="primary"
          :disabled="pending || (publishesToCenter && dirty)"
          :title="dirty && publishesToCenter ? '请先保存工程草稿' : undefined"
          @click="publishesToCenter ? deliver('publish') : showRelease=true">
          <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>
          </svg>发布
        </el-button>
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
      </div>
    </div>
    <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-04 发布成功仅保留顶部提示 -->
    <p v-if="message && message !== '发布成功'" class="notice" role="status">{{ message }}</p>
    <!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
    <div class="workspace-status">
      <!-- modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复 -->
      <!-- modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口 -->
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
      <StudioVersions :compact="mode === 'chat'" :api="api" :project-id="projectId" :revision="revision" :release="release" :dirty="dirty" :allow-update="publishesToCenter" :busy="pending" @update-nodes="updateNodes"/>
      <!-- end -->
      <!-- end -->
<!-- end -->
      <div v-if="mode==='chat'" class="compact-panes" aria-label="工作区域">
        <button v-for="tab in [{id:'chat',title:'对话'},{id:'preview',title:'预览'}]" :key="tab.id" type="button" :aria-pressed="smallPane===tab.id" @click="smallPane=tab.id">{{tab.title}}</button>
      </div>
    </div>
    <div class="panes" :data-pane="smallPane" :class="{ coding:mode==='code' }">
<!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
      <section v-if="mode==='chat'" class="chat studio-chat">
        <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
        <h3>
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <span class="pane-title"><svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18c-2-2-2.5-5.2-2-8.6C3.7 5.1 6.7 3 12 3s8.6 2.5 9 7c.6 6-2.2 9-8.5 9H9l-5 2z"/></svg>AI 开发</span>
          <!-- modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆 -->
          <button v-if="memory.enabled" type="button" class="new-topic memory-trigger" aria-label="工程记忆"
            title="查看和管理工程记忆" @click="memory.show()">
            <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 15a2 2 0 0 1 2-2h13M9 3v8l3-2 3 2V3"/></svg>
            工程记忆
          </button>
          <!-- end -->
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-11 智能客户端执行中补充 -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
          <button type="button" class="new-topic" aria-label="开始新话题" title="开始新话题" :disabled="!!activeEdit || !historyReady || !turns.length || turns.at(-1)?.role === 'topic'" @click="messageRevision.reset(); conversation.startTopic()">
          <!-- end -->
            <i-ep-plus aria-hidden="true"/>新话题
          </button>
          <!-- end -->
          <!-- end -->
        </h3>
        <!-- end -->
        <div v-if="unsavedHistory" class="history-status" role="status">对话历史保存失败 <button @click="conversation.flush">重试</button></div>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端按问题续修 -->
        <!-- modified by jinlong.feng at 2026-12-11 精简工作台页面入口 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
        <!-- modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复 -->
        <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
        <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
        <StudioChatHistory :editing="!!editingMessage" :interaction-blocked="!!openQuestion || choosingPicturePurpose || pictureBusy || !!attachedPicture || !!activeEdit"
          @edit-message="messageRevision.revise" @cite="messageRevision.cite"
          :matching-round="matchingEdit?.roundId" :can-view-change="canViewChange" @stop-task="stopPausedTask"
          :saving-round="savingRound" :saved-round="dirty ? null : savedRound" @save-draft="saveTurnDraft"
          :undo-busy="pending || building" @undo-change="undoChange" @view-change="viewChange" @compare-change="openTurnComparison"
          @continue-repair="send(undefined,$event)" @open-picture="reference.open" :turns="turns" :unsaved-edit-round="dirty ? unsavedEditRound : null" :busy="!!pending || !modelChoice.ready.value" @choose="send" @locate-file="locateFile" :load-history="conversation.load" :earlier="!!earlierHistory" :loading="historyLoading" :load-error="historyError" @open-source="openFile"
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          :empty-text="selection ? '已选中预览组件，请描述需要修改的地方。' : dataMode==='login' ? '描述运行登录页的外观，或添加 Logo、背景图。' : '点选预览中的组件，可以查看源码或描述要调整的地方。'">
          <!-- end -->
          <template v-if="blank && !selection && dataMode !== 'login' && historyReady && !earlierHistory" #welcome>
            <StudioWelcome :busy="!!pending || pictureBusy || choosingPicturePurpose" @start="preparePrompt"/>
          </template>
          <!-- modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆 -->
          <template v-if="memory.enabled" #question-action="{turn}">
            <button v-if="turn.text && !['开始实施','允许本次操作','拒绝本次操作','停止本次任务','接回任务'].includes(turn.text)"
              type="button" class="remember-turn" aria-label="记到工程记忆" title="记到工程记忆"
              @click="memory.show(turn.text)">
              <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/></svg>
            </button>
          </template>
          <!-- end -->
        </StudioChatHistory>
        <!-- end -->
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆 -->
        <StudioProjectMemory v-if="memory.enabled && memory.open.value" v-model="memory.open.value"
          :rows="memory.rows.value" :omitted="memory.omitted.value" :loading="memory.loading.value" :saving="memory.saving.value"
          :disabled="!!pending || !!activeEdit || !historyReady" :error="memory.error.value" :seed="memory.seed.value"
          @save="memory.change('save',$event)" @remove="memory.change('remove',{id:$event})"
          @reset="memory.change('reset',{id:$event})" @refresh="memory.refresh"/>
        <!-- end -->
        <input ref="starterImageInput" type="file" hidden accept="image/png,image/jpeg,image/webp"
          aria-label="选择页面参考图" @change="addStarterImage">
          <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->
<!-- end -->
<!-- end -->
        <!-- end -->
<!-- end -->
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端执行中补充 -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板 -->
        <!-- modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <!-- The active question replaces the composer and owns its own instructions. -->
        <!-- end -->
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <AssistantComposer v-if="!openQuestion && !choosingPicturePurpose" ref="promptComposer" v-model="prompt" label="页面修改要求" :can-send="historyReady && modelChoice.ready.value && (!!prompt.trim() || !!attachedPicture) && !pending && !pictureBusy"
          :can-supplement="!!supplementSender && !activeEdit?.signal.aborted" @supplement="sendSupplement"
          :cancelable="!!activeEdit" cancel-label="停止" @cancel="activeEdit?.abort()"
          :placeholder="supplementSender ? '继续补充本轮要求…' : openQuestion ? '选择一个选项，或输入你的回答…' : dataMode==='login' ? '描述运行登录页的外观，或添加 Logo、背景图…' : blank && !selection ? '描述要生成的页面，或先讨论需求…' : '描述要修改的地方…'"
          @paste="!pending && reference.paste($event)" @dragenter="pictureDrag($event,'enter')" @dragleave="pictureDrag($event,'leave')"
          @dragover="pictureDrag($event,'over')" @drop="pictureDrag($event,'drop')" :class="{'picture-drag':draggingPicture}" @send="send">
        <!-- end -->
<!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <template #tools>
            <input ref="pictureInput" type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="选择图片文件" @change="choosePicture">
            <el-dropdown v-if="blank && initial.capabilities?.assets" trigger="click" placement="top-start"
              :disabled="!!pending || pictureBusy" @command="command => command === 'image' ? pictureInput.click() : modelPickerOpen = true">
              <button class="composer-add" type="button" aria-label="添加图片或三维模型" title="添加图片或三维模型" :disabled="!!pending || pictureBusy">
                <i-ep-loading v-if="pictureBusy" class="is-loading"/><i-ep-plus v-else/>
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="image" :icon="Picture">{{ attachedPicture ? '更换图片' : '添加图片' }}</el-dropdown-item>
                  <el-dropdown-item command="model" :icon="Box">选择三维模型</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <button v-else class="composer-add" type="button" :disabled="!!pending || pictureBusy" :aria-label="attachedPicture ? '更换图片' : '添加图片'"
              title="添加图片，也可粘贴或拖入" @click="pictureInput.click()">
              <i-ep-loading v-if="pictureBusy" class="is-loading"/><i-ep-plus v-else/>
            </button>
          </template>
          <!-- end -->
          <template #model>
            <!-- modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴 -->
            <ConversationModelPicker :state="modelChoice" :disabled="!!pending || !!activeEdit" :image="!!attachedPicture && picturePurpose(prompt) === 'reference'"/>
            <!-- end -->
<!-- end -->
            <!-- end -->
          </template>
<!-- end -->
<!-- end -->
          <!-- modified by jinlong.feng at 2026-12-02 智能客户端对话进度 -->
          <template #status><small v-if="pending && !activeEdit && !turns.some(turn => turn.status === 'active')" role="status">正在处理…</small></template>
          <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
          <template #selection>
            <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
            <RevisionContext :editing="!!editingMessage" :quote="citation"
              :scope="(selection || (dataMode==='login' ? '登录页' : '当前工程'))+' · 仅重发文字'"
              @dismiss="messageRevision.cancel" @remove="citation=null"/>
            <!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注 -->
            <div v-if="sceneTarget" class="selection-context"><span>{{sceneTarget.name || sceneTarget.label}}</span><button type="button" class="selection-file" @click="showPart=true">部件绑定</button><button type="button" aria-label="清除三维部件选区" @click="forgetPart">×</button></div>
<!-- end -->
            <div v-if="selectedModel" class="selection-context" aria-label="本轮选择的三维模型">
              <span :title="selectedModel">{{ selectedModel.split('/').at(-1) }}</span>
              <button class="selection-clear" type="button" aria-label="移除本轮三维模型" @click="selectedModel = ''">×</button>
            </div>
<!-- end -->
            <ReferencePicture v-if="attachedPicture" draft :disabled="pictureBusy" :picture="attachedPicture" @open="reference.open" @remove="attachedPicture=null" />
<!-- end -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
            <div v-if="selection && selectedFile && Object.hasOwn(files, selectedFile)" class="selection-context selection-chip" role="group" aria-label="当前选中的预览组件">
              <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5"/></svg>
              <span class="selection-name" :title="selection">{{ selectedInstance?.instanceLabel || selection }}</span>
              <span aria-hidden="true">·</span>
              <button class="selection-file" type="button" :title="selectedFile" @click="openFile(selectedFile)">{{ selectedFile.split('/').at(-1) }}</button>
              <button class="selection-clear" type="button" aria-label="取消选区" title="取消选区" @click="clearSelection(); if (!Object.hasOwn(files, selectedFile)) selectedFile = activeFile || Object.keys(files).find(path => path.endsWith('.vue')) || 'src/main.js'"><Close aria-hidden="true"/></button>
            </div>
            <div v-if="selection && selectedFile && Object.hasOwn(files, selectedFile) && !pending && !pictureBusy"
              class="selection-actions" role="group" aria-label="选区操作">
              <button type="button" @click="preparePrompt('style')">调整样式</button>
              <button type="button" @click="preparePrompt('binding')">修改数据绑定</button>
              <button type="button" @click="openFile(selectedFile)">查看源码</button>
            </div>
            <!-- end -->
            <!-- end -->
          </template>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
        <!-- modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板 -->
        </AssistantComposer>
        <!-- modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴 -->
        <StudioQuestionPanel v-if="choosingPicturePurpose" :question="picturePurposeQuestion" @respond="answerPicturePurpose"/>
        <!-- end -->
        <StudioQuestionPanel v-if="openQuestion" :key="openQuestion.id || openQuestion.key" :question="openQuestion"
          :busy="!!pending || submittingQuestion" :stale="openQuestion.revision !== revision" @respond="respondToQuestion"/>
        <!-- end -->
        <ElImageViewer v-if="pictureViewer" teleported hide-on-click-modal :url-list="[pictureViewer.url]" @close="pictureViewer=null">
          <template #toolbar="{actions,reset}">
            <div class="picture-toolbar"><span class="picture-title">{{ pictureViewer.name }}</span>
            <button class="picture-action" type="button" aria-label="缩小图片" @click="actions('zoomOut')"><ZoomOut/></button>
            <button class="picture-action" type="button" aria-label="放大图片" @click="actions('zoomIn')"><ZoomIn/></button>
            <button class="picture-action" type="button" aria-label="切换原尺寸与适应窗口" @click="reset"><FullScreen/></button>
            <button class="picture-action" type="button" aria-label="关闭参考图" @click="pictureViewer=null"><Close/></button></div>
          </template>
        </ElImageViewer>
<!-- end -->
        <!-- end -->
      </section>
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动 -->
      <StudioChatDivider v-if="mode === 'chat'" :preference-key="'kf-smart-chat-width:' + JSON.stringify([login.tenantId,login.loginInfo.userId])" />
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端多文件编辑 -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理 -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态 -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台 -->
      <!-- modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据 -->
      <!-- modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景 -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定 -->
      <StudioFileTree ref="sourceTree" :files="files"
        :draft-dirty="dirty" :initial-draft="draft" @draft-status="dirty = $event"
        :can-organize="initial.capabilities?.sourceTree" :initial-folders="initial.folders"
        :revision="revision" :project-id="projectId"
        :api="api" :perform="perform" :bindings="bindings"
        @saved="acceptDraftSave"
        @structure="change => {
          remapSceneModels(change);
          const remap = path => Object.hasOwn(change.moved,path) ? change.moved[path] : path;
          activeFile = editor ? editor.remapPaths(change.moved) : remap(activeFile);
          if (selectedFile !== remap(selectedFile)) { selection = ''; selectionId = ''; selectedInstance = null; }
          selectedFile = remap(selectedFile) || activeFile || Object.keys(change.files).find(path => path.endsWith('.vue')) || 'src/main.js';
          for (const turn of turns) { if (turn.file) turn.file = remap(turn.file); }
          issues = []; files = change.files; dirty = true;
        }"
        :allow-import="blank && initial.capabilities?.assets" @import="importAssets" :can-create="blank" :pending="pending"/>
      <!-- end -->
<!-- end -->
<!-- end -->
<!-- end -->
      <!-- end -->
      <!-- end -->
      <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
      <section v-show="mode==='code'" ref="editorPane" class="source" tabindex="-1">
<!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端手动开发 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态 -->
        <!-- modified by jinlong.feng at 2026-12-02 工作台开发模式模板编译修复 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台 -->
          <Editor :visible="mode==='code'" ref="editor" :project-id="projectId" :file="activeFile" :read-only="pending"
            :files="files" :bindings="bindings" :dirty="dirty" :manager="$refs.sourceTree"
            :allow-import="blank && initial.capabilities?.assets" :issues="issues" @ready="editorReady"
            @edit="(path, source) => { if (!pending && Object.hasOwn(files, path)) { files[path] = source; dirty = true; } }"
            @select="path => path ? openFile(path) : (activeFile = null)" @save="dirty && !pending && $refs.sourceTree.saveDraft(save)"/>
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <!-- end -->

<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <div v-if="previewMinimized && mode==='code'" class="preview-dock">
            <button type="button" aria-label="恢复预览" @click="showIdePreview">
              <i-ep-monitor aria-hidden="true"/><strong>运行预览</strong>
              <span v-if="building">构建中…</span><span v-else-if="previewOutdated" class="build-state">待构建</span>
              <span class="dock-restore">恢复</span>
            </button>
          </div>
        </section>
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端工作台布局 -->
<!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 预览原位最大化 -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
      <section ref="previewPanel" class="preview" :data-device="mode === 'chat' ? previewDevice : null" :class="{'preview-maximized': maximized, 'preview-minimized':previewMinimized}" :inert="previewMinimized" :aria-hidden="previewMinimized || undefined" :id="'studio-preview-' + projectId" :popover="mode === 'code' || maximized ? 'manual' : null"
        @toggle="previewToggled"
        :role="mode === 'code' || maximized ? 'dialog' : 'region'" aria-label="运行预览">
      <!-- end -->
<!-- end -->
        <h3>
          <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <StudioPreviewGrip v-if="mode === 'code'" :maximized="maximized" :project="initial.name" @dismiss="hideIdePreview()" />
<!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <label v-else class="page-choice" :title="showsDraft ? '应用页面' : '运行登录页'">
            <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="previewDevices[0].path"/></svg>
            <span>{{ showsDraft ? '应用页面' : '运行登录页' }}</span>
            <i-ep-arrow-down v-if="blank" aria-hidden="true"/>
            <select v-if="blank" v-model="previewPage" aria-label="预览页面">
              <option value="app">应用页面</option>
              <option value="login">运行登录页</option>
            </select>
          </label>
          <!-- end -->
          <!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制 -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <el-radio-group v-show="mode === 'code' || showsDraft" v-model="dataMode" size="small" aria-label="运行预览模式">
          <!-- end -->
<!-- end -->
            <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
            <el-radio-button value="mock" aria-label="模拟数据">模拟<span class="preview-mode-long">数据</span></el-radio-button>
            <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口 -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
            <el-radio-button value="live" class="live-source" aria-label="草稿联调"><span class="preview-mode-label"><span class="preview-mode-long">草稿</span>联调</span><span v-show="dataMode === 'live'" class="live-control-state"></span></el-radio-button>
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
            <el-radio-button v-if="blank && mode === 'code'" value="login">运行登录页</el-radio-button>
            <!-- end -->
          </el-radio-group>
          <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
          <span v-show="dataMode === 'live'" class="live-control-action"></span>
          <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <span v-if="maximized && mode==='chat'" class="preview-project">{{ initial.name }}</span>
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <StudioToolMenu v-if="mode === 'chat'" preview label="更多预览操作">
            <div class="preview-devices" role="group" aria-label="预览尺寸">
              <button v-for="device in previewDevices" :key="device.key" type="button"
                :title="device.label + '预览'" :aria-label="device.label + '预览'" :aria-pressed="previewDevice === device.key"
                @click="previewDevice = device.key">
                <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="device.path"/></svg>
              </button>
            </div>
            <!-- end -->
  <!-- end -->
  <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制 -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口 -->
            <div v-if="mode==='chat' && showsDraft" class="preview-actions">
            <!-- end -->
            <!-- end -->
              <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
  <!-- modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注 -->
              <el-button v-if="sceneTarget" @click="showPart=!showPart" :aria-expanded="showPart">部件绑定 · {{sceneConfig.row?.fields?.length || 0}}</el-button>
  <!-- end -->
              <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
              <el-button title="选取组件" aria-label="选取组件" :aria-pressed="picking" :class="{'has-selection': selection}" @click="selectTool">
                <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3v18l5.2-6.1 4.1 6.1 3-2-4-6h7Z"/></svg>
                <span class="action-label">选取组件</span>
              </el-button>
              <!-- end -->
              <!-- end -->
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
              <span class="action-separator" aria-hidden="true"></span>
              <!-- end -->
              <el-button :title="needsBuild ? '构建最新草稿' : '构建预览'" :aria-label="needsBuild ? '构建最新草稿' : '构建预览'" :icon="needsBuild ? Box : undefined" :loading="building" :disabled="pending" @click="buildChatPreview">
                <svg v-if="!building && !needsBuild" class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 8.5 5v10L12 22l-8.5-5V7L12 2Zm0 10L3.5 7M12 12l8.5-5M12 12v10"/></svg>
                <span class="action-label">{{ needsBuild ? '构建最新草稿' : '构建预览' }}</span>
              </el-button>
              <!-- end -->
            </div>
          </StudioToolMenu>
          <!-- end -->
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <button v-if="mode==='code'" type="button" class="preview-size" aria-label="最小化预览" title="最小化预览" @click="hideIdePreview(true)">
            <i-ep-minus aria-hidden="true"/>
          </button>
<!-- end -->
          <button ref="maximizeButton" type="button" class="preview-size" :aria-label="maximized ? '还原预览' : '最大化预览'"
            :title="maximized ? '还原预览（Esc）' : '最大化预览'" @click="togglePreviewSize">
            <el-icon><CopyDocument v-if="maximized"/><FullScreen v-else/></el-icon>
          </button>
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <button v-if="mode === 'code'" class="preview-size" type="button" aria-label="关闭预览" title="关闭预览" @click="hideIdePreview()"><Close aria-hidden="true"/></button>
<!-- end -->
        </h3>
        <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
        <!-- A stable sibling keeps Vue from moving and reloading the iframe when selection tools disappear. -->
        <div style="display:contents">
          <StudioChangeNavigator v-if="changeReview" :review="changeReview" :can-edit="canEditLocation"
            :can-compare="!!matchingEdit" @choose="chooseChangeLocation" @compare="openTurnComparison()"
            @edit="chooseChangeLocation(changeReview.index,true)" @close="togglePreviewSize"/>
        </div>
        <!-- end -->
      <!-- end -->
      <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
<!-- modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页 -->
        <LoginAppearancePreview v-if="dataMode === 'login'" :files="files" :busy="pending"
          :editing="mode === 'code' && activeFile === loginPagePath" @edit="openLoginPage"/>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口 -->
        <ScenePartInspector v-if="showsDraft && sceneTarget && showPart && mode==='chat'" :part="sceneTarget" :row="sceneConfig.row" :problem="sceneConfig.problem" :variables="bindings.variables || []" :busy="pending || building" @close="showPart=false" @ask="askAboutPart" @apply="applyScenePart"/>
        <!-- end -->
        <!-- end -->
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <div v-if="blank && dataMode==='live' && dirty && (retainedLiveDocument || mode==='chat')" class="preview-version-hint" role="status">
          <span>{{ retainedLiveDocument ? '当前联调使用已保存版本' : '有未保存的修改' }}</span>
          <el-button link type="primary" :disabled="pending || building" @click="$refs.sourceTree.saveDraft(save)">保存并更新预览</el-button>
        </div>
        <div v-else-if="mode==='chat' && dataMode==='live' && blank && displayed && previewOutdated && !building"
             class="preview-version-hint" role="status">
          <span>当前联调画面待构建</span>
          <el-button link type="primary" :disabled="pending" @click="buildChatPreview">构建最新草稿</el-button>
        </div>
        <!-- end -->
        <div class="viewport" v-show="dataMode==='mock'">
<!-- end -->
          <iframe v-for="frame in previews" :key="frame.id" ref="frames" :data-build="frame.id" :srcdoc="frame.html"
            :class="{ staged:frame.id!==displayed?.id }" :inert="building" sandbox="allow-scripts"
            referrerpolicy="no-referrer" title="Vue 工程模拟预览"></iframe>
          <PreviewProgress v-if="building && dataMode==='mock'" label="正在构建预览" />
          <span v-else-if="!displayed" class="preview-empty">等待成功构建</span>
        </div>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端现场接入 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端空工程开发 -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
        <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <LiveSnapshot v-if="keepLivePreview" v-show="dataMode === 'live'" :key="blank ? projectId : deployment?.releaseId" :draft-revision="blank ? revision : undefined" :unsaved="blank && dirty && !retainedLiveDocument" :project-id="projectId" :deployment="deployment" :supported="initial.capabilities?.snapshot" :session-snapshot="initial.capabilities?.sessionSnapshot" :url="liveUrl" :draft="retainedLiveDocument || displayed"
          :data-status-target="'[id=' + JSON.stringify('studio-preview-' + projectId) + '] > h3'"/>
        <!-- end -->
        <!-- end -->
<!-- end -->
        <!-- end -->
        <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口 -->
        <footer v-if="mode==='code' && showsDraft" class="ide-preview-footer">
        <!-- end -->
        <!-- end -->
          <span v-if="displayed">上次成功构建 · #{{ (retainedLiveDocument || displayed).id }}</span>
          <span v-if="previewOutdated" class="build-state">待构建</span>
          <button v-if="previewOutdated" type="button" class="footer-build" :disabled="pending || building" @click="requestPreview">构建预览</button>
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口 -->
          <span v-if="retainedLiveDocument">草稿联调使用已保存的草稿</span>
          <!-- end -->
          <!-- end -->
          <button v-if="selectedFile && dataMode==='mock'" class="file-link" :title="selectedFile" @click="hideIdePreview(true); openFile(selectedFile)">{{ selectedFile.split('/').at(-1) }} ↗</button>
        </footer>
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
        <footer v-else-if="mode === 'chat' && selectedFile && selection === '出口压力' && dataMode==='mock' && displayed?.bindings.pressure?.source"><b>{{ selection || '当前文件' }}</b><span v-if="selection==='出口压力'">{{ displayed?.bindings.pressure?.source }} / {{ displayed?.bindings.pressure?.tag }}</span><button class="file-link" @click="openFile(selectedFile)">打开源码 ↗</button></footer>
        <!-- end -->
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动 -->
        <!-- modified by jinlong.feng at 2026-12-13 对话与预览交互优化 -->
        <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
        <StudioSelectionTools v-if="mode === 'chat' && selectionAnchor && selection && !picking && !locateOptions && !changeReview &&
          !pending && !building && !pictureBusy && !openQuestion && !choosingPicturePurpose &&
          !inspectorOpen && Object.hasOwn(files,selectedFile) && displayed?.files[selectedFile] === files[selectedFile]"
          :anchor="selectionAnchor" @action="useSelectionTool"/>
        <!-- end -->
        <!-- end -->
        <div v-if="locateOptions && mode==='chat'" class="locate-options" role="group" aria-label="选择预览组件实例">
          <span role="status">{{ locateOptions.hint || '选择要查看的组件' }}</span>
          <button v-for="(label, index) in locateOptions.labels" :key="index" type="button"
            @click="chooseLocation(index)">{{ index + 1 }} · {{ label }}</button>
          <button type="button" @click="locateOptions=null">{{ locateOptions.hint ? '关闭' : '取消' }}</button>
        </div>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一 -->
        <Teleport :to="editorPane || 'body'" :disabled="mode === 'chat'">
          <Transition name="inspector">
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
            <ProjectInspector v-if="inspectorOpen && blank" :models-enabled="!!initial.capabilities?.assets" ref="inspector" :bindings="bindings" :files="files" :revision="revision"
              :api="api" :save-variables="saveVariables" :maintain="maintainVariable" :save-sources="saveSources" :pending="pending"
              @binding="next => { if (!pending) { applyBindingChoice(next); closeInspector(); } }" @close="closeInspector">
              <template #models><ProjectModels :files="files" :pending="pending" :upload="uploadSceneModel"/></template>
            </ProjectInspector>
<!-- end -->
          </Transition>
        </Teleport>
        <!-- end -->
<!-- end -->
      </section>
    </div>
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端空工程开发 -->
<!-- modified by jinlong.feng at 2026-12-02 智能客户端工程变量 -->
    <!-- modified by jinlong.feng at 2026-12-02 工程变量面板交互优化 -->
    <el-dialog v-if="blank" v-model="showBindings" destroy-on-close align-center append-to-body
      title="工程变量与绑定" class="kf-project-binding-dialog" width="min(1040px, calc(100vw - 24px))">
      <template #header="{titleId}">
        <div class="binding-heading">
          <el-icon class="binding-symbol"><Connection/></el-icon>
          <h2 :id="titleId">工程变量与绑定</h2>
          <span :title="initial.name">{{initial.name}}</span>
        </div>
      </template>
      <!-- end -->
      <el-tabs v-if="showBindings" v-model="bindingTab">
        <!-- modified by jinlong.feng at 2026-12-02 工程变量维护 -->
        <el-tab-pane label="工程变量" name="variables">
          <!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
          <ProjectVariables :bindings="bindings" :files="files" :revision="revision" :api="api"
            :save="saveVariables" :maintain="maintainVariable" @manage-sources="openVariableSources"/>
          <!-- end -->
        </el-tab-pane>
        <!-- end -->
<!-- modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
        <el-tab-pane v-if="bindings.pressure && !Array.isArray(bindings.dataSources) && !Object.hasOwn(bindings,'liveAlarmSource')" label="原默认实时点" name="pressure">
          <BindingPicker v-if="bindingTab==='pressure'" kind="pressure" :bindings="bindings" :load="() => api('/binding-candidates','GET')" @confirm="applyBindingChoice" @close="showBindings=false"/>
        </el-tab-pane>
        <!-- end -->
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
        <el-tab-pane v-if="initial.capabilities?.assets" label="三维模型" name="models">
          <ProjectModels v-if="bindingTab === 'models'" :files="files" :pending="pending" :upload="uploadSceneModel"/>
        </el-tab-pane>
<!-- end -->
        <!-- end -->
      </el-tabs>
    </el-dialog>
    <!-- end -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
    <el-dialog v-else v-model="showBindings" title="数据绑定" width="min(510px,90vw)"><el-input v-model="bindingText" type="textarea" :rows="13" :readonly="!initial.capabilities?.editBindings"/><template #footer><el-button @click="showBindings=false">关闭</el-button><el-button v-if="initial.capabilities?.editBindings" type="primary" @click="confirmBindings">确认绑定</el-button></template></el-dialog>
    <!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
    <el-dialog v-model="modelPickerOpen" title="选择三维模型" width="min(600px,94vw)" append-to-body destroy-on-close>
      <!-- end -->
      <ProjectModels v-if="modelPickerOpen" picker :files="files" :preferred="selectedModel" :pending="pending" :upload="uploadSceneModel" @choose="chooseSceneModel"/>
    </el-dialog>
<!-- end -->
    <!-- end -->
<!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
<!-- modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理 -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
    <ProjectDataSources v-if="blank && showSources" :bindings="bindings" :api="api" :save="saveSources" @close="closeSources"/>
    <!-- end -->
<!-- end -->
    <!-- modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一 -->
    <!-- modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复 -->
<!-- modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口 -->
<!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
    <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
    <!-- modified by jinlong.feng at 2026-12-11 移除工作台运行授权入口 -->
    <el-dialog v-if="!publishesToCenter" v-model="showRelease" title="发布部署" width="min(490px,90vw)">
    <!-- end -->
      <p>{{ initial.name }}</p>
      <p v-if="message" role="status">{{ message }}</p>
      <template #footer>
        <el-button :disabled="pending || !release" @click="deliver('deploy')">{{ deployment ? '重新部署' : '部署' }}</el-button>
        <el-button type="primary" :disabled="pending || dirty" @click="deliver('publish')">发布当前草稿</el-button>
      </template>
    </el-dialog>
    <!-- end -->
    <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
    <StudioChangeComparison v-if="comparison" :edit="comparison.edit" :file="comparison.file"
      :target="comparison.target" :device="previewDevice" @close="comparison=null"/>
    <!-- end -->
  </section>
</template>
<!-- end -->
<style scoped src="./studio.css"></style>
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-02 工程变量面板交互优化 -->
<style>
.kf-project-binding-dialog.el-dialog { padding:0; border-radius:8px; overflow:hidden; max-height:calc(100dvh - 16px); overflow-y:auto; font-family:var(--theme-font-family),system-ui,sans-serif; }
.kf-project-binding-dialog .el-dialog__header { padding:15px 52px 12px 19px; margin:0; }
.kf-project-binding-dialog .el-dialog__headerbtn { width:42px; height:50px; }
.kf-project-binding-dialog .binding-heading { display:flex; align-items:center; gap:10px; min-width:0; height:28px; }
.kf-project-binding-dialog .binding-heading h2 { margin:0; font-size:17px; font-weight:600; color:#172b47; white-space:nowrap; }
.kf-project-binding-dialog .binding-symbol { padding:5px; box-sizing:content-box; font-size:16px; border-radius:5px; background:#eaf0ff; color:var(--el-color-primary); }
.kf-project-binding-dialog .binding-heading span { padding-left:11px; border-left:1px solid #dce2eb; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#64738a; font-size:13px; }
.kf-project-binding-dialog .el-dialog__body { padding:0; }
.kf-project-binding-dialog .el-tabs__header { margin:0; padding:0 20px; border-bottom:1px solid #dfe5ed; }
.kf-project-binding-dialog .el-tabs__nav-wrap::after { display:none; }
.kf-project-binding-dialog .el-tabs__item { height:36px; font-size:13px; }
.kf-project-binding-dialog .el-button,.kf-project-binding-dialog .el-input__wrapper,.kf-project-binding-dialog .el-select__wrapper { border-radius:4px; }
</style>
<!-- end -->
