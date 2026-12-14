<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
import PreviewProgress from './PreviewProgress.vue';
import { computed } from 'vue';
// end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import { ref, shallowRef, watch, onBeforeUnmount } from 'vue';
// end
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { aiClientProjectPath, aiClientRequest } from './client-api.js';
// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
const props = defineProps({ projectId:String, url:String, supported:Boolean, sessionSnapshot:Boolean, deployment:Object, draft:Object, draftRevision:String, unsaved:Boolean });
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {onMounted} from 'vue';
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
import {followPointStream} from '../../../dev/ai-client/center/point-stream.js';
// end
import {receiveHistory} from '../../../dev/ai-client/center/history-bridge.js';
const login = useLoginUserStore();
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
const reconnecting = ref(false);
const historyListener = receiveHistory(() => active.value && !reconnecting.value && snapshot.value && !props.unsaved && ({
// end
  frame:frame.value,appId:props.projectId,revision:props.draftRevision || props.deployment?.releaseId,
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  invoke:query => aiClientRequest(login.accessToken,aiClientProjectPath(props.projectId) +
    (props.draftRevision ? '/draft-operation' : '/operation'), {method:'POST',data:query,signal:controller?.signal}),
// end
  readAlarms:query => aiClientRequest(login.accessToken,aiClientProjectPath(props.projectId) + (props.draftRevision ? '/draft-alarm-history' : '/alarm-history'),
    {method:'POST',data:query,signal:controller?.signal}),
  // end
  read:query => aiClientRequest(login.accessToken,aiClientProjectPath(props.projectId) + (props.draftRevision ? '/draft-history' : '/history'),
    {method:'POST',data:query,signal:controller?.signal}),
}));
onMounted(() => window.addEventListener('message',historyListener));
onBeforeUnmount(() => window.removeEventListener('message',historyListener));
// end
const credential = ref(''), snapshot = ref(null), problem = ref(''), active = ref(false);
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
const frame = ref(), installedDocument = shallowRef(null), renderIssue = ref('');
const documentSource = computed(() => installedDocument.value?.html || '');
let renderSequence = 0;
function currentFrame() {
  const installed = installedDocument.value;
  const element = frame.value;
  return installed?.html && element?.dataset.previewGeneration === String(installed.generation) ? element : null;
}
// end
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
const preparingPage = ref(false);
const loadingLabel = computed(() => active.value && (!snapshot.value ? '正在连接 KF' : preparingPage.value ? '正在加载预览' : ''));
// modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
const emptySnapshot = computed(() => {
  const data = snapshot.value;
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  if (!data || data.pointConnection || data.point?.value != null || data.events?.length) return false;
// end
  if (Object.values(data.variables || {}).some(sample => sample?.value != null)) return false;
  // History values arrive separately through the preview frame's history bridge.
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
  // modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  // Request-driven pages can run before the first point or alarm sample.
  if (Object.values(props.draft?.files || {}).some(source => typeof source === 'string' &&
      /\b(?:querySql|queryRedis|queryDocuments|callCalculation|projectFiles|useProjectContext|readFields)\b/.test(source))) return false;
// end
  const bindings = props.draft?.bindings || {};
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  if (Array.isArray(bindings.dataSources)) {
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    return !bindings.dataSources.some(source => source.history || source.liveAlarm || source.alarmArchive || source.sql || source.redis || source.mongo || source.calculation);
// end
  }
  // end
  return !bindings.alarmArchive && !bindings.liveAlarmSource && !(Object.hasOwn(bindings,'historySource') ? bindings.historySource : bindings.variables?.some(variable=>variable.history));
  // end
  // end
});
// end
function receivePreview(event) {
  const payload = event.data;
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  const element = currentFrame();
  if (!element || event.source !== element.contentWindow || payload?.channel !== 'kf-vue-preview' ||
      payload.buildId !== installedDocument.value.buildId) return;
  if (payload.event === 'ready') {
    preparingPage.value = false;
    sendSnapshot();
  }
// end
  if (payload.event === 'error') {
    preparingPage.value = false;
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    installedDocument.value = {...installedDocument.value, html:''};
// end
    renderIssue.value = payload.data?.message || '预览页面启动失败。';
  }
}
onMounted(() => window.addEventListener('message', receivePreview));
onBeforeUnmount(() => window.removeEventListener('message', receivePreview));
// end
async function render() {
  const id = ++renderSequence;
  const data = snapshot.value, draft = props.draft;
  // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
  const supportsLivePage = props.draftRevision ? Boolean(draft?.files?.['src/main.js']) :
    draft?.files?.['src/client-data.js']?.includes('__KF_STUDIO_PREVIEW__');
  // end
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  if (!data && refreshingDraft.value && supportsLivePage && installedDocument.value?.buildId === draft.id) return;
  if (!data || !supportsLivePage) {
// end
    // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
    preparingPage.value = false;
    // end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    installedDocument.value = null; return;
// end
  }
  // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  if (installedDocument.value?.buildId === draft.id && renderIssue.value) return;
// end
  // end
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  if (installedDocument.value?.buildId === draft.id && documentSource.value) {
// end
    sendSnapshot(); return;
  }
  try {
    // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
    preparingPage.value = true;
    // end
    const { buildPreviewDocument } = await import('./preview-build.js');
    if (id !== renderSequence) return;
// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
    const result = buildPreviewDocument(draft.files, draft.id, draft.bindings, data);
// end
    if (result.issues.length) throw Error(result.issues[0].message);
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    installedDocument.value = {buildId:draft.id, generation:id, html:result.html};
    renderIssue.value = '';
// end
  } catch (error) {
    // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    if (id === renderSequence) {
      preparingPage.value = false;
      installedDocument.value = {buildId:draft.id, generation:id, html:''};
      renderIssue.value = error.message;
    }
// end
    // end
  }
}
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
function sendSnapshot(event) {
  const element = currentFrame();
  const data = snapshot.value;
  if (!element || (event && event.currentTarget !== element) || preparingPage.value || !active.value ||
      reconnecting.value || props.unsaved || !data || data.appId !== props.projectId ||
      data.releaseId !== (props.draftRevision || props.deployment?.releaseId)) return;
  element.contentWindow?.postMessage({
    channel:'kf-live-snapshot', buildId:installedDocument.value.buildId, draftRevision:props.draftRevision,
    snapshot:JSON.parse(JSON.stringify(data)),
  }, '*');
}
// end
watch(() => [snapshot.value, props.draft], render);
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
let controller;
// end
// modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
const refreshingDraft = ref(false);
function stopReading() {
  refreshingDraft.value = false;
// end
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  reconnecting.value = false;
  // end
  controller?.abort();
  active.value = false;
  snapshot.value = null;
}
function stop() {
  stopReading();
  credential.value = '';
  problem.value = '';
}
// end
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
async function start(keepFrame = false) {
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
  // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
  const token = props.sessionSnapshot ? login.accessToken : credential.value.trim();
  if (!token) {
    if (props.sessionSnapshot) problem.value = '登录状态已失效，请重新登录 KF。';
    return;
  }
  // end
  // end
  // modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
  stopReading();
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  // Only reuse the same saved preview for a revision change. Never reuse its data.
  refreshingDraft.value = keepFrame === true;
  active.value = true; problem.value = '';
// end
  // end
  controller = new AbortController();
  const signal = controller.signal;
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  const revision = props.draftRevision || props.deployment?.releaseId;
  const endpoint = props.draftRevision ? '/draft-snapshot' : '/snapshot';
  const body = props.draftRevision ? {revision} : props.sessionSnapshot ? {} : {runtimeToken:token};
  const path = aiClientProjectPath(props.projectId) + endpoint;
  function receive(data) {
    if (data.mode !== 'kf' || data.appId !== props.projectId || data.releaseId !== revision)
      throw Object.assign(Error('快照与当前工程版本不符。'),{status:409});
    reconnecting.value = false;
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
    if (signal.aborted) return;
    refreshingDraft.value = false;
    snapshot.value = data;
// end
  }
  try {
    await followPointStream('/api/ai-client/'+path,login.accessToken,body,signal,receive,()=>{
      reconnecting.value = true;
    });
  } catch (error) {
    if (signal.aborted) return;
    stopReading();
    problem.value = error.message;
  }
  // end
}
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
// This component is mounted only while the real KF data source is selected.
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
watch(() => [props.supported,props.unsaved,props.projectId,props.draftRevision,
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
  props.deployment?.releaseId,login.accessToken], (current, previous) => {
  const sameSession = previous && current.every((value, index) => index === 3 || previous[index] === value);
  const refresh = Boolean(sameSession && props.draftRevision && previous[3] && props.draftRevision !== previous[3] &&
    snapshot.value?.releaseId === previous[3] && currentFrame() && props.draft?.id === installedDocument.value?.buildId);
  if (props.supported && !props.unsaved && (props.draftRevision || props.deployment) && props.sessionSnapshot) void start(refresh);
// end
  else stop();
}, {immediate:true});
// end
// end
onBeforeUnmount(stop);
// end
</script>
<template>
  <div class="live-snapshot">
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端空工程开发 -->
    <!-- modified by jinlong.feng at 2026-12-02 真实KF居中重试提示 -->
    <p v-if="unsaved" class="preview-notice">保存当前草稿后即可核对真实 KF 数据。</p>
    <p v-else-if="!deployment && !draftRevision" class="preview-notice">当前工程尚无已部署的 KF 运行 App。</p>
    <!-- end -->
    <!-- end -->
    <template v-else-if="supported">
      <!-- modified by jinlong.feng at 2026-12-02 智能客户端现场接入 -->
      <!-- modified by jinlong.feng at 2026-12-02 真实KF预览一步切换 -->
      <!-- modified by jinlong.feng at 2026-12-02 真实KF居中重试提示 -->
      <div v-if="!problem && (active || sessionSnapshot)" class="connection-bar">
        <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
        <Teleport :to="$attrs['data-status-target'] ? $attrs['data-status-target'] + ' .live-control-action' : 'body'" :disabled="!$attrs['data-status-target']">
          <button type="button" class="connection-action" :title="active ? '断开连接' : '重新连接'"
            :aria-label="active ? '断开连接' : '重新连接'" @click="active ? stop() : start()">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path v-if="active" d="m4 4 16 16M9 12l-2 2a3.5 3.5 0 0 0 5 5l2-2m1-3 2-2a3.5 3.5 0 0 0-5-5l-1 1"/>
              <path v-else d="M14 9a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2m-3-1a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2"/>
            </svg>
          </button>
        </Teleport>
        <!-- end -->
      </div>
      <form v-else-if="!problem" class="runtime-login" @submit.prevent="start">
        <el-input v-model="credential" type="password" autocomplete="off" aria-label="运行账号令牌" placeholder="运行账号令牌"/>
        <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
        <el-button native-type="submit" :disabled="!credential.trim()">连接</el-button>
        <!-- end -->
      </form>
      <!-- end -->
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
      <!-- modified by jinlong.feng at 2026-12-02 真实KF居中重试提示 -->
      <!-- modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据 -->
      <div v-if="reconnecting || problem || emptySnapshot || loadingLabel || (snapshot && documentSource)" class="live-canvas">
        <!-- modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据 -->
        <!-- modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口 -->
        <!-- modified by jinlong.feng at 2026-12-12 开发助手五项实机验收 -->
        <iframe v-if="(snapshot || refreshingDraft) && documentSource" v-show="!refreshingDraft" ref="frame" :key="installedDocument.generation" :data-preview-generation="installedDocument.generation"
          :srcdoc="documentSource" :inert="reconnecting || Boolean(loadingLabel) || emptySnapshot"
          :aria-hidden="reconnecting || undefined"
          sandbox="allow-scripts" referrerpolicy="no-referrer" title="Vue 工程草稿联调预览" @load="sendSnapshot"/>
        <!-- end -->
        <!-- end -->
        <!-- end -->
        <div v-if="reconnecting" class="preview-feedback" role="status">上次数据已过期，正在重新读取 KF 数据。</div>
        <form v-else-if="problem || emptySnapshot" class="preview-feedback" @submit.prevent="start">
          <p :role="problem ? 'alert' : 'status'">{{ problem || '当前暂无真实 KF 数据。' }}</p>
          <el-input v-if="problem && !sessionSnapshot" v-model="credential" type="password"
            autocomplete="off" aria-label="运行账号令牌" placeholder="运行账号令牌"/>
          <el-button native-type="submit" :disabled="!sessionSnapshot && !credential.trim()">重试</el-button>
        </form>
        <PreviewProgress v-else-if="loadingLabel" :label="loadingLabel" />
        <!-- end -->
      </div>
      <!-- end -->
      <!-- end -->
      <template v-else-if="snapshot">
        <p v-if="renderIssue" role="status">{{renderIssue}}</p>
        <h2>{{snapshot.name}}</h2><p>{{snapshot.point?.label || '压力'}}　<strong>{{snapshot.point?.value ?? '—'}} {{snapshot.point?.unit}}</strong></p>
        <p>{{snapshot.pointError || ('质量 ' + snapshot.point?.quality + ' · ' + snapshot.point?.sourceTime)}}</p>
        <h3>报警事件</h3><p v-if="snapshot.alarmError">{{snapshot.alarmError}}</p>
        <el-table v-else :data="snapshot.events || []" empty-text="当前无报警记录"><el-table-column prop="point" label="点位"/><el-table-column prop="onset" label="发生时间"/><el-table-column prop="recovery" label="恢复时间"/></el-table>
      </template>
      <!-- modified by jinlong.feng at 2026-12-02 真实KF预览一步切换 -->
      <p v-else-if="snapshot === null && !active && !sessionSnapshot && !problem" class="token-hint">此运行环境需要单独的运行账号令牌。</p>
      <!-- end -->
    </template>
    <a v-if="url" :href="url" target="_blank" rel="noopener noreferrer">打开已部署的 KF 运行 App ↗</a>
    <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
    <Teleport :to="$attrs['data-status-target'] ? $attrs['data-status-target'] + ' .live-control-state' : 'body'" :disabled="!$attrs['data-status-target']">
      <span role="status" class="connection-state" :title="problem || snapshot?.pointConnection || (reconnecting ? '连接中断，正在重连' : undefined)">
        <span v-if="problem" class="connection-error">连接失败</span>
        <span v-else-if="reconnecting || /重连|重试|重新订阅/.test(snapshot?.pointConnection || '')" class="connection-pending">重连中</span>
        <span v-else-if="snapshot?.pointConnection === '正在连接实时点位。'" class="connection-pending">连接中</span>
        <span v-else-if="snapshot?.pointConnection" class="connection-error">点位异常</span>
        <span v-else-if="active && snapshot" class="connection-ready">已连接</span>
        <span v-else-if="active" class="connection-pending">连接中</span>
        <span v-else>未连接</span>
      </span>
    </Teleport>
    <!-- end -->
  </div>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-02 真实KF预览一步切换 */
