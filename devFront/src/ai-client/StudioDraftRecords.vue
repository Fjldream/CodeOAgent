<!-- modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护 -->
<script setup>
import {computed, onMounted, ref, shallowRef, watch} from 'vue';
import {ElMessage, ElMessageBox} from 'element-plus';
import {Clock, WarningFilled} from '@element-plus/icons-vue';
import {draftCapacityIssue, imageType} from '../../../dev/ai-client/src/project-assets.mjs';
import {draftChanges, localDrafts, replayChanges} from './draft-recovery.js';
import {draftSnapshot} from './studio-draft-status.js';

const props = defineProps({
  manager:Object, dirty:Boolean, busy:Boolean, project:Object, tenant:[Number,String], user:[Number,String],
  api:Function, restore:Function,
});
const storage = localDrafts(props.tenant,props.user,props.project.projectId);
const state = computed(()=>props.manager?.draftState);
const points = shallowRef([]), history = shallowRef([]);
const open = ref(false), tab = ref('local'), busy = ref(false), loading = ref(false);
const localError = ref(''), historyError = ref(''), detailError = ref('');
const selected = shallowRef(null), candidate = shallowRef(null), active = ref('');
const cursor = ref(null), protectedAt = ref(0);
const capacity = computed(()=>state.value ? draftCapacityIssue(state.value.current.files) : '');
const warning = computed(()=>capacity.value || localError.value);
const stamp = time=>new Date(time).toLocaleString('zh-CN',{hour12:false});
const currentId = computed(()=>state.value?.revision);
const canReadHistory = props.project.capabilities?.draftHistory;
const records = computed(()=>tab.value==='local' ? points.value : history.value);
let writing, consume, sequence = 0, listSequence = 0;

async function loadLocal() {
  try {
    points.value = await storage.list();
  } catch {
    localError.value = '无法读取本地恢复点，请检查浏览器存储。';
  }
}
onMounted(loadLocal);

function protect(snapshot) {
  if (!snapshot) return;
  const delta = draftChanges(snapshot.base,snapshot.current);
  if (!delta.length && !writing && !protectedAt.value) return;
  const source = consume;
  consume = undefined;
  protectedAt.value = 0;
  const transaction = storage.store(snapshot.revision,delta,source);
  writing = transaction.then(entry=>{
    if (source) void loadLocal();
    if (writing===result) {
      protectedAt.value = delta.length ? entry.time : 0;
      localError.value = '';
    }
    return true;
  }).catch(()=>{
    if (writing===result) localError.value = '本地备份失败，请检查存储空间并尽快保存草稿。';
    return false;
  });
  const result = writing;
}
watch(state,protect,{flush:'post'});
defineExpose({flush:async()=>Boolean(await writing && protectedAt.value)});

function closeDetail() {
  sequence++;
  detailError.value = '';
  candidate.value = null;
  selected.value = null;
  active.value = '';
  loading.value = false;
}
const fileNames = {bindings:'工程绑定',folders:'目录结构'};
const displayName = path=>fileNames[path] || path;
const rows = computed(()=>candidate.value && state.value ? draftChanges(state.value.current,candidate.value.draft) : []);
const change = computed(()=>rows.value.find(item=>item.path===active.value) || rows.value[0]);
const conflicts = computed(()=>candidate.value?.conflicts || []);
const stale = '服务器草稿已更新，请刷新后重新核对。本地恢复点已保留。';
function ensureCurrent(head) {
  if (!head || head!==currentId.value) throw Error(stale);
}

async function choose(entry) {
  closeDetail();
  if (!entry || !state.value) return;
  const request = sequence;
  const version = currentId.value;
  const base = state.value.base;
  selected.value = entry;
  loading.value = true;
  try {
    let result;
    if (tab.value==='local') {
      const delta = await storage.read(entry);
      result = replayChanges(base,delta);
    } else {
      const historical = await props.api('/draft-history?revision='+encodeURIComponent(entry.revision));
      ensureCurrent(historical.head);
      if (historical.projectId!==props.project.projectId || historical.revision!==entry.revision || !historical.files)
        throw Error('返回的历史草稿与工程不匹配。');
      // History restores the file tree only. Keep current project variables and KF grants.
      result = {draft:draftSnapshot(historical.files,JSON.parse(base.bindings),historical.folders),conflicts:[]};
    }
    if (request!==sequence) return;
    ensureCurrent(version);
    candidate.value = result;
    active.value = result.conflicts[0] || rows.value[0]?.path || '';
  } catch (error) {
    if (request===sequence) detailError.value = error.message;
  } finally {
    if (request===sequence) loading.value = false;
  }
}

