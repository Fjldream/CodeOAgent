<!-- modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台 -->
<script setup>
import {computed,onMounted,onBeforeUnmount,ref,watch} from 'vue';
// modified by jinlong.feng at 2026-12-11 工程版本弹窗排版
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
import {Document, Upload, Monitor, Refresh, ArrowRight, Check, ArrowDown} from '@element-plus/icons-vue';
// end
// end
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
const props=defineProps({compact:Boolean,api:Function,projectId:String,revision:String,release:Object,dirty:Boolean,allowUpdate:Boolean,busy:Boolean});
// end
// modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
const emit=defineEmits(['update-nodes']);
// end
// end
// modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态
const nodes = ref([]);
const published = ref(props.release);
const serverRevision = ref('');
const problem = ref('');
const loading = ref(false);
const received = ref(false);
const open = ref(false);
let sequence = 0;
let refreshTimer;
const short = id => id ? id.slice(0, 8) : '未知';
const savedId = computed(() => serverRevision.value || props.revision);
const draftLabel = computed(() => {
  if (props.dirty) return '有未保存修改';
  if (!published.value?.revision) return '已保存';
  return published.value.revision === savedId.value ? '已发布' : '待发布';
});
const publicationLabel = computed(() => {
  if (!published.value?.releaseId) return '尚未发布';
  if (published.value.revision && savedId.value && published.value.revision !== savedId.value) return '草稿待发布';
  return '已发布';
});

function instanceState(node) {
  if (node.online !== true) return node.online === false && node.nodeName ? 'offline' : 'unknown';
  if (['stop', 'stopped'].includes(node.status)) return 'stopped';
  if (node.status !== 'running') return 'unknown';
  if (!node.releaseId) return 'unverified';
  const latest = published.value?.releaseId;
  if (!latest) return 'running';
  return node.releaseId === latest ? 'current' : 'older';
}

const instanceLabels = {
  offline: '节点离线',
  unknown: '运行状态待核对',
  stopped: '已停止',
  unverified: '运行中 · 版本待核对',
  running: '运行中',
  current: '运行最新版',
  older: '运行旧版',
};
const instances = computed(() => nodes.value.map(node => ({node, state: instanceState(node)})));
const instanceCounts = computed(() => {
  const counts = {offline: 0, unknown: 0, stopped: 0, unverified: 0, running: 0, current: 0, older: 0};
  for (const {state} of instances.value) counts[state]++;
  return counts;
});
const nodeSummary = computed(() => {
  const {older, current, running, offline, stopped, unknown, unverified} = instanceCounts.value;
  if (older) return older + ' 个实例运行旧版';
  if (problem.value || unknown || unverified) {
    return current || running || offline || stopped ? '部分状态待核对' : '节点状态待核对';
  }
  if (!received.value) return '正在读取节点';
  if (current) return current + ' 个实例运行最新版';
  if (running) return running + ' 个实例运行中';
  if (offline && stopped) return '实例离线或已停止';
  if (offline) return offline + ' 个实例离线';
  if (stopped) return stopped + ' 个实例已停止';
  return '暂无可见部署';
});

// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
// Keep the saved draft, the published release and the visible instances distinct.
const remoteChanged = computed(() => received.value && !problem.value &&
  serverRevision.value && serverRevision.value !== props.revision);