.live-snapshot { flex:1; min-height:0; display:flex; flex-direction:column; overflow:auto; }
.connection-bar { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:4px 12px;
  min-height:28px; border-bottom:1px solid #e2e7ee; color:#526173; font-size:12px; }
/* modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 */
.live-snapshot[data-status-target] > .connection-bar { display:none; }
.connection-state { order:-1; white-space:nowrap; font-family:inherit; font-size:12px; line-height:1.4; font-weight:500; color:#526378; }
.connection-state > span { display:inline-flex; align-items:center; gap:5px; }
.connection-state > span::before { content:''; width:6px; height:6px; border-radius:50%; background:#8693a4; }
.connection-state .connection-ready::before { background:#248365; }
.connection-state .connection-pending::before { background:#b57a23; }
.connection-state .connection-error::before { background:#c24c47; }
.live-snapshot > .connection-state { padding:5px 12px; }
.connection-action { display:inline-grid; place-items:center; width:26px; height:26px; border:0; border-radius:4px;
  background:transparent; color:#526378; cursor:pointer; }
.connection-action:hover, .connection-action:focus-visible { background:#e9eff7; color:#254c84; }
.connection-action:focus-visible { outline:2px solid #367af3; outline-offset:1px; }
.connection-action svg { width:15px; height:15px; fill:none; stroke:currentColor; stroke-width:1.65; stroke-linecap:round; stroke-linejoin:round; }
/* end */
/* modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 */
.connection-action { margin-inline-start:auto; }
.live-canvas { position:relative; flex:1 0 180px; min-width:0; }
.live-canvas iframe { position:absolute; inset:0; display:block; width:100%; height:100%; border:0; }
/* end */
.runtime-login { display:flex; gap:8px; width:min(420px,100%); padding:12px; box-sizing:border-box; }
.runtime-login + .token-hint { margin-top:0; }
.live-snapshot > :is(p,h2,h3,a) { margin:8px 12px; }
/* modified by jinlong.feng at 2026-12-02 真实KF居中重试提示 */
.preview-feedback {
  position:absolute; inset:0; z-index:1; box-sizing:border-box; overflow:auto;
  display:flex; flex-direction:column; align-items:center; gap:12px; padding:16px;
  text-align:center; color:#42546b; background:#fff;
}
.preview-feedback > :first-child { margin-top:auto; }
.preview-feedback > :last-child { margin-bottom:auto; }
.preview-feedback p { margin:0; max-width:48ch; overflow-wrap:anywhere; }
.preview-feedback .el-input { width:min(100%,280px); }
.live-snapshot > .preview-notice { flex:1; display:grid; place-items:center; text-align:center; }
/* end */
.token-hint { font-size:12px; color:#526173; }
.live-snapshot strong { font-size:26px; }
/* end */
</style>
<!-- end -->