async function list(kind,more=false) {
  const token = ++listSequence;
  tab.value = kind;
  if (!more) closeDetail();
  busy.value = true;
  historyError.value = '';
  try {
    if (kind==='local') await loadLocal();
    else {
      if (!more) { history.value=[]; cursor.value=null; }
      const page = await props.api('/draft-history'+(more?'?before='+encodeURIComponent(cursor.value):''));
      if (token!==listSequence) return;
      ensureCurrent(page.head);
      history.value = [...history.value,...page.items];
      cursor.value = page.before;
    }
    if (!more && token===listSequence) await choose(records.value[0]);
  } catch (error) {
    if (token===listSequence) historyError.value = error.message;
  } finally {
    if (token===listSequence) busy.value = false;
  }
}
async function show() {
  open.value = true;
  await loadLocal();
  await list(points.value.length || !canReadHistory ? 'local' : 'history');
}
watch(open,value=>{
  if (!value) { listSequence++; closeDetail(); busy.value=false; }
});
watch(currentId,()=>{ if (open.value) open.value=false; });

async function discard() {
  const entry = selected.value;
  try {
    await ElMessageBox.confirm('删除后，此浏览器将无法再恢复这份修改。服务器草稿保持不变。','删除本地恢复点',
      {confirmButtonText:'删除',cancelButtonText:'取消',type:'warning'});
  } catch { return; }
  try {
    await storage.discard(entry);
    await list('local');
  } catch (error) { ElMessage.warning(error.message); }
}

const restoring = ref(false);
const canRestore = computed(()=>!props.busy && !busy.value && !props.dirty && !loading.value && !restoring.value &&
  !conflicts.value.length && !detailError.value && rows.value.length>0);
async function restoreSelection() {
  if (!canRestore.value) return;
  const request = sequence, entry = selected.value;
  restoring.value = true;
  try {
    const latest = await props.api('?view=source');
    if (latest.projectId!==props.project.projectId) throw Error('工程已切换，请重新打开。');
    ensureCurrent(latest.revision);
    if (tab.value==='local') await storage.read(entry);
    if (!open.value || request!==sequence || props.busy || props.dirty) return;
    consume = tab.value==='local' ? entry : undefined;
    props.restore(candidate.value.draft);
    open.value = false;
    ElMessage.success('已恢复到编辑区。检查效果后点击「保存草稿」生成新版本。');
  } catch (error) {
    consume = undefined;
    ElMessage.warning(error.message);
  } finally { restoring.value = false; }
}
function download() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(candidate.value.draft,null,2)],{type:'application/json'}));
  const link = document.createElement('a');
  link.download = 'draft-'+selected.value.revision.slice(0,8)+'.json';
  link.href = url;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const status = computed(()=>warning.value || (points.value.length ? '有 '+points.value.length+' 份本地修改可查看' :
  protectedAt.value ? '已在本机备份 · '+stamp(protectedAt.value) : props.dirty ? '正在本机备份' : '查看草稿记录'));
const textDiff = computed(()=>{
  const item = change.value;
  if (!item || imageType(item.path) || item.path.endsWith('.glb')) return;
  const lines = value=>(item.path==='bindings' ? JSON.stringify(JSON.parse(value),null,2) : value ?? '').split('\n');
  const a = lines(item.before), b = lines(item.after);
  let first=0, last=0;
  while (first<a.length && first<b.length && a[first]===b[first]) first++;
  while (last<Math.min(a.length,b.length)-first && a[a.length-last-1]===b[b.length-last-1]) last++;
  return [a,b].map(parts=>({
    start:parts.slice(Math.max(first-3,0),first).join('\n'),
    middle:parts.slice(first,parts.length-last).join('\n'),
    end:parts.slice(parts.length-last,parts.length-last+3).join('\n'),
    line:first+1,
  }));
});
</script>