const summaryLabel = computed(() => {
  if (props.dirty) return '草稿未保存';
  if (remoteChanged.value) return '草稿有更新';
  return published.value?.releaseId && savedId.value === published.value.revision ? '已保存' : '草稿已保存';
});
const releaseLabel = computed(() => {
  if (problem.value && !published.value?.releaseId) return '发布待核对';
  if (!published.value?.releaseId) return '待发布';
  if (props.dirty || remoteChanged.value) return '上版已发布';
  return publicationLabel.value === '草稿待发布' ? '待发布' : '已发布';
});
const deploymentNotes = computed(() => {
  const {current, older, offline, stopped, unknown, unverified} = instanceCounts.value;
  const unchecked = unknown + unverified;
  const items = [];
  if (older) items.push(older + ' 个实例待更新');
  if (offline) items.push(offline + ' 离线');
  if (stopped) items.push(stopped + ' 已停止');
  if (problem.value) items.push('状态待核对');
  else if (unchecked) items.push(unchecked + ' 待核对');
  if (items.length && current && !older && !problem.value)
    items.unshift(current + '/' + instances.value.length + ' 最新');
  return items;
});
const deploymentSummary = computed(() => deploymentNotes.value.join(' · '));
const accessibleStatus = computed(() => [summaryLabel.value, releaseLabel.value,
  deploymentSummary.value || nodeSummary.value].join('，'));

async function refresh() {
// end
  const current = ++sequence;
  loading.value = true;
  try {
    const status = await props.api('/version-status');
    if (current !== sequence) return;
    if (status.projectId !== props.projectId || !Array.isArray(status.nodes)) throw Error('版本回报与工程不符。');
    published.value = status.release;
    nodes.value = status.nodes;
    serverRevision.value = status.revision;
    problem.value = status.nodeError || '';
    received.value = true;
  } catch {
    if (current === sequence) {
      nodes.value = [];
      problem.value = '暂未取得运维回报，请稍后刷新。';
    }
  } finally {
    if (current === sequence) loading.value = false;
  }
}

watch([() => props.revision, () => props.release], ([revision, release], [oldRevision, oldRelease]) => {
  if (revision !== oldRevision) serverRevision.value = revision;
  if (release !== oldRelease) {
    published.value = release;
    nodes.value = [];
    received.value = false;
    problem.value = '';
  }
  refresh();
});
watch(open, value => { if (value) refresh(); });
function refreshWhenVisible() {
  if (!document.hidden && !loading.value) refresh();
}
onMounted(() => {
  refresh();
  document.addEventListener('visibilitychange', refreshWhenVisible);
  refreshTimer = window.setInterval(refreshWhenVisible, 30000);
});
onBeforeUnmount(() => {
  sequence++;
  window.clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refreshWhenVisible);
});
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
  <div class="versions" :class="{compact}" aria-label="工程版本">
  <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <button type="button" class="versions-summary" aria-haspopup="dialog" :aria-expanded="open"
      :title="'查看工程版本与节点实例 · ' + (compact ? accessibleStatus : nodeSummary)" @click="open = true">
      <template v-if="compact">
        <span class="summary-copy" :class="{'draft-pending':dirty || remoteChanged}">
          <span v-if="dirty || remoteChanged" class="draft-mark" aria-hidden="true"></span>
          <Check v-else class="summary-check" aria-hidden="true"/>
          {{ summaryLabel }}
        </span>
        <span class="publication"><span class="summary-separator" aria-hidden="true">·</span>{{ releaseLabel }}</span>
        <span v-if="deploymentSummary" class="summary-node" :class="{'older-version':instanceCounts.older || instanceCounts.offline || problem}">
          <span>{{ deploymentNotes[0] }}</span>
          <span v-if="deploymentNotes.length>1" class="other-counts"> · {{ deploymentNotes.slice(1).join(' · ') }}</span>
          <span v-if="deploymentNotes.length>1" class="short-count" aria-hidden="true"> …</span>
        </span>
      </template>
      <template v-else>
        <span class="summary-copy">
          <span :class="{ 'draft-pending': dirty }">{{ dirty ? '草稿未保存' : '草稿已保存' }}</span>
          <span class="summary-separator" aria-hidden="true">·</span>{{ publicationLabel }}
        </span>
        <span class="summary-node" :class="{ 'older-version': instanceCounts.older }">
          <span v-if="instanceCounts.older" aria-hidden="true" class="warning-mark">!</span>
          {{ nodeSummary }}
        </span>
      </template>
      <component :is="compact ? ArrowDown : ArrowRight" aria-hidden="true" class="summary-chevron"/>
    </button>
    <!-- end -->
    <!-- end -->
    <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-11 工程版本弹窗排版 -->
    <el-dialog v-model="open" class="kf-version-dialog" title="工程版本" width="min(580px, calc(100vw - 32px))" align-center append-to-body destroy-on-close>
      <div class="version-overview">
        <section>
          <h3><Document aria-hidden="true"/>已保存草稿</h3>
          <div class="version-value"><code>{{ short(savedId) }}</code><span class="draft-label" :class="{attention:dirty || draftLabel==='待发布'}">{{ draftLabel }}</span></div>
        </section>
        <section>
          <h3><Upload aria-hidden="true"/>最近发布</h3>
          <div class="version-value"><code v-if="published?.releaseId">{{ short(published.releaseId) }}</code><span v-else class="no-release">尚未发布</span></div>
          <p v-if="published?.revision && published.revision!==savedId">基于草稿 <code>{{ short(published.revision) }}</code></p>
        </section>
      </div>
      <section class="instances" aria-label="节点实例">
        <div class="instances-heading"><h3>节点实例 <span v-if="nodes.length">{{ nodes.length }}</span></h3>
          <el-button size="small" :icon="Refresh" :loading="loading" @click="refresh">刷新状态</el-button>
        </div>
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <p v-if="compact && remoteChanged" class="instance-note warning" role="status">工程已有新的草稿，当前工作区仍保留打开时的内容。请先保留本地修改，再重新打开工程。</p>
        <p v-if="problem" class="instance-note warning" role="status">{{ problem }}</p>
        <!-- end -->
        <p v-else-if="!nodes.length" class="instance-note" role="status">{{ loading ? '正在读取节点状态…' : '当前账号下暂无可见的部署实例' }}</p>
        <ul v-if="nodes.length" class="instance-list">
          <!-- modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 -->
          <li v-for="{node, state} in instances" :key="JSON.stringify([node.nodeName,node.appId])">
            <span class="instance-icon"><Monitor aria-hidden="true"/></span>
            <div class="instance-main"><strong>{{ node.appName || node.appId }}</strong><span>{{ node.nodeName || '节点未知' }}</span></div>
            <div class="instance-state">
              <span class="run-state" :class="{ running: state === 'current' || state === 'running', 'older-version': state === 'older' }">{{ instanceLabels[state] }}</span>
              <span v-if="node.releaseId" class="instance-version">部署版本 <code>{{ short(node.releaseId) }}</code></span>
            </div>
          </li>
          <!-- end -->
        </ul>
      </section>
