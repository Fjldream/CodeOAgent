<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
import { requestStreamedEdit } from './streamed-edit.js';
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
import { requestsHistoryData } from '../../../dev/ai-client/src/history-edit.mjs';
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
import emptyEntry from '../../../dev/ai-client/blank/src/App.vue?raw';
// end
// end
// end
// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import { useStudioConversation } from './studio-conversation.js';
import { browserHistory, withProjectHistory } from './studio-history-store.js';
// end
import { runStudioReply } from './studio-chat-progress.js';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
// modified by jinlong.feng at 2026-12-02 预览原位最大化
import { FullScreen, CopyDocument } from '@element-plus/icons-vue';
// end
import { ElMessage, ElMessageBox } from 'element-plus';
// end
// modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
import { Connection, Document, Folder } from '@element-plus/icons-vue';
// end
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { aiClientProjectPath, aiClientRequest } from './client-api.js';
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
import PreviewProgress from './PreviewProgress.vue';
// end
import LiveSnapshot from './LiveSnapshot.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
import ClientCapabilities from './ClientCapabilities.vue';
// end
import ProjectVariables from './ProjectVariables.vue';
// end
import BindingPicker from './BindingPicker.vue';
// end

const Editor = defineAsyncComponent(() => import('./SmartClientEditor.vue'));
const props = defineProps({ initial: { type: Object, required: true } });
defineEmits(['back']);
const login = useLoginUserStore(), projectId = props.initial.projectId;
// modified by jinlong.feng at 2026-12-02 移除供水站示例入口
const draft = props.initial;
// end
const files = ref({ ...draft.files }), bindings = ref(structuredClone(JSON.parse(JSON.stringify(draft.bindings || {}))));
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
import { imageType, validSourcePath } from '../../../dev/ai-client/src/project-assets.mjs';
const modeKey = 'kf-smart-client-mode:' + JSON.stringify([login.tenantId,login.loginInfo.userId,projectId]);
function initialMode() {
  try {
    const saved = localStorage.getItem(modeKey);
    if (saved === 'code' || saved === 'chat') return saved;
  } catch { /* Browser storage may be unavailable. */ }
  return draft.defaultMode === 'code' ? 'code' : 'chat';
}
const revision = ref(draft.revision), dirty = ref(false), mode = ref(initialMode()), dataMode = ref('mock');
watch(mode, value => {
  try { localStorage.setItem(modeKey,value); } catch { /* Editing remains available. */ }
});
const previewPanel = ref();
// modified by jinlong.feng at 2026-12-02 预览原位最大化
const maximized = ref(false);
const maximizeButton = ref();
let resizingPreview = false;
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
  if (maximized.value && event.key === 'Escape' && !event.defaultPrevented) {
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
watch(mode, leaveMaximizedPreview);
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
function requestPreview() {
  interactiveBuild = sequence + 1;
  dataMode.value = 'mock';
  build();
}
function editorReady() {
  const issue = pendingDiagnostic.value;
  if (issue && editor.value && activeFile.value === issue.file) {
    editor.value.focusLine(issue.line);
    pendingDiagnostic.value = null;
  }
}

// end
const paths = Object.keys(files.value);
const defaultFile = paths.find(path => path.endsWith('/PressureCard.vue')) || paths.find(path => path.endsWith('/App.vue')) || paths[0];
const activeFile = ref(defaultFile), selectedFile = ref(defaultFile), selection = ref('');
const issues = ref([]), editor = ref(), pending = ref(false), message = ref(''), prompt = ref('');
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
const blank = props.initial.template === 2;
const selectionId = ref('');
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
onMounted(conversation.load);
// end
function clearSelection() { selection.value = ''; selectionId.value = ''; selectedFile.value = 'src/App.vue'; }
async function addComponent() {
  try {
    const {value} = await ElMessageBox.prompt('输入 src 下的 Vue、JS 或 CSS 文件路径','新建文件',{
      inputPlaceholder:'src/components/Overview.vue', confirmButtonText:'新建', cancelButtonText:'取消',
      inputValidator:path => typeof path === 'string' && path.length <= 180 &&
        validSourcePath(path) && !imageType(path) &&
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
const bindingTab = ref('variables');
// modified by jinlong.feng at 2026-12-02 工程变量维护
const sourceTree = ref(null);
async function commitVariables(write) {
  if (pending.value) throw Error('工程正在保存，请稍后重试。');
  pending.value = true;
  try {
    const {saved, variables} = await write();
    if (saved.projectId !== projectId || !saved.revision) throw Error('变量保存回执与工程不匹配。');
    sourceTree.value?.acceptSavedVariables(variables);
    bindings.value = {...bindings.value, variables};
    revision.value = saved.revision;
    release.value = null;
    build();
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
function applyBindingChoice(next) { bindings.value = next; dirty.value = true; showBindings.value = false; build(); }
// end
const staging = ref(null), displayed = ref(null), frames = ref([]), building = ref(false);
const showBindings = ref(false), showRelease = ref(false), bindingText = ref('');
const release = ref(props.initial.releases?.find(item => item.revision === revision.value));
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
const activeEdit = ref(null);
// end
const api = (action, method, data) => aiClientRequest(login.accessToken, aiClientProjectPath(projectId) + action, { method, data, signal: request.signal });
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
function openFile(path) {
  if (path === 'bindings.json') { openBindings(); return; }
  if (!Object.hasOwn(files.value,path)) return;
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  leaveMaximizedPreview();
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  if (selectedFile.value !== path) { selectedFile.value = path; selection.value = ''; selectionId.value = ''; }
  // end
  activeFile.value = path; mode.value = 'code';
}
function edit(value) {
  if (files.value[activeFile.value] === value) return;
  files.value[activeFile.value] = value; dirty.value = true;
}
function openBindings() { bindingText.value = JSON.stringify(bindings.value, null, 2); showBindings.value = true; }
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
async function verifyCandidate(candidate, signal, checkCurrent) {
  const {buildPreviewDocument} = await import('./preview-build.js');
  signal.throwIfAborted();
  checkCurrent();
  const id = ++sequence;
  clearTimeout(deadline);
  const currentBindings = JSON.parse(JSON.stringify(bindings.value));
  const result = buildPreviewDocument(candidate,id,currentBindings,undefined,true);
  if (result.issues.length) {
    issues.value = result.issues;
    throw Error(result.issues.map(issue => issue.file + ' 第 ' + issue.line + ' 行 ' + issue.message).join('\n'));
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
        files.value = candidate; dirty.value = true; displayed.value = staging.value;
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
    const result = buildPreviewDocument(candidate, id, currentBindings);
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
const previews = computed(() => [displayed.value, staging.value].filter(Boolean));
function frameEvent(event) {
  const payload = event.data;
  if (payload?.channel !== 'kf-vue-preview') return;
  // modified by jinlong.feng at 2026-12-02 预览原位最大化
  if (payload.event === 'escape' && maximized.value) {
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
    selectedFile.value = payload.data.file; selection.value = String(payload.data.label || '').slice(0,80);
    selectionId.value = payload.data.id || selection.value; return;
    // end
  }
  if (staging.value?.id !== payload.buildId) return;
  if (!['error','ready'].includes(payload.event)) return;
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  if (trialPreview?.id === payload.buildId) {
    const error = payload.event === 'error' ? Error('候选页面启动失败，原稿已保留。' + String(payload.data?.message || payload.data)) : undefined;
    trialPreview.finish(error);
    return;
  }
  // end
  clearTimeout(deadline); building.value = false;
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  if (payload.event === 'ready') {
    displayed.value = staging.value;
    if (interactiveBuild === payload.buildId && mode.value === 'code') previewPanel.value?.showPopover?.();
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
async function save() {
  await perform(async () => {
    const data = { revision: revision.value, files: { ...files.value } };
    // modified by jinlong.feng at 2026-12-02 移除供水站示例入口
    if (props.initial.capabilities?.editBindings) data.bindings = bindings.value;
    const saved = await api('', 'PUT', data);
    if (saved.projectId !== projectId || !saved.revision) throw Error('保存回执与当前工程不匹配。');
    revision.value = saved.revision;
    // end
    dirty.value = false; release.value = null;
  });
}
async function deliver(action) {
  await perform(async () => {
    if (action === 'publish') {
      release.value = await api('/publish','POST',{ revision:revision.value });
      message.value = '已发布版本 ' + release.value.releaseId;
    } else {
      const result = await api('/' + action,'POST',{ expected:deployment.value?.releaseId || null, ...(action === 'deploy' && { releaseId:release.value.releaseId }) });
      deployment.value = result; runtimeUrl.value = result.url; message.value = action === 'deploy' ? '已部署。' : '已回退。';
    }
  });
}
async function send() {
  const text = prompt.value.trim(); if (!text || pending.value) return;
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
  let file = imageType(selectedFile.value || '') ? 'src/App.vue' : selectedFile.value || activeFile.value;
  // end
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  if (!historyReady.value) return;
  const round = conversation.begin(text);
  const history = round.history;
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  const controller = new AbortController();
  const signal = controller.signal;
  activeEdit.value = controller;
  prompt.value = '';
  // end
  await perform(() => runStudioReply(turns.value, text, async (answer, step) => {
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
    const originalFiles = {...files.value};
    const originalBindings = JSON.stringify(bindings.value);
    const planWorkspace = blank && file?.endsWith('.vue') && file !== 'src/KfLocalForm.vue' &&
      (Object.keys(originalFiles).some(p=>p.endsWith('.vue') && !['src/App.vue','src/KfLocalForm.vue'].includes(p)) ||
       originalFiles['src/App.vue'] !== emptyEntry);
    // end
    if (!planWorkspace && blank && !selection.value && file === 'src/App.vue' && requestsHistoryData(text)) {
      const {historyEditTargets} = await import('./variable-usage.js');
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
      signal.throwIfAborted();
      // end
      const candidates = historyEditTargets(files.value, file, bindings.value.variables, text);
      if (candidates.length > 1) {
        answer.text = '有多张曲线符合要求，请在代码编辑中打开要修改的文件：' + candidates.join('、') + '。';
        return;
      }
      if (candidates.length === 1) file = candidates[0];
    }
    // end
    step('准备工程上下文', file);
  // end
    // modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
    const nativeChat = props.initial.capabilities?.chat;
    const sharedChat = import.meta.env.VITE_KF_AI_CLIENT_MODEL_SOURCE === 'assistant';
    if (!nativeChat && !sharedChat) {
      // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
      answer.file = file;
      answer.text = '此工程服务尚未提供 AI 改稿接口。';
      return;
      // end
    }
    const original = files.value[file], expected = revision.value;
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    if (selectionId.value && displayed.value?.files[file] !== original) throw Error('源码已变化，请重新构建并点选元素。');
    const payload = { revision:expected, message:text, file, selection:selectionId.value || selection.value, source:original, history,
      ...(blank && {paths:Object.keys(files.value)}) };
    // end
    async function checkProject() {
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
      const current = await aiClientRequest(login.accessToken,aiClientProjectPath(projectId),{signal});
      // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
      if (current.projectId !== projectId || current.revision !== expected) throw Error('工程草稿版本已变化，请重新打开后再改稿。');
      return current;
// end
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
    // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
    let attempt = 0;
    async function requestEdit(editPayload) {
      // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
      delete answer.preview;
      let streaming = false;
      function onDelta(preview) {
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
        if (preview.file) { step('生成文件改动',preview.file); streaming = true; }
        else if (!streaming) { step('接收模型回复', file); streaming = true; }
// end
        answer.preview = preview;
      }
      // end
      const viaAssistant = !nativeChat || (blank && sharedChat);
      if (viaAssistant || (planWorkspace && props.initial.capabilities?.workspaceEdit)) {
        step('核对工程草稿版本');
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
        const saved = await checkProject();
        if (planWorkspace) {
          const {workspaceOutline} = await import('./variable-usage.js');
          const outline = workspaceOutline(originalFiles);
          const overrides = Object.fromEntries(outline.filter(item=>item.file!==file && originalFiles[item.file]!==saved.files[item.file])
            .map(item=>[item.file,originalFiles[item.file]]));
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
          const {elementRange} = await import('./element-locations.js');
          editPayload = {...editPayload,range:elementRange(file,original,editPayload.selection),workspace:{outline,overrides}};
// end
        }
        // end
      }
      step(++attempt === 1 ? '等待模型回复' : '等待模型修正表单', file);
      let edit;
      if (viaAssistant) {
        const { editWithAssistant } = await import('./assistant-edit.js');
        // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        edit = await editWithAssistant({ ...editPayload, token:login.accessToken, projectId, signal, onDelta });
        // end
        // end
        step('复核工程草稿版本');
        await checkProject();
      } else {
        // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        edit = await requestStreamedEdit('/api/ai-client/' + aiClientProjectPath(projectId) + '/chat', login.accessToken, editPayload, signal, onDelta);
        // end
        // end
      }
      step('检查改稿回包');
      return edit;
    }
    // end
    const { requestVueEdit } = await import('./generated-form-check.js');
    const reply = await requestVueEdit(requestEdit, payload, { ...files.value });
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    signal.throwIfAborted();
    // end
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
    if (reply.workspaceResult && (!planWorkspace || (selectionId.value && reply.file !== file))) throw Error('回执不属于本轮改稿范围。');
    // end
    if (reply.file !== undefined && ((!reply.workspaceResult && reply.file !== file) || typeof reply.source !== 'string')) throw Error('助手回包中的文件与选中对象不匹配。');
    if (reply.file) {
      if (files.value[file] !== original || revision.value !== expected) throw Error('等待改稿时源码已变化，已保留当前编辑。');
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
      step('核对文件变更', file);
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
      function checkCurrent() {
        if (revision.value !== expected || JSON.stringify(bindings.value)!==originalBindings ||
            Object.keys(files.value).length !== Object.keys(originalFiles).length ||
            Object.keys(originalFiles).some(path=>files.value[path]!==originalFiles[path]))
          throw Error('等待改稿时工程已有修改，已保留当前编辑。');
      }
      step('构建预览文档');
      if (reply.workspaceResult && Object.keys(additions).length) {
        const {workspaceOutline} = await import('./variable-usage.js');
        const dependencies = new Map(workspaceOutline(candidate).map(item=>[item.file,item.uses]));
        const reachable = new Set(['src/App.vue']);
        for (const parent of reachable) for (const child of dependencies.get(parent) || []) reachable.add(child);
        const missing = Object.keys(additions).find(path=>!reachable.has(path));
        if (missing) throw Error('新组件未接入页面：' + missing + '。原稿已保留。');
      }
      await verifyCandidate(candidate,signal,checkCurrent);
      activeEdit.value = null;
      // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
      answer.changedFiles = Object.keys(edits);
      // end
      step('应用改稿',reply.file);
      if (reply.workspaceResult || answer.preview?.blocks?.length) {
        answer.blocks = Object.entries(edits).map(([file,code])=>({file,code}));
      }
      answer.text = reply.message;
      answer.file = reply.file;

// end
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端对话进度
    answer.text = reply.message;
    answer.file = reply.file;
  // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
  }, round), error => {
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿失败消息提示
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return;
    // end
    if (message.value === error.message) message.value = '';
    ElMessage.error(error.message || '本轮改稿未完成，请重试。');
    // end
  }).finally(() => { activeEdit.value = null; });
  // end
  // end
}
async function locate(issue) {
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  pendingDiagnostic.value = issue; openFile(issue.file); await nextTick(); editorReady();
  // end
}
async function canLeave() {
  if (pending.value) return false;
  if (!dirty.value) return true;
  try { await ElMessageBox.confirm('有未保存的修改，离开后将丢失。','离开工程',{ confirmButtonText:'离开',cancelButtonText:'继续编辑' }); return true; }
  catch { return false; }
}
function unload(event) { if (dirty.value) event.preventDefault(); }
onBeforeRouteLeave(canLeave); onBeforeRouteUpdate(canLeave);
onMounted(() => { window.addEventListener('message',frameEvent); window.addEventListener('beforeunload',unload); build(); });
// modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
onBeforeUnmount(() => { ++sequence; activeEdit.value?.abort(); request.abort(); clearTimeout(deadline); window.removeEventListener('message',frameEvent); window.removeEventListener('beforeunload',unload); });
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端右键与文件格式化 -->
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
  <section class="studio" :class="{ 'ai-mode': mode === 'chat' }" @contextmenu.capture="mode === 'code' && $event.preventDefault()">
  <!-- end -->
  <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端工作台布局 -->
    <header class="project">
      <button class="crumb" @click="$emit('back')">智能客户端</button><span>/</span>
      <b :title="initial.name">{{ initial.name }}</b>
    </header>
    <div class="toolbar">
      <el-radio-group v-model="mode" class="studio-modes" aria-label="开发模式">
        <el-radio-button value="chat">AI 开发</el-radio-button><el-radio-button value="code">代码编辑</el-radio-button>
      </el-radio-group>
      <div class="commands">
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 -->
        <el-button v-if="mode === 'code' && activeEdit" @click="activeEdit.abort()">停止改稿</el-button>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理 -->
        <el-button v-if="dirty" :loading="pending" @click="$refs.sourceTree.saveDraft(save)">保存草稿</el-button>
        <!-- end -->
        <small v-else>草稿已保存</small>
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端工程变量 -->
        <el-button :disabled="pending" @click="bindingTab='variables'; openBindings()">{{ blank ? '工程变量' : '数据绑定' }}</el-button>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单 -->
        <el-button v-if="blank && mode === 'code'" @click="bindingTab='capabilities'; openBindings()">公共能力</el-button>
        <!-- end -->
        <button v-if="mode === 'code'" class="preview-trigger" type="button"
          :popovertarget="'studio-preview-' + projectId">查看预览</button>
        <el-button type="primary" :loading="building" @click="requestPreview">构建预览</el-button>
        <el-button @click="showRelease=true">发布</el-button>
      </div>
    </div>
    <!-- end -->
    <p v-if="message" class="notice" role="status">{{ message }}</p>
    <div class="panes" :class="{ coding:mode==='code' }">
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
      <section v-if="mode==='chat'" class="chat studio-chat">
        <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
        <h3>开发对话<button type="button" class="new-topic" :disabled="!historyReady || !turns.length || turns.at(-1)?.role === 'topic'" @click="conversation.startTopic">开始新话题</button></h3>
        <div v-if="unsavedHistory" class="history-status" role="status">对话历史保存失败 <button @click="conversation.flush">重试</button></div>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
        <StudioChatHistory :turns="turns" :load-history="conversation.load" :earlier="!!earlierHistory" :loading="historyLoading" :load-error="historyError" @open-source="openFile"
          :empty-text="blank ? '可以先讨论页面，也可以直接描述要生成的画面。' : '点选预览中的组件，可以查看源码或描述要调整的地方。'" />
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 -->
        <AssistantComposer v-model="prompt" label="页面修改要求" :can-send="historyReady && !!prompt.trim() && !pending"
          :cancelable="!!activeEdit" cancel-label="停止" @cancel="activeEdit?.abort()"
          :placeholder="blank && !selection ? '描述要生成的页面，或先讨论需求…' : '描述要修改的地方…'"
          @send="send">
          <!-- modified by jinlong.feng at 2026-12-02 智能客户端对话进度 -->
          <template #status><small v-if="pending && !activeEdit && !turns.some(turn => turn.status === 'active')" role="status">正在处理…</small></template>
          <!-- end -->
          <template #selection>
            <div v-if="selection && selectedFile && Object.hasOwn(files, selectedFile)" class="selection-context" role="group" aria-label="当前选中的预览组件">
              <span :title="selection">{{ selection }}</span><span aria-hidden="true">·</span>
              <button class="selection-file" type="button" :title="selectedFile" @click="openFile(selectedFile)">{{ selectedFile.split('/').at(-1) }}</button>
              <button class="selection-clear" type="button" aria-label="取消选区" title="取消选区" @click="clearSelection(); if (!Object.hasOwn(files, selectedFile)) selectedFile = activeFile || Object.keys(files).find(path => path.endsWith('.vue')) || 'src/main.js'">×</button>
            </div>
          </template>
        </AssistantComposer>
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
      <StudioFileTree ref="sourceTree" :files="files"
        :draft-dirty="dirty" :initial-draft="draft" @draft-status="dirty = $event"
        :can-organize="initial.capabilities?.sourceTree" :initial-folders="initial.folders"
        :revision="revision" :project-id="projectId"
        :api="api" :perform="perform" :bindings="bindings"
        @saved="version => { revision = version; dirty = false; release = null; }"
        @structure="change => {
          const remap = path => Object.hasOwn(change.moved,path) ? change.moved[path] : path;
          activeFile = editor ? editor.remapPaths(change.moved) : remap(activeFile);
          if (selectedFile !== remap(selectedFile)) { selection = ''; selectionId = ''; }
          selectedFile = remap(selectedFile) || activeFile || Object.keys(change.files).find(path => path.endsWith('.vue')) || 'src/main.js';
          for (const turn of turns) { if (turn.file) turn.file = remap(turn.file); }
          issues = []; files = change.files; dirty = true;
        }"
        :allow-import="blank && initial.capabilities?.assets" @import="batch => {files = {...files,...batch}; dirty = true; openFile(Object.keys(batch)[0])}" :can-create="blank" :pending="pending"/>
      <!-- end -->
      <!-- end -->
      <section v-show="mode==='code'" class="source">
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

        </section>
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端工作台布局 -->
      <!-- modified by jinlong.feng at 2026-12-02 预览原位最大化 -->
      <section ref="previewPanel" class="preview" :class="{'preview-maximized': maximized}" :id="'studio-preview-' + projectId" :popover="mode === 'code' || maximized ? 'manual' : null"
        @toggle="event => { if (event.newState === 'closed' && !event.currentTarget.matches(':popover-open')) maximized = false; }"
        :role="mode === 'code' || maximized ? 'dialog' : 'region'" aria-label="运行预览">
        <h3>
          <StudioPreviewGrip v-if="mode === 'code'" :maximized="maximized" /><span v-else>运行预览</span>
          <el-radio-group v-model="dataMode" size="small" aria-label="预览数据来源">
            <el-radio-button value="mock">模拟数据</el-radio-button><el-radio-button value="live">真实 KF</el-radio-button>
          </el-radio-group>
          <span v-if="maximized" class="preview-project">{{ initial.name }}</span>
          <button ref="maximizeButton" type="button" class="preview-size" :aria-label="maximized ? '还原预览' : '最大化预览'"
            :title="maximized ? '还原预览（Esc）' : '最大化预览'" @click="togglePreviewSize">
            <el-icon><CopyDocument v-if="maximized"/><FullScreen v-else/></el-icon>
          </button>
          <button v-if="mode === 'code' && !maximized" type="button" class="preview-close" aria-label="收起预览"
            :popovertarget="'studio-preview-' + projectId" popovertargetaction="hide">×</button>
        </h3>
      <!-- end -->
      <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
        <small v-if="mode==='code' && displayed && dataMode==='mock'" class="path">上次成功预览 · #{{ displayed.id }}</small>
        <div class="viewport" v-show="dataMode==='mock'">
          <iframe v-for="frame in previews" :key="frame.id" ref="frames" :data-build="frame.id" :srcdoc="frame.html"
            :class="{ staged:frame.id!==displayed?.id }" :inert="building" sandbox="allow-scripts"
            referrerpolicy="no-referrer" title="Vue 工程模拟预览"></iframe>
          <PreviewProgress v-if="building && dataMode==='mock'" label="正在构建预览" />
          <span v-else-if="!displayed" class="preview-empty">等待成功构建</span>
        </div>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端现场接入 -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端空工程开发 -->
        <LiveSnapshot v-if="dataMode==='live'" :key="blank ? revision : deployment?.releaseId" :draft-revision="blank ? revision : undefined" :unsaved="blank && dirty" :project-id="projectId" :deployment="deployment" :supported="initial.capabilities?.snapshot" :session-snapshot="initial.capabilities?.sessionSnapshot" :url="liveUrl" :draft="displayed"/>
        <!-- end -->
        <!-- end -->
        <footer v-if="selectedFile && dataMode==='mock'"><b>{{ selection || '当前文件' }}</b><span v-if="selection==='出口压力'">{{ displayed?.bindings.pressure?.source }} / {{ displayed?.bindings.pressure?.tag }}</span><button class="file-link" @click="openFile(selectedFile)">打开源码 ↗</button></footer>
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
          <ProjectVariables :bindings="bindings" :files="files" :revision="revision" :api="api"
            :save="saveVariables" :maintain="maintainVariable"/>
        </el-tab-pane>
        <!-- end -->
        <el-tab-pane v-for="tab in [{name:'alarm',label:'报警来源'},{name:'pressure',label:'默认实时点'}]" :key="tab.name" :label="tab.label" :name="tab.name">
          <BindingPicker v-if="bindingTab===tab.name" :kind="tab.name" :bindings="bindings" :load="() => api('/binding-candidates','GET')" @confirm="applyBindingChoice" @close="showBindings=false"/>
        </el-tab-pane>
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单 -->
        <el-tab-pane label="KF 公共能力" name="capabilities">
          <ClientCapabilities v-if="bindingTab === 'capabilities'" :bindings="bindings"
            :file="activeFile || defaultFile" @configure="tab => bindingTab = tab"/>
        </el-tab-pane>
        <!-- end -->
      </el-tabs>
    </el-dialog>
    <!-- end -->
    <el-dialog v-else v-model="showBindings" title="数据绑定" width="min(510px,90vw)"><el-input v-model="bindingText" type="textarea" :rows="13" :readonly="!initial.capabilities?.editBindings"/><template #footer><el-button @click="showBindings=false">关闭</el-button><el-button v-if="initial.capabilities?.editBindings" type="primary" @click="confirmBindings">确认绑定</el-button></template></el-dialog>
    <!-- end -->
    <el-dialog v-model="showRelease" title="发布部署" width="min(490px,90vw)"><p>工程　{{initial.name}}</p><p>草稿版本　{{revision}}</p><p>发布版本　{{release?.releaseId || '尚未发布'}}</p><p>运行版本　{{deployment?.releaseId || '尚未部署'}}</p><p v-if="message" role="status">{{message}}</p><template #footer><el-button :disabled="pending || !deployment?.previous" @click="deliver('rollback')">回退</el-button><el-button :disabled="pending || dirty || !release" @click="deliver('deploy')">部署</el-button><el-button type="primary" :disabled="pending || dirty" @click="deliver('publish')">发布当前草稿</el-button></template></el-dialog>
  </section>
</template>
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