<template>
  <el-button class="kf-draft-records" :class="{recoverable:points.length || warning}" :title="status"
    :icon="warning ? WarningFilled : Clock" @click="show">
    {{ warning ? '备份提示' : points.length ? '恢复草稿 · '+points.length : '草稿记录' }}
    <i v-if="dirty && protectedAt && !warning" class="backed-up" aria-label="本机已备份"/>
  </el-button>
  <el-dialog v-model="open" title="草稿记录" width="min(980px, calc(100vw - 32px))" align-center
    append-to-body destroy-on-close class="kf-draft-dialog">
    <div class="draft-nav">
      <el-radio-group :model-value="tab" :disabled="restoring" @change="list($event)" aria-label="记录来源">
        <el-radio-button value="local">本地恢复点{{ points.length ? ' · '+points.length : '' }}</el-radio-button>
        <el-radio-button v-if="canReadHistory" value="history">历史草稿</el-radio-button>
      </el-radio-group>
      <span :class="{warn:warning}">{{ warning || (dirty ? status : '当前草稿 '+currentId?.slice(0,8)) }}</span>
    </div>
    <div v-if="historyError" class="empty" role="alert">{{ historyError }} <el-button link type="primary" @click="list(tab)">重试</el-button></div>
    <div v-else-if="!records.length" class="empty">{{ busy ? '正在读取草稿…' : tab==='local' ? '此浏览器没有其他未保存的修改' : '暂无更早的草稿' }}</div>
    <div v-else class="draft-body">
      <aside aria-label="草稿列表">
        <button v-for="entry in records" :key="entry.id || entry.revision" :disabled="restoring"
          :aria-pressed="selected===entry" @click="choose(entry)">
          <strong>{{ stamp(entry.time || entry.modifiedTime) }}</strong>
          <small>{{ entry.id ? '基于 ' : '' }}{{ entry.revision.slice(0,8) }}
            {{ entry.modifiedBy ? ' · '+entry.modifiedBy : '' }}</small>
        </button>
        <el-button v-if="tab==='history' && cursor" link type="primary" :loading="busy" @click="list('history',true)">更早的草稿</el-button>
      </aside>
      <main>
        <div v-if="detailError" class="warn">{{ detailError }} <el-button link type="primary" @click="choose(selected)">重试</el-button></div>
        <p v-else-if="loading">正在比较…</p>
        <p v-else-if="!change">与当前编辑区一致</p>
        <template v-else>
          <div v-if="conflicts.length" role="alert" class="notice">
            同一处有其他修改，已暂停恢复。请下载副本后手动合并。{{ conflicts.map(displayName).join('、') }}
          </div>
          <div class="file-tabs" aria-label="变更文件">
            <button v-for="row in rows" :key="row.path" :aria-pressed="change.path===row.path"
              :title="displayName(row.path)" @click="active=row.path">
              {{ row.before===undefined ? '新增' : row.after===undefined ? '删除' : '修改' }} · {{ displayName(row.path) }}
            </button>
          </div>
          <div class="compare">
            <section v-for="(key,i) in ['before','after']" :key="key">
              <header>{{ i ? '恢复后' : '当前编辑区' }}</header>
              <div class="value">
                <span v-if="change[key]===undefined">无此文件</span>
                <img v-else-if="imageType(change.path)" :src="change[key]" :alt="change.path"/>
                <span v-else-if="!textDiff">二进制资源</span>
                <template v-else>
                  <small>从第 {{ textDiff[i].line }} 行起</small>
                  <pre v-if="textDiff[i].start">{{ textDiff[i].start }}</pre>
                  <pre class="changed">{{ textDiff[i].middle }}</pre>
                  <pre v-if="textDiff[i].end">{{ textDiff[i].end }}</pre>
                </template>
              </div>
            </section>
          </div>
        </template>
      </main>
    </div>
    <template #footer>
      <div class="draft-foot">
        <span>{{ dirty ? '请先保存当前修改，再恢复其他草稿。' : tab==='history' ?
          '仅恢复文件和目录，保留当前工程配置。保存后生成新版本。' : '恢复后可先预览，再保存为新草稿。' }}</span>
        <el-button v-if="selected && tab==='local'" link type="danger" :disabled="restoring" @click="discard">删除恢复点</el-button>
        <el-button v-if="conflicts.length" @click="download">下载副本</el-button>
        <el-button @click="open=false">取消</el-button>
        <el-button type="primary" :disabled="!canRestore" :loading="restoring" @click="restoreSelection">恢复到编辑区</el-button>
      </div>
    </template>
  </el-dialog>
