<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
import PreviewProgress from './PreviewProgress.vue';
import { computed } from 'vue';
// end
import { ref, watch, onBeforeUnmount } from 'vue';
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { aiClientProjectPath, aiClientRequest } from './client-api.js';
// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
const props = defineProps({ projectId:String, url:String, supported:Boolean, sessionSnapshot:Boolean, deployment:Object, draft:Object, draftRevision:String, unsaved:Boolean });
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {onMounted} from 'vue';
import {receiveHistory} from '../../../dev/ai-client/center/history-bridge.js';
const login = useLoginUserStore();
const historyListener = receiveHistory(() => active.value && snapshot.value && !props.unsaved && ({
  frame:frame.value,appId:props.projectId,revision:props.draftRevision || props.deployment?.releaseId,
  read:query => aiClientRequest(login.accessToken,aiClientProjectPath(props.projectId) + (props.draftRevision ? '/draft-history' : '/history'),
    {method:'POST',data:query,signal:controller?.signal}),
}));
onMounted(() => window.addEventListener('message',historyListener));
onBeforeUnmount(() => window.removeEventListener('message',historyListener));
// end
const credential = ref(''), snapshot = ref(null), problem = ref(''), active = ref(false);
const frame = ref(), documentSource = ref(''), renderIssue = ref('');
let renderedDraft, renderSequence = 0;
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
const preparingPage = ref(false);
const loadingLabel = computed(() => active.value && (!snapshot.value ? '正在连接 KF' : preparingPage.value ? '正在加载预览' : ''));
// modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
const emptySnapshot = computed(() => {
  const data = snapshot.value;
  if (!data || data.point?.value != null || data.events?.length) return false;
  if (Object.values(data.variables || {}).some(sample => sample?.value != null)) return false;
  // History values arrive separately through the preview frame's history bridge.
  return !props.draft?.bindings?.variables?.some(variable => variable.history);
});
// end
function receivePreview(event) {
  const payload = event.data;
  if (!frame.value || event.source !== frame.value.contentWindow || payload?.channel !== 'kf-vue-preview' || payload.buildId !== renderedDraft) return;
  if (payload.event === 'ready') preparingPage.value = false;
  if (payload.event === 'error') {
    preparingPage.value = false;
    documentSource.value = '';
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
  if (!data || !supportsLivePage) {
    // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
    preparingPage.value = false;
    // end
    documentSource.value = ''; renderedDraft = null; return;
  }
  // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
  if (renderedDraft === draft.id && renderIssue.value) return;
  // end
  if (renderedDraft === draft.id && documentSource.value) {
    sendSnapshot(); return;
  }
  try {
    // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
    preparingPage.value = true;
    // end
    const { buildPreviewDocument } = await import('./preview-build.js');
    if (id !== renderSequence) return;
    const result = buildPreviewDocument(draft.files, draft.id, draft.bindings, data);
    if (result.issues.length) throw Error(result.issues[0].message);
    documentSource.value = result.html; renderedDraft = draft.id; renderIssue.value = '';
  } catch (error) {
    // modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
    if (id === renderSequence) { preparingPage.value = false; renderedDraft = draft.id; documentSource.value = ''; renderIssue.value = error.message; }
    // end
  }
}
function sendSnapshot() {
  if (snapshot.value) frame.value?.contentWindow?.postMessage({
    channel:'kf-live-snapshot', buildId:renderedDraft, snapshot:JSON.parse(JSON.stringify(snapshot.value)),
  }, '*');
}
watch(() => [snapshot.value, props.draft], render);
let timer, controller;
// modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
function stopReading() {
  clearTimeout(timer);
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
async function start() {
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
  active.value = true; problem.value = '';
  // end
  controller = new AbortController();
  const signal = controller.signal;
  async function read() {
    try {
      // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      const endpoint = props.draftRevision ? '/draft-snapshot' : '/snapshot';
      const body = props.draftRevision ? {revision:props.draftRevision} : props.sessionSnapshot ? {} : {runtimeToken:token};
      const data = await aiClientRequest(login.accessToken, aiClientProjectPath(props.projectId) + endpoint, {method:'POST',data:body,signal});
      // end
      // end
      if (signal.aborted) return;
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      if (data.mode !== 'kf' || data.appId !== props.projectId || data.releaseId !== (props.draftRevision || props.deployment?.releaseId)) throw Error('快照与当前工程版本不符。');
      // end
      snapshot.value = data;
      timer = setTimeout(read, 2500);
    } catch (error) {
      // modified by jinlong.feng at 2026-12-02 真实KF居中重试提示
      if (!signal.aborted) {
        stopReading();
        problem.value = error.message;
      }
      // end
    }
  }
  await read();
}
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-02 真实KF预览一步切换
// This component is mounted only while the real KF data source is selected.
watch(() => props.supported && !props.unsaved && Boolean(props.draftRevision || props.deployment), ready => {
  if (ready && props.sessionSnapshot) void start();
  else stop();
}, {immediate:true});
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
        <!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
        <span v-if="!loadingLabel" role="status" class="connection-state" :class="{ connected: snapshot }">
          {{ active ? '已连接' : '已断开' }}
        </span>
        <!-- end -->
        <button v-if="active" type="button" class="connection-action" @click="stop">断开连接</button>
        <button v-else type="button" class="connection-action" @click="start">重新连接</button>
      </div>
      <form v-else-if="!problem" class="runtime-login" @submit.prevent="start">
        <el-input v-model="credential" type="password" autocomplete="off" aria-label="运行账号令牌" placeholder="运行账号令牌"/>
        <el-button native-type="submit" type="primary" :disabled="!credential.trim()">连接</el-button>
      </form>
      <!-- end -->
      <!-- end -->
      <!-- modified by jinlong.feng at 2026-12-02 预览居中加载遮罩 -->
      <!-- modified by jinlong.feng at 2026-12-02 真实KF居中重试提示 -->
      <div v-if="problem || emptySnapshot || loadingLabel || (snapshot && documentSource)" class="live-canvas">
        <iframe v-if="snapshot && documentSource" ref="frame" :srcdoc="documentSource" :inert="Boolean(loadingLabel) || emptySnapshot"
          sandbox="allow-scripts" referrerpolicy="no-referrer" title="Vue 工程真实 KF 预览" @load="sendSnapshot"/>
        <form v-if="problem || emptySnapshot" class="preview-feedback" @submit.prevent="start">
          <p :role="problem ? 'alert' : 'status'">{{ problem || '当前暂无真实 KF 数据。' }}</p>
          <el-input v-if="problem && !sessionSnapshot" v-model="credential" type="password"
            autocomplete="off" aria-label="运行账号令牌" placeholder="运行账号令牌"/>
          <el-button native-type="submit" :disabled="!sessionSnapshot && !credential.trim()">重试</el-button>
        </form>
        <PreviewProgress v-else-if="loadingLabel" :label="loadingLabel" />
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
  </div>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-02 真实KF预览一步切换 */
.live-snapshot { flex:1; min-height:0; display:flex; flex-direction:column; overflow:auto; }
.connection-bar { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:4px 12px;
  min-height:28px; border-bottom:1px solid #e2e7ee; color:#526173; font-size:12px; }
.connection-state { display:inline-flex; align-items:center; gap:6px; }
.connection-state::before { content:''; width:6px; height:6px; border-radius:50%; background:#98a3b2; }
.connection-state.connected::before { background:#3665c9; }
.connection-action { border:0; padding:4px 2px; background:transparent; color:#315eae; font:inherit; cursor:pointer; }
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