<!-- modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复 -->
      <div v-if="allowUpdate && published?.releaseId && nodes.length" class="update-action">
        <el-button size="small" type="primary" :disabled="busy || loading || dirty || !!problem || savedId !== revision"
          :title="dirty ? '请先保存工程草稿' : undefined" @click="emit('update-nodes', published.releaseId)">更新到节点</el-button>
      </div>
<!-- end -->
      <details class="full-versions">
        <summary><ArrowRight aria-hidden="true"/>完整版本号</summary>
        <dl>
          <dt>已保存草稿</dt><dd>{{ savedId }}</dd>
          <template v-if="published?.releaseId"><dt>最近发布</dt><dd>{{ published.releaseId }}</dd></template>
          <template v-if="published?.revision && published.revision!==savedId"><dt>发布对应草稿</dt><dd>{{ published.revision }}</dd></template>
          <template v-for="node in nodes" :key="JSON.stringify([node.nodeName,node.appId])">
            <dt v-if="node.releaseId">{{ node.nodeName }} {{ node.appName || node.appId }}</dt><dd v-if="node.releaseId">{{ node.releaseId }}</dd>
          </template>
        </dl>
      </details>
    </el-dialog>
    <!-- end -->
  </div>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 */
.versions {display:flex; min-width:0; align-items:center; color:#52637a; font-size:12px}
.versions-summary {display:inline-flex; align-items:center; gap:8px; min-width:0; max-width:100%; min-height:26px;
  padding:2px 5px; margin-left:-5px; border:0; border-radius:4px; background:transparent; color:inherit;
  font:inherit; line-height:18px; text-align:left; white-space:nowrap; cursor:pointer}
.versions-summary:hover {background:#eaf0f7; color:#263e61}
.versions-summary:focus-visible {outline:2px solid #315dcc; outline-offset:1px}
.summary-copy {overflow:hidden; text-overflow:ellipsis}
.summary-separator {margin-inline:6px; color:#7e8ca0}
.draft-pending {color:#8a5010}
.summary-node {padding:0 6px; border:1px solid #d9e1eb; border-radius:4px; color:#495d77; overflow:hidden; text-overflow:ellipsis}
.older-version {background:#fff2d6; color:#824600; border-color:#ecc582}
.summary-node.older-version {flex-shrink:0; font-weight:600}
.warning-mark {display:inline-grid; place-items:center; width:12px; height:12px; vertical-align:0; margin-right:2px;
  border:1px solid currentColor; border-radius:50%; font:700 10px/1 sans-serif}
.summary-chevron {width:11px; height:11px; flex:none}
@container (max-width:480px) {
  .versions-summary {gap:4px}
  .summary-separator {margin-inline:3px}
  .summary-node {padding-inline:4px}
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 */
.compact { width: max-content; max-width: 100%; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
.compact .versions-summary { width: max-content; gap: 6px; min-height: 32px; padding-inline: 7px; color: #4a5d76; font-family: inherit; font-size: 15px; line-height: 1.45; }
/* end */
.compact .summary-check { width: 17px; height: 17px; flex: none; }
.compact .summary-chevron { width: 13px; height: 13px; }
.compact .summary-node { font-size: 12px; line-height: 21px; flex-shrink: 0; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.versions.compact { container-type:inline-size; width:100%; justify-content:flex-end; }
@container studio-header (max-width:1150px) {
  .versions.compact { justify-content:flex-start; }
}
.compact .versions-summary { flex-wrap: nowrap; gap: 5px; font-size: 14px; }
.compact .summary-copy { display: inline-flex; align-items: center; flex: none; gap: 5px; }
.draft-mark { width: 7px; height: 7px; border-radius: 50%; background: #bf720f; flex: none; }
.compact .summary-check { color: #627a96; width: 15px; height: 15px; }
.compact .summary-separator { margin-inline: 0 5px; }
.compact .summary-node { border-radius: 5px; min-width: 0; flex-shrink: 1; }
.compact .short-count { display: none; }
@media (prefers-reduced-motion:no-preference) {
  .compact .versions-summary { transition: background-color 120ms, color 120ms; }
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
@container (max-width: 450px) {
  .compact .versions-summary { padding-inline: 4px; gap: 4px; font-size: 13px; }
  .compact .other-counts { display: none; }
  .compact .short-count { display: inline; }
}
@container (max-width: 320px) {
  .compact .versions-summary:has(.summary-node) .publication { display: none; }
  .compact .summary-node { padding-inline: 4px; }
}
@container (max-width: 220px) {
  .compact :is(.summary-check,.short-count) { display:none; }
  .compact .versions-summary { font-size: 12px; }
}
/* end */
/* end */
/* modified by jinlong.feng at 2026-12-11 工程版本弹窗排版 */
:global(.el-dialog.kf-version-dialog){padding:0;overflow:hidden;border:1px solid #dce3ee;border-radius:14px;box-shadow:0 18px 60px #17284030;color:#23334a}
:global(.kf-version-dialog .el-dialog__header){padding:22px 26px 17px;margin:0}
:global(.kf-version-dialog .el-dialog__title){font-size:19px;font-weight:650;color:#202e43}
:global(.kf-version-dialog .el-dialog__headerbtn){width:42px;height:42px;right:9px;top:11px}
:global(.kf-version-dialog .el-dialog__body){padding:0;max-height:calc(84dvh - 65px);overflow:auto}
.version-overview{display:grid;grid-template-columns:1fr 1fr;margin:0 24px;padding:17px 0;background:#f4f7fc;border:1px solid #e0e7f1;border-radius:9px}
.version-overview section{min-width:0;padding:0 18px}
.version-overview section + section{border-left:1px solid #dbe3ee}
.version-overview h3,.instances-heading h3{margin:0;display:flex;align-items:center;gap:8px}
.version-overview h3{font-size:13px;font-weight:550;color:#52657f}
.version-overview svg{width:15px;height:15px;color:#617fa7}
.version-value{margin-top:9px;display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.kf-version-dialog code,.full-versions dd{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.version-value code{font-size:20px;line-height:1.2;color:#233954;font-weight:600}
.draft-label,.run-state{font-size:12px;line-height:20px;border-radius:5px;padding:0 7px}
.draft-label{color:#375ba2;background:#e5ecfb}
.draft-label.attention,.instance-state .different,.instance-note.warning{color:#895219;background:#fff3df}
.no-release{font-size:16px;color:#596b81}
.version-overview p{margin:7px 0 0;color:#586b83;font-size:12px}
.instances{margin:22px 24px 20px}
.instances-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.instances-heading h3{font-size:15px;color:#243449}
.instances-heading h3 span{font-size:12px;font-weight:500;border-radius:5px;background:#edf1f6;color:#52647b;padding:1px 6px}
.instance-list{margin:0;padding:0 14px;list-style:none;border:1px solid #dce4ee;border-radius:9px}
.instance-list li{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:10px;align-items:start;padding:14px 0}
.instance-list li+li{border-top:1px solid #e6ebf1}
.instance-icon{width:32px;height:32px;background:#edf2f8;color:#536d91;display:grid;place-items:center;border-radius:7px}
.instance-icon svg{width:17px;height:17px}
.instance-main,.instance-state{display:grid;gap:4px;overflow-wrap:anywhere}
.instance-main strong{font-size:14px;color:#263851;line-height:20px}
.instance-main span,.instance-state{color:#5a6c82;font-size:12px;line-height:18px}
.instance-state{justify-items:end;text-align:right}
.run-state{display:inline-flex;align-items:center;gap:5px;background:#f0f2f5;color:#596678}
.run-state:before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}
.run-state.running{color:#16734d;background:#e5f5ed}
.instance-note{margin:0;padding:20px 12px;text-align:center;border-radius:8px;background:#f6f8fb;color:#586b82;font-size:13px}
.full-versions{border-top:1px solid #e4e9f1;background:#fafbfd}
.full-versions summary{display:flex;align-items:center;gap:7px;cursor:pointer;list-style:none;padding:12px 24px;color:#536780;font-size:12px}
.full-versions summary::-webkit-details-marker{display:none}
.full-versions summary svg{width:12px;height:12px}.full-versions[open] summary svg{transform:rotate(90deg)}
.full-versions summary:focus-visible{outline:2px solid #3065da;outline-offset:-3px}
.full-versions dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:8px 12px;margin:0;padding:0 24px 16px;font-size:12px}
.full-versions dt,.full-versions dd{overflow-wrap:anywhere}.full-versions dd{margin:0;color:#30465f;user-select:all}
@media (max-width:480px){
  .version-overview{margin-inline:16px}.version-overview section{padding-inline:10px}
  .instances{margin-inline:16px}.version-value code{font-size:17px}
  .instance-list li{grid-template-columns:minmax(0,1fr) auto}.instance-icon{display:none}
  .full-versions summary,.full-versions dl{padding-inline:16px}
}
/* end */
/* modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复 */
.update-action{display:flex;justify-content:flex-end;margin:-6px 24px 16px}
/* end */
/* modified by jinlong.feng at 2026-12-12 预览工具栏与工程版本状态 */
.run-state.older-version {color:#824600; background:#fff2d6}
/* end */
</style>
<!-- end -->