</template>
<style scoped>
.kf-draft-records.recoverable {color:#925113;border-color:#eac88d;background:#fff9ee}
.backed-up {width:6px;height:6px;margin-left:6px;border-radius:50%;background:#13875c}
.draft-nav,.draft-foot,.file-tabs {display:flex;align-items:center;gap:10px;flex-wrap:wrap;text-align:left}
.draft-foot :deep(.el-button) {margin-left:0}
.draft-nav>span,.draft-foot>span {color:#576984;font-size:13px;flex:1;min-width:180px}
.draft-nav>span {text-align:right}
.draft-body,.empty {margin-top:14px;border-block:1px solid #dfe6ef;height:min(49vh,440px);color:#445772}
.draft-body {display:grid;grid-template-columns:205px minmax(0,1fr);font-size:14px}
.empty {display:flex;align-items:center;justify-content:center}
.draft-body aside,.draft-body main,.value {overflow:auto;min-height:0}
.draft-body aside {padding:10px 10px 10px 0;border-right:1px solid #dfe6ef}
.draft-body button:not(.el-button) {font:inherit;text-align:left;background:none;border:0;color:inherit;border-radius:5px;padding:9px 10px;cursor:pointer;overflow-wrap:anywhere}
.draft-body aside button {display:grid;gap:6px;width:100%;margin-bottom:4px}
.draft-body button:not(.el-button):hover {background:#f3f6fb}
.draft-body button[aria-pressed=true]:not(.el-button) {background:#eaf1ff;color:#134ec5}
.draft-body main {display:flex;flex-direction:column;gap:12px;padding:14px 0 14px 16px}
.file-tabs {max-height:108px;overflow:auto;flex:none;gap:4px}
.file-tabs button:not(.el-button) {font-size:13px;padding:6px 8px;background:#f5f7fa}
.compare {display:grid;grid-template-columns:1fr 1fr;min-height:0;flex:1;border:1px solid #dfe6ef;border-radius:6px;overflow:hidden}
.compare section {min-width:0;min-height:0;display:flex;flex-direction:column}
.compare section+section {border-left:1px solid #dfe6ef}
.compare header {padding:8px 12px;background:#f5f7fa;color:#263b57;font-weight:600;border-bottom:1px solid #dfe6ef}
.value {padding:12px;overflow-wrap:anywhere}
.value img {max-width:100%;max-height:230px;object-fit:contain}
.value pre {margin:0;padding:3px 4px;font:13px/1.6 ui-monospace,monospace;white-space:pre-wrap}
.changed {background:#fff1ed;color:#8b351c}
section+section .changed {background:#e7f8ee;color:#146540}
.notice,.draft-nav .warn,.warn {color:#925113;overflow-wrap:anywhere}
.notice {background:#fff6e8;padding:9px 12px;border-radius:4px}
@media(max-width:740px){
  .draft-body{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);height:54vh}
  .draft-body aside{display:flex;overflow-x:auto;padding:6px 0;border:0}
  .draft-body aside button{min-width:175px}
  .draft-body main{padding:8px 0}
  .compare{grid-template-columns:1fr;grid-template-rows:1fr 1fr}
  .compare section+section{border-left:none;border-top:1px solid #dfe6ef}
}
</style>
<!-- end -->
