<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
// modified by jinlong.feng at 2026-12-02 智能客户端对话进度
// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
import { requestStreamedEdit } from './streamed-edit.js';
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿

// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// end
// end
// end
// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import { useStudioConversation } from './studio-conversation.js';
import { browserHistory, withProjectHistory } from './studio-history-store.js';
// end
// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
import { attemptEvidence, canResumeTurn, liveStudioPhase, runStudioReply } from './studio-chat-progress.js';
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
import {useReferencePicture} from './use-reference-picture.js';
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
import { Setting, Aim, Box } from '@element-plus/icons-vue';
// end
import ProjectDataSources from './ProjectDataSources.vue';
// end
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
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { isModel, modelSummary } from '../../../dev/ai-client/src/glb-model.mjs';
import { assetType, validSourcePath } from '../../../dev/ai-client/src/project-assets.mjs';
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
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
const unsavedEditRound = ref(null);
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
  nextTick(() => inspectorButton.value?.$el?.focus({preventScroll:true}));
}
function toggleInspector() {
  if (inspectorOpen.value) inspector.value?.close();
  else inspectorOpen.value = true;
}
function visibleFrame() {
  return previewPanel.value?.querySelector(dataMode.value === 'mock' ? '.viewport iframe:not(.staged)' : '.live-canvas iframe');
}
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
async function conversationPreview() {
  const frame = visibleFrame();
  const mode = dataMode.value === 'mock' ? '模拟数据' : '真实 KF';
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
function selectTool() {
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
  previewCommand('pick',{enabled:mode.value === 'chat' ? false : null});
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
  // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  if (inspectorOpen.value && mode.value === 'chat') return;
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
import {projectPageLayout,mountedVueFiles} from './variable-usage.js';
import {applicationModule} from '../../../dev/ai-client/src/project-assets.mjs';
// end
const pageLayout = computed(() => projectPageLayout(files.value));
const paths = Object.keys(files.value);
const defaultFile = pageLayout.value.home !== pageLayout.value.entry ? pageLayout.value.home :
  paths.find(path => path.endsWith('/PressureCard.vue')) || (files.value[pageLayout.value.entry] && pageLayout.value.entry) || paths[0];
// end
const activeFile = ref(defaultFile), selectedFile = ref(defaultFile), selection = ref('');
const issues = ref([]), editor = ref(), pending = ref(false), message = ref(''), prompt = ref('');
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
const blank = props.initial.template === 2;
const selectionId = ref('');
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
const selectedInstance = ref(null);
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
import ConversationModelPicker from '@/components/ConversationModelPicker.vue';
import {useConversationModel} from '@/components/useConversationModel.js';
const modelScope = () => 'studio/'+projectId+'/'+(turns.value.at(-1)?.topicId || 'initial');
const modelChoice = useConversationModel(()=>login.accessToken,modelScope);
// end
// end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
function clearSelection() { selection.value = ''; selectionId.value = ''; selectedInstance.value = null; selectedFile.value = pageLayout.value.home; }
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
  const paths = Object.keys(files.value);
  return paths.length !== Object.keys(built).length || paths.some(path => files.value[path] !== built[path]);
});
const previewOutdated = computed(() => needsBuild.value || sourceNeedsBuild.value);
// A live IDE preview can keep reading the saved version while the editor contains newer code.
const savedLivePreview = ref(null);
watch([mode, dataMode, displayed, dirty, revision], () => {
  if (dataMode.value !== 'live' || (mode.value !== 'code' && !dirty.value)) savedLivePreview.value = null;
  else if (!dirty.value && displayed.value)
    savedLivePreview.value = {revision:revision.value, document:displayed.value};
});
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
const activeEdit = ref(null);
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
const canDetach = ref(false);
// end
// end
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
const api = (action, method, data) => aiClientRequest(login.accessToken, aiClientProjectPath(projectId) + action, { method, data, signal: request.signal });
const pictureInput = ref(null);
const reference = useReferencePicture(api);
const {picture:attachedPicture,busy:pictureBusy,viewer:pictureViewer,dragging:draggingPicture} = reference;
function choosePicture(event) {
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
  openFile(paths[0]);
}
// end
function openFile(path) {
  if (path === 'bindings.json') { openBindings(); return; }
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
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
  if (event.source === visibleFrame()?.contentWindow && mode.value === 'chat') {
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    if (payload.event === 'scene-part') {pickScenePart(payload.data);return;}
// end
    if (payload.event === 'ready') previewCommand('pick',{enabled:picking.value});
    if (payload.event === 'escape' && inspectorOpen.value) { inspector.value?.close(); return; }
    if (payload.event === 'locations') {
      const data = payload.data;
      if (!Array.isArray(data?.labels)) return;
      if (!data.labels.length) ElMessage.info('当前画面没有渲染该文件对应的组件。');
      else locateOptions.value = data;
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
    const error = payload.event === 'error' ? Error('候选页面启动失败，原稿已保留。' + String(payload.data?.message || payload.data)) : undefined;
    trialPreview.finish(error);
    return;
  }
  // end
  clearTimeout(deadline); building.value = false;
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  if (payload.event === 'ready') {
    displayed.value = staging.value;
    nextTick(() => previewCommand('pick',{enabled:mode.value==='chat' ? picking.value : null}));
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
async function save() {
  await perform(async () => {
    const data = { revision: revision.value, files: { ...files.value } };
    // modified by jinlong.feng at 2026-12-02 移除供水站示例入口
    if (props.initial.capabilities?.editBindings) data.bindings = bindings.value;
    const saved = await api('', 'PUT', data);
    if (saved.projectId !== projectId || !saved.revision) throw Error('保存回执与当前工程不匹配。');
    revision.value = saved.revision;
    // end
    dirty.value = false;
  });
}
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
const runtimeReaders = ref([...(draft.runtimeUsers ?? [])]);
const setpointEnabled = ref(Boolean(draft.setpointAccess));
const savedSetpointPolicy = ref(draft.setpointAccess);
const dutyOperators = ref([...(draft.setpointAccess?.operators || [])]);
// modified by jinlong.feng at 2026-12-11 岗位报警确认授权
const setpointRef = ref(draft.setpointAccess?.point?.ref || '');
const alarmRef = ref(draft.setpointAccess?.alarmSource?.ref || '');
const runtimeAlarmOptions = computed(()=> (bindings.value.dataSources || []).filter(row=>row.liveAlarm?.ref));
// end
const runtimePointOptions = computed(() => (bindings.value.variables || []).filter(point =>
  /^(2|3|4|6|int|short|long|float|double|number|整数|数字|浮点数)$/i.test(point.type) &&
  bindings.value.dataSources?.some(row=>row.appId===point.appId && row.point?.ref===point.sourceId)));

// end
const directoryUsers = ref([]);
// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
async function openRuntimeAccess() {
  // end
  showRelease.value = true;
  if (draft.lifecycle !== 'native' || !draft.canManageRuntime) return;
  try {
    const { getUserListServer } = await import('@/api/allRequest/userManagerApi.js');
    const result = await getUserListServer();
    if (!Array.isArray(result?.data)) throw Error('无法读取 KF 用户清单。');
    directoryUsers.value = result.data;
  } catch (error) { message.value = error.message; }
}
async function saveRuntimeReaders() {
  await perform(async () => {
    // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
    const policy = setpointEnabled.value ? {
      // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
      operators:dutyOperators.value.filter(id=>runtimeReaders.value.includes(id)),ref:setpointRef.value,alarmRef:alarmRef.value,
      // end
    } : undefined;
    const saved = await api('/runtime-access', 'PUT', {revision:revision.value,userIds:runtimeReaders.value,setpointAccess:policy});
    savedSetpointPolicy.value = saved.setpointAccess;
    dutyOperators.value = [...(saved.setpointAccess?.operators || [])];
    // end
    revision.value = saved.revision;
    // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
    message.value = '运行授权已保存，发布并部署后生效。';
    // end
  });
}
// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
const publishThroughGateway = () => publishClientProject(login.accessToken, projectId, revision.value, request.signal);
// end
// end
async function deliver(action) {
  await perform(async () => {
    if (action === 'publish') {
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      release.value = draft.lifecycle === 'native' ? await publishThroughGateway() : await api('/publish','POST',{ revision:revision.value });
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
const openQuestion = computed(() => {
  const turn=turns.value.at(-1);
  return turn?.role==='assistant' && ['completed','failed','interrupted'].includes(turn.status) && Array.isArray(turn.clarification?.options) ? turn.clarification : undefined;
});

// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
async function send(option, resume) {
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  if (resume && (pending.value || !canResumeTurn(turns.value.findLast(turn => turn.resume === resume),turns.value))) return;
  // end
  if (resume && resume.revision !== revision.value) { ElMessage.warning('草稿已变化，请重新核对修改范围。'); return; }
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  const pendingQuestion = openQuestion.value;
  if (option && pendingQuestion && pendingQuestion.revision !== revision.value) {
    ElMessage.warning('工程草稿已变化，请按当前页面重新描述需求。');
    return;
  }
  const question = !resume && pendingQuestion?.revision === revision.value ? pendingQuestion : undefined;
  // end
// end
  const picked=question?.options.find(item=>item===option);
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  const withPicture = !resume && !picked && !!attachedPicture.value;
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  const text=resume ? (resume.taskId ? '接回任务' : '继续修正') : picked ? [picked.label,picked.detail].filter(Boolean).join(' · ') : prompt.value.trim() || (withPicture ? (selection.value ? '参照这张图修改选中的区域。' : '按这张参考图生成可编辑的 Vue 页面。') : '');
  // end
  if (pictureBusy.value) return;
// end
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  if (!text || pending.value) return;
  if (!modelChoice.ready.value) { ElMessage.info('正在读取对话模型，请稍后发送。');return; }
  if (modelChoice.unavailable.value) { ElMessage.warning(modelChoice.error.value);return; }
  const chosen = resume?.modelSelection || modelChoice.selection.value;
  if (modelChoice.managed.value && !chosen) { ElMessage.warning('请选择可用的模型。');return; }
  const chosenRow = modelChoice.models.value.find(row=>row.id===chosen?.id);
  if (chosen && (!chosenRow || chosenRow.version!==chosen.version)) {
    ElMessage.warning('本轮模型已停用或配置已更新，请重新选择后发起新一轮。');return;
  }
  if (chosenRow && !chosenRow.image && (withPicture || question?.referenceId || resume?.referenceId)) {
    ElMessage.warning('所选模型不支持图片，请更换模型或移除参考图。');return;
  }
  // end
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  const modelPath = resume ? resume.conversation?.modelPath : selectedModel.value || question?.modelPath;
  const goal=resume?.goal || question?.goal || text;
// end
  const editSelection=resume ? resume.selection : question ? question.selection : selectionId.value || selection.value;
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const editInstance = resume ? resume.selectedInstance : question ? question.selectedInstance : selectedInstance.value;
  // end
  let decisions=resume?.decisions || [];
  if (question && question.revision===revision.value) {
    decisions=question.decisions.filter(d=>d.kind!==question.kind || d.key!==question.key);
    decisions.push({kind:question.kind,key:question.key,answer:picked ? picked.value : text,picked:!!picked});
  }
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
// modified by jinlong.feng at 2026-12-03 智能客户端首页工程骨架
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
  const selectedPart = sceneTarget.value && {...sceneTarget.value,fields:sceneConfig.value.row?.fields || []};
  let file = resume?.file || question?.file || selectedPart?.file || (assetType(selectedFile.value || '') ? pageLayout.value.home : selectedFile.value || activeFile.value);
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
  if (withPicture) {
    try { attachment = await reference.upload(); }
    catch (error) { ElMessage.error(error.message || '参考图上传失败，请重试。'); return; }
    attachedPicture.value = null;
  }
  const referenceId = resume?.referenceId || attachment?.id || question?.referenceId;
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  const userText = modelPath && !resume ? text + '\n已选三维模型：' + modelPath : text;
  const round = conversation.begin(userText, attachment);
// end
  if (!resume) selectedModel.value = '';
// end
// end
  const history = resume?.history || round.history;
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  const controller = new AbortController();
  const signal = controller.signal;
  activeEdit.value = controller;
  if (!resume) prompt.value = '';
  // end
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  await perform(() => runStudioReply(turns.value, userText, async (answer, step) => {
// end
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
    // modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
    if (question) answer.clarification=question;
    // end
    // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
    step('准备工程上下文', file);
    // end
    const originalFiles = {...files.value};
    const originalBindings = JSON.stringify(bindings.value);
    // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
    // modified by jinlong.feng at 2026-12-03 智能客户端多页工程
    const planWorkspace = blank && (file?.endsWith('.vue') || applicationModule(file)) && file !== 'src/KfLocalForm.vue' &&
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      (modelChoice.managed.value || props.initial.capabilities?.workspaceEdit || import.meta.env.VITE_KF_AI_CLIENT_MODEL_SOURCE === 'assistant');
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
    const original = files.value[file], expected = revision.value;
    if (typeof original !== 'string') throw Error('原问题指向的文件已变更，请重新打开目标文件。');
    if (editSelection && displayed.value?.files[file] !== original) throw Error('源码已变化，请重新构建并点选元素。');
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
    const turnContext = resume ? resume.conversation : {topic:round.meta.topicId,text,...(modelPath && {modelPath}),...await conversationPreview()};
// end
// end
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    if (!resume && turnContext) turnContext.sceneSelection = selectedPart || undefined;
// end
    const payload = {revision:expected,message:goal,file,selection:editSelection,source:original,history,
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
    async function checkProject() {
      // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      const current = await aiClientRequest(login.accessToken,aiClientProjectPath(projectId)+'?view=source',{signal});
// end
      // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
      // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
      if (current.projectId !== projectId || current.revision !== expected) throw Error('工程草稿已变化，请重新打开后再改稿。');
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
        // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
        if (error.attempts?.length) answer.failedAttempts = error.attempts;
        // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
        if (answer.resume?.review && editPayload.repairFile) {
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
          answer.resume = {goal,file,revision:expected,selection:editSelection,selectedInstance:editInstance,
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
      function showPhase(label, target) {
        if (phase === label && phaseFile === target) return;
        phase = label;
        phaseFile = target;
        step(label, target);
      }
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      function persistProgress() {
        if (answer.resume?.taskId) void round.snapshot({...answer,preview:undefined,planDraft:undefined});
      }
      // end
      function onDelta(preview) {
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
        if (signal.aborted) return;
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
          persistProgress();
          return;
        }
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿计划与状态反馈
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
        if (preview.activity === 'edit-announcement') {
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
        if (preview.file) {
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
          showPhase(preview.operation ? preview.progress || action + target : '等待模型回复', streamFile);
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
          if (dialoguePhase) { showPhase(dialoguePhase); return; }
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
      if (editPayload.conversation || viaAssistant || (planWorkspace && (modelChoice.managed.value || props.initial.capabilities?.workspaceEdit))) {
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
          const outline = workspaceOutline(workingFiles,styleFiles);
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
          editPayload = {...editPayload,range:elementRange(editPayload.file,editPayload.source,editPayload.selection),workspace:{outline,overrides,...(decisions.length && !editPayload.repairFile ? {decisions} : {}),...(editPayload.repairFile && {repairFile:editPayload.repairFile})}};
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
            if (resume?.checkpoint && !attempt) editPayload.workspace.checkpoint = resume.checkpoint.id;
            // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
            if (!attempt) {
              const taskId = resume?.taskId || round.meta.roundId.split('-')[1];
              editPayload.workspace.taskId = taskId;
              answer.taskId = taskId;
              // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
              answer.resume = {taskId,goal,file,revision:expected,selection:editSelection,history:editPayload.history,
            ...(chosen && {modelSelection:chosen}),
              // end
                // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
                decisions,referenceId,...(turnContext && {conversation:turnContext}),...(resume?.checkpoint && {checkpoint:resume.checkpoint})};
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
      let edit;
      if (viaAssistant) {
        const { editWithAssistant } = await import('./assistant-edit.js');
        // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        edit = await editWithAssistant({ ...editPayload, token:login.accessToken, projectId, signal, onDelta });
        // end
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
        // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
        if (edit.file || !edit.dialogueReply) step('复核工程草稿');
        // end
        // end
        await checkProject();
      } else {
        // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
        // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
        edit = await requestStreamedEdit('/api/ai-client/' + aiClientProjectPath(projectId) + '/chat', login.accessToken, editPayload, signal, onDelta);
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        if (edit.selectedDataEdit) {
          const {checkSelectedDataReceipt} = await import('./selected-edit-receipt.js');
          checkSelectedDataReceipt(editPayload,edit);
        }
        // end
        // end
        // end
      }
      // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
      if (edit.file || !edit.dialogueReply) step('检查改稿回包');
      // end
      return edit;
    }
    // end
    const { requestVueEdit } = await import('./generated-form-check.js');
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    const reply = await requestVueEdit(requestEdit, payload, { ...files.value });
    if (chosen) answer.modelSelection = reply.modelSelection || chosen;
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
      answer.clarification={...(modelPath && {modelPath}),kind,key,options,goal,file,revision:expected,selection:editSelection,decisions,...(referenceId && {referenceId})};
// end
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (editInstance) answer.clarification.selectedInstance = {...editInstance};
      // end
// end
    }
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
      function checkCurrent() {
        if (revision.value !== expected || JSON.stringify(bindings.value)!==originalBindings ||
            Object.keys(files.value).length !== Object.keys(originalFiles).length ||
            Object.keys(originalFiles).some(path=>files.value[path]!==originalFiles[path]))
          throw Error('等待改稿时工程已有修改，已保留当前编辑。');
      }
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      if (answer.resume?.taskId && reply.workspaceResult) answer.resume.review = true;
      // end
      step('构建预览文档');
      if (reply.workspaceResult && Object.keys(additions).length) {
// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
        const reachable = mountedVueFiles(candidate,'src/main.js');
        // end
        const missing = Object.keys(additions).find(path=>!reachable.has(path));
        if (missing) throw Error('新组件未接入页面：' + missing + '。原稿已保留。');
      }
      // modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
      if (reply.workspaceResult) {
        // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
        step('校验第 1 版候选画面');
// end
        // end
        const {reviewDelivery} = await import('./delivery-review.js');
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        const review = () => reviewDelivery(candidate,Object.keys(edits),bindings.value,reply.review || [],signal,originalFiles,
          reply.selectedDataEdit ? editInstance : undefined);
        // end
        let report = await review();
        const describe = item => item.file + '：' + item.message;
        if (report.findings.length) {
          const targets = [...new Set(report.findings.map(item=>item.file))];
// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
          if (targets.some(target=>!Object.hasOwn(edits,target)) || editSelection && targets.some(target=>target!==file)) {
// end
            throw Error(report.findings.map(describe).join('\n') + ' 请核对后再改稿。');
          }
          for (const target of targets) {
            checkCurrent();
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
            const feedback = report.findings.filter(item=>item.file===target).map(describe).join('\n');
            step('第 1 版候选画面退回修订',feedback,'failed');
// end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
            // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
            // The candidate may have added a guarded v-if branch before the old leaf.
            // Reapply a selected data edit to the original host and key, including the chosen variable.
            const repair = reply.selectedDataEdit ? {...payload,
              history:[...payload.history.slice(-5),{role:'assistant',text:'上次候选稿的交付检查未通过。请按原选区和原需求修正。\n'+feedback}]} :
              {...payload,paths:Object.keys(candidate),file:target,repairFile:target,source:candidate[target],
                message:'只修正本文件的交付检查问题，保留其余功能、查询区间与绑定。\n'+feedback};
            // end
// end
            // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
            const repairFiles = reply.selectedDataEdit ? originalFiles : candidate;
            const fix = await requestVueEdit(data=>requestEdit(data,repairFiles),repair,repairFiles);
            if (reply.selectedDataEdit && !fix.selectedDataEdit) throw Error(feedback+' 选区修正未通过核对，原稿已保留。');
            // end
            if (fix.file!==target || typeof fix.source!=='string' || Object.keys(fix.files || {}).length ||
                Object.keys(fix.updated || {}).some(path=>path!==target)) throw Error(feedback+' 原稿已保留。');
            edits[target] = candidate[target] = fix.source;
          }
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
          step('校验第 2 版候选画面');
// end
          report = await review();
// end
          if (report.findings.length) throw Error(report.findings.map(describe).join('\n')+' 原稿已保留。');
        }
        checkCurrent();
        if (report.notes.length) step(report.notes.join('；'));
      }
      // end
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
// modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示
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
      step('验证候选画面可以运行');
      await verifyCandidate(candidate,signal,checkCurrent);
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
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
      answer.previewHint = previewHint;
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
      answer.text = resultText;
      answer.file = reply.file;
      ElMessage.success('改稿完成，预览已更新。');
      return;
      // end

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
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    if (!prompt.value && !resume) prompt.value=text;
    if (originalPicture && !attachedPicture.value) attachedPicture.value=originalPicture;
    if (message.value === error.message) message.value = '';
    // end
    ElMessage.error(error.message || '本轮改稿未完成，请重试。');
    // end
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  }).finally(() => { activeEdit.value = null; canDetach.value = false; });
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
  try { await ElMessageBox.confirm('有未保存的修改，离开后将丢失。','离开工程',{ confirmButtonText:'离开',cancelButtonText:'继续编辑' }); return true; }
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
      <button class="crumb" @click="$emit('back')">智能客户端</button><span>/</span>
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
        <el-button v-if="dirty" :loading="pending" @click="$refs.sourceTree.saveDraft(save)">保存草稿</el-button>
        <!-- end -->
        <small v-else>草稿已保存</small>
        <!-- modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一 -->
        <el-button v-if="blank" ref="inspectorButton" :icon="Setting" :aria-expanded="inspectorOpen" @click="toggleInspector">工程配置</el-button>
        <el-button v-else :disabled="pending" @click="openBindings">数据绑定</el-button>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一 -->
        <el-button v-if="draft.lifecycle === 'native' && draft.canManageRuntime" :disabled="pending" @click="openRuntimeAccess">运行授权</el-button>
        <!-- modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一 -->
        <el-button type="primary"
          :disabled="pending || (draft.lifecycle === 'native' && dirty)"
          :title="dirty && draft.lifecycle === 'native' ? '请先保存工程草稿' : undefined"
          @click="draft.lifecycle === 'native' ? deliver('publish') : showRelease=true">
          <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>
          </svg>发布
        </el-button>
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
    <div class="panes" :class="{ coding:mode==='code' }">
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端共用助手对话组件 -->
      <section v-if="mode==='chat'" class="chat studio-chat">
        <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
        <h3>
          <span class="pane-title"><i-ep-chat-square aria-hidden="true"/>开发对话</span>
          <button type="button" class="new-topic" :disabled="!historyReady || !turns.length || turns.at(-1)?.role === 'topic'" @click="conversation.startTopic">
            <i-ep-plus aria-hidden="true"/>开始新话题
          </button>
        </h3>
        <!-- end -->
        <div v-if="unsavedHistory" class="history-status" role="status">对话历史保存失败 <button @click="conversation.flush">重试</button></div>
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 -->
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端改稿完成提示 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
        <StudioChatHistory @continue-repair="send(undefined,$event)" @open-picture="reference.open" :turns="turns" :unsaved-edit-round="dirty ? unsavedEditRound : null" :busy="!!pending" @choose="send" @locate-file="locateFile" :load-history="conversation.load" :earlier="!!earlierHistory" :loading="historyLoading" :load-error="historyError" @open-source="openFile"
          :empty-text="blank ? '可以先讨论页面，也可以直接描述要生成的画面。' : '点选预览中的组件，可以查看源码或描述要调整的地方。'" />
<!-- end -->
        <!-- end -->
<!-- end -->
        <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端交互澄清 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
        <AssistantComposer v-model="prompt" label="页面修改要求" :can-send="historyReady && modelChoice.ready.value && (!!prompt.trim() || !!attachedPicture) && !pending && !pictureBusy"
          :cancelable="!!activeEdit" cancel-label="停止" @cancel="activeEdit?.abort()"
          :placeholder="openQuestion ? '选择一个选项，或输入你的回答…' : blank && !selection ? '描述要生成的页面，或先讨论需求…' : '描述要修改的地方…'"
          @paste="!pending && reference.paste($event)" @dragenter="pictureDrag($event,'enter')" @dragleave="pictureDrag($event,'leave')"
          @dragover="pictureDrag($event,'over')" @drop="pictureDrag($event,'drop')" :class="{'picture-drag':draggingPicture}" @send="send">
          <template #tools>
            <input ref="pictureInput" type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="选择参考图文件" @change="choosePicture">
            <button class="picture-upload" type="button" :disabled="pending || pictureBusy" :aria-label="attachedPicture ? '更换参考图' : '添加参考图'"
              title="选择参考图，也可粘贴或拖入" @click="pictureInput.click()"><Picture/>{{ pictureBusy ? '正在处理…' : attachedPicture ? '更换图片' : '参考图' }}</button>
            <!-- modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景 -->
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
            <button v-if="blank && initial.capabilities?.assets" class="picture-upload" type="button" :disabled="!!pending"
              @click="modelPickerOpen = true"><i-ep-box/>选择模型</button>
<!-- end -->
            <ConversationModelPicker :state="modelChoice" :disabled="!!pending || !!activeEdit" :image="!!attachedPicture"/>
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
            <div v-if="selection && selectedFile && Object.hasOwn(files, selectedFile)" class="selection-context" role="group" aria-label="当前选中的预览组件">
              <span :title="selection">{{ selection }}</span><span aria-hidden="true">·</span>
              <button class="selection-file" type="button" :title="selectedFile" @click="openFile(selectedFile)">{{ selectedFile.split('/').at(-1) }}</button>
              <button class="selection-clear" type="button" aria-label="取消选区" title="取消选区" @click="clearSelection(); if (!Object.hasOwn(files, selectedFile)) selectedFile = activeFile || Object.keys(files).find(path => path.endsWith('.vue')) || 'src/main.js'">×</button>
            </div>
          </template>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端整页参考图 -->
        </AssistantComposer>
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
      <StudioFileTree ref="sourceTree" :files="files"
        :draft-dirty="dirty" :initial-draft="draft" @draft-status="dirty = $event"
        :can-organize="initial.capabilities?.sourceTree" :initial-folders="initial.folders"
        :revision="revision" :project-id="projectId"
        :api="api" :perform="perform" :bindings="bindings"
        @saved="version => { revision = version; dirty = false; release = null; }"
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
      <section ref="previewPanel" class="preview" :class="{'preview-maximized': maximized, 'preview-minimized':previewMinimized}" :inert="previewMinimized" :aria-hidden="previewMinimized || undefined" :id="'studio-preview-' + projectId" :popover="mode === 'code' || maximized ? 'manual' : null"
        @toggle="previewToggled"
        :role="mode === 'code' || maximized ? 'dialog' : 'region'" aria-label="运行预览">
<!-- end -->
        <h3>
          <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <StudioPreviewGrip v-if="mode === 'code'" :maximized="maximized" :project="initial.name" @dismiss="hideIdePreview()" />
<!-- end -->
          <span v-else class="pane-title">
            <svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.8v16.4a.8.8 0 0 0 1.2.7l13-8.2a.8.8 0 0 0 0-1.4l-13-8.2a.8.8 0 0 0-1.2.7Z"/></svg>运行预览
          </span>
          <!-- end -->
          <el-radio-group v-model="dataMode" size="small" aria-label="预览数据来源">
            <el-radio-button value="mock">模拟数据</el-radio-button><el-radio-button value="live">真实 KF</el-radio-button>
          </el-radio-group>
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
          <span v-if="maximized && mode==='chat'" class="preview-project">{{ initial.name }}</span>
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
          <div v-if="mode==='chat'" class="preview-actions">
            <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
<!-- modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注 -->
            <el-button v-if="sceneTarget" @click="showPart=!showPart" :aria-expanded="showPart">部件绑定 · {{sceneConfig.row?.fields?.length || 0}}</el-button>
<!-- end -->
            <el-button title="选取组件" aria-label="选取组件" :icon="picking ? Aim : undefined" :aria-pressed="picking" :type="picking ? 'primary' : undefined" @click="selectTool">
              <svg v-if="!picking" class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 3 14 10-7.1 1.2-3.4 6.4L5 3Z"/></svg>
              <span class="action-label">选取组件</span>
            </el-button>
            <el-button :title="needsBuild ? '构建最新草稿' : '构建预览'" :aria-label="needsBuild ? '构建最新草稿' : '构建预览'" :icon="needsBuild ? Box : undefined" :loading="building" :disabled="pending" @click="buildChatPreview">
              <svg v-if="!building && !needsBuild" class="studio-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 8.5 5v10L12 22l-8.5-5V7L12 2Zm0 10L3.5 7M12 12l8.5-5M12 12v10"/></svg>
              <span class="action-label">{{ needsBuild ? '构建最新草稿' : '构建预览' }}</span>
            </el-button>
            <!-- end -->
          </div>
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
      <!-- end -->
      <!-- end -->
        <!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
<!-- modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注 -->
        <ScenePartInspector v-if="sceneTarget && showPart && mode==='chat'" :part="sceneTarget" :row="sceneConfig.row" :problem="sceneConfig.problem" :variables="bindings.variables || []" :busy="pending || building" @close="showPart=false" @ask="askAboutPart" @apply="applyScenePart"/>
<!-- end -->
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
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
        <LiveSnapshot v-if="dataMode==='live'" :key="blank ? projectId : deployment?.releaseId" :draft-revision="blank ? revision : undefined" :unsaved="blank && dirty && !retainedLiveDocument" :project-id="projectId" :deployment="deployment" :supported="initial.capabilities?.snapshot" :session-snapshot="initial.capabilities?.sessionSnapshot" :url="liveUrl" :draft="retainedLiveDocument || displayed"/>
<!-- end -->
        <!-- end -->
        <!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口 -->
        <footer v-if="mode==='code'" class="ide-preview-footer">
          <span v-if="displayed">上次成功构建 · #{{ (retainedLiveDocument || displayed).id }}</span>
          <span v-if="previewOutdated" class="build-state">待构建</span>
          <button v-if="previewOutdated" type="button" class="footer-build" :disabled="pending || building" @click="requestPreview">构建预览</button>
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
          <span v-if="retainedLiveDocument">真实 KF 使用已保存的草稿</span>
          <!-- end -->
          <button v-if="selectedFile && dataMode==='mock'" class="file-link" :title="selectedFile" @click="hideIdePreview(true); openFile(selectedFile)">{{ selectedFile.split('/').at(-1) }} ↗</button>
        </footer>
        <footer v-else-if="selectedFile && selection && dataMode==='mock'"><b>{{ selection || '当前文件' }}</b><span v-if="selection==='出口压力'">{{ displayed?.bindings.pressure?.source }} / {{ displayed?.bindings.pressure?.tag }}</span><button class="file-link" @click="openFile(selectedFile)">打开源码 ↗</button></footer>
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
        <div v-if="locateOptions && mode==='chat'" class="locate-options" role="group" aria-label="选择预览组件实例">
          <span>选择组件实例</span>
          <button v-for="(label,index) in locateOptions.labels" :key="index" @click="previewCommand('locate',{file:locateOptions.file,index}); locateOptions=null">{{index+1}} · {{label}}</button>
          <button @click="locateOptions=null">取消</button>
        </div>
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
    <el-dialog v-model="modelPickerOpen" title="选择模型" width="min(600px,94vw)" append-to-body destroy-on-close>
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
    <el-dialog v-if="draft.lifecycle === 'native'" v-model="showRelease" title="运行授权" width="min(530px,90vw)">
      <label>允许运行此页面的 KF 用户</label>
      <el-select v-model="runtimeReaders" multiple filterable aria-label="运行用户">
        <el-option v-for="user in directoryUsers" :key="user.userId" :label="user.userName || user.name || String(user.userId)" :value="String(user.userId)" />
      </el-select>
      <!-- modified by jinlong.feng at 2026-12-11 岗位设定值操作授权 -->
      <!-- modified by jinlong.feng at 2026-12-11 岗位报警确认授权 -->
      <el-checkbox v-if="!savedSetpointPolicy" v-model="setpointEnabled">启用岗位操作授权</el-checkbox>
      <!-- end -->
      <template v-if="setpointEnabled">
        <!-- modified by jinlong.feng at 2026-12-11 岗位报警确认授权 -->
        <p>巡检员可查看数据。值班员可修改选定的设定值、确认选定来源的报警。</p>
        <!-- end -->
        <label>可操作的设定值</label>
        <el-select v-model="setpointRef" clearable filterable aria-label="可操作的设定值">
          <el-option v-for="point in runtimePointOptions" :key="point.ref" :value="point.ref" :label="point.alias+' · '+point.source+' / '+point.tag" />
        </el-select>
        <!-- modified by jinlong.feng at 2026-12-11 岗位报警确认授权 -->
        <label>可确认的报警来源</label>
        <el-select v-model="alarmRef" clearable filterable aria-label="可确认的报警来源">
          <el-option v-for="row in runtimeAlarmOptions" :key="row.appId" :value="row.liveAlarm.ref" :label="row.source" />
        </el-select>
        <label>值班员</label>
        <!-- end -->
        <el-select v-model="dutyOperators" multiple filterable aria-label="值班员">
          <el-option v-for="user in directoryUsers.filter(row=>runtimeReaders.includes(String(row.userId)))" :key="user.userId" :value="String(user.userId)" :label="user.userName || user.name || String(user.userId)" />
        </el-select>
      </template>
      <p v-if="message" role="status">{{ message }}</p>
      <template #footer><el-button type="primary" :disabled="dirty || pending || !draft.canManageRuntime" @click="saveRuntimeReaders">保存运行授权</el-button></template>
      <!-- end -->
    </el-dialog>
    <!-- end -->
    <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
    <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
    <el-dialog v-else v-model="showRelease" title="发布部署" width="min(490px,90vw)">
      <p>{{ initial.name }}</p>
      <p v-if="message" role="status">{{ message }}</p>
      <template #footer>
        <el-button :disabled="pending || !release" @click="deliver('deploy')">{{ deployment ? '重新部署' : '部署' }}</el-button>
        <el-button type="primary" :disabled="pending || dirty" @click="deliver('publish')">发布当前草稿</el-button>
      </template>
    </el-dialog>
    <!-- end -->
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
