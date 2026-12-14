<!-- modified by jinlong.feng at 2026-12-02 工程变量维护 -->
<script setup>
import {computed, onMounted, ref, shallowRef, watch} from 'vue';
import {ElMessage} from 'element-plus';
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
import {projectPageLayout, variableUsage} from './variable-usage.js';
// end

// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
import InspectorSurface from './InspectorSurface.vue';
// end
const props = defineProps({embedded:Boolean, pending:Boolean, variable:Object, files:Object, api:Function, save:Function, revision:String});
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import {registeredPointChoices, sourceOptionLabel} from './project-source-panel.js';
const emit = defineEmits(['close', 'manage-sources']);
// end
const mode = ref('inspect'), saved = shallowRef(null), sources = ref([]), source = ref(''), points = ref([]), pointRef = ref('');
const loading = ref(false), saving = ref(false), error = ref('');
const current = computed(() => saved.value?.bindings.variables?.find(p => p.alias === props.variable.alias));
const target = computed(() => points.value.find(p => p.ref === pointRef.value));
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
function describeUsage(title, files) {
  const layout = projectPageLayout(files);
  const pages = new Map(layout.pages?.map(page => [page.file, page.title]) || [[layout.home, '首页']]);
  const rows = variableUsage(files, props.variable.alias).map(row => ({
    ...row,
    page: pages.get(row.file),
    type: row.file === layout.entry ? '入口' : row.file.endsWith('.vue') ? '组件' : '脚本',
  }));
  const known = rows.filter(row => row.lines.length || row.indirect);
  return {title, rows, files: known.length, pages: known.filter(row => row.page).length};
}
const locations = computed(() => {
  const working = props.files || {};
  const sections = [describeUsage('当前编辑内容', working)];
  const savedFiles = saved.value?.files;
  if (savedFiles && Object.keys({...savedFiles, ...working}).some(path =>
      /\.(vue|js)$/.test(path) && savedFiles[path] !== working[path])) {
    sections.push(describeUsage('已保存草稿', savedFiles));
  }
  return sections;
});
const impactTitle = computed(() => ({
  inspect:'引用位置', delete:'删除影响范围', rebind:'换绑影响范围',
})[mode.value]);
// end
const usedPoints = computed(() => new Set((saved.value?.bindings.variables || []).filter(p => p.alias !== props.variable.alias)
  .map(p => JSON.stringify([p.sourceId, p.tag]))));
function unavailable(point) {
  if (point.ref === current.value?.ref) return '当前绑定';
  if (point.ambiguous) return '来源内同名';
  if (usedPoints.value.has(JSON.stringify([point.sourceId, point.tag]))) return '已被其他变量绑定';
  return '';
}
async function readDraft() {
  try {
    const draft = await props.api('', 'GET');
    if (draft.revision !== props.revision || !draft.bindings.variables?.some(p => p.alias === props.variable.alias && p.ref === props.variable.ref)) {
      throw Error('工程草稿已变化，请重新打开工程后核对。');
    }
    saved.value = draft;
  } catch (err) { error.value = err.message; }
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
}
onMounted(readDraft);
watch(() => props.revision, async () => {
  if (!props.embedded || saving.value) return;
  await readDraft();
  if (mode.value === 'rebind') await chooseBinding();
});
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
defineExpose({saving, issue:error, editing:computed(() => mode.value !== 'inspect')});
// end
// end
let requestId = 0;
async function loadPoints(id) {
  const request = ++requestId;
  points.value = []; pointRef.value = ''; error.value = '';
  if (!id) { loading.value = false; return; }
  loading.value = true;
  try {
    const result = await props.api('/variable-directory?source=' + encodeURIComponent(id),'GET');
    if (request === requestId) points.value = result;
  } catch (err) { if (request === requestId) error.value = err.message; }
  finally { if (request === requestId) loading.value = false; }
}
watch(source, loadPoints);
async function chooseBinding() {
  mode.value = 'rebind'; error.value = ''; loading.value = true;
  const request = ++requestId;
  try {
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    const result = registeredPointChoices(saved.value.bindings, await props.api('/variable-directory', 'GET'));
    // end
    if (request !== requestId) return;
    sources.value = result;
    source.value = result.find(item => item.id === current.value.sourceId)?.id || result[0]?.id || '';
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    if (!result.length) error.value = '工程内没有当前账号可读的实时点来源。';
    // end
  } catch (err) { if (request === requestId) error.value = err.message; }
  finally { if (request === requestId) loading.value = false; }
}
function back() {
  ++requestId; mode.value = 'inspect'; source.value = ''; points.value = []; pointRef.value = ''; error.value = '';
}
async function commit() {
  if (saving.value || !current.value || (mode.value === 'rebind' && (!target.value || unavailable(target.value)))) return;
  saving.value = true; error.value = '';
  try {
    await props.save(saved.value, current.value, mode.value === 'delete' ? null : target.value);
    ElMessage.success(mode.value === 'delete' ? '已从工程草稿删除变量' : '新绑定已保存到工程草稿');
    emit('close');
  } catch (err) { error.value = err.message; }
  finally { saving.value = false; }
}
</script>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<template>
  <InspectorSurface :embedded="embedded" :model-value="true" title="维护工程变量" append-to-body align-center
    width="min(610px, calc(100vw - 24px))" :close-on-click-modal="false" :close-on-press-escape="!saving"
    :show-close="!saving" @close="emit('close')">
    <div class="variable-maintenance">
      <header><strong>{{ variable.alias }}</strong><span>当前绑定</span><code>{{ variable.source }} / {{ variable.group }} / {{ variable.tag }}</code></header>
      <p v-if="embedded && variable.label">{{variable.label}}</p>
      <p v-if="error" role="alert" class="failure">{{ error }}</p>
      <p v-if="!saved && !error" role="status">正在核对工程草稿…</p>
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <section aria-label="引用位置">
        <h3>{{ impactTitle }}</h3>
        <p v-if="mode === 'rebind'" class="impact-note">
          {{ target ? '将改为读取 ' + target.source + ' / ' + target.tag + '。' : '' }}新绑定会影响下列引用，工程源码保持不变。
        </p>
        <p v-if="mode === 'delete'" class="impact-note failure">删除后，下列引用将无法读取「{{ variable.alias }}」。源码会保留，已部署版本在下次部署前继续使用原绑定。</p>
        <div v-for="section in locations" :key="section.title" class="impact-list">
          <h4>{{ section.title }}
            <span v-if="section.files">{{ section.pages }} 个页面 · {{ section.files }} 个文件</span>
          </h4>
          <p v-if="!section.rows.length">未发现静态引用。</p>
          <ul v-else class="locations">
            <li v-for="item in section.rows" :key="item.file">
              <span class="file-kind">{{ item.page ? '页面 · ' + item.page : item.type }}</span>
              <code>{{ item.file }}</code>
              <span v-if="item.lines.length">直接引用 · 第 {{ item.lines.join('、') }} 行</span>
              <span v-else-if="item.indirect">间接依赖</span>
              <span v-if="item.warning" class="failure">需核对 · {{ item.warning }}</span>
            </li>
          </ul>
        </div>
      </section>
      <!-- end -->
      <div v-if="mode === 'rebind'" class="target">
<!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
        <h3>新绑定</h3>
        <el-button v-if="!loading && !sources.length" link type="primary" @click="emit('manage-sources')">管理工程数据源</el-button>
        <!-- end -->
        <label>数据源
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <el-select v-model="source" aria-label="目标数据源" filterable :aria-invalid="!!error && !sources.length" :class="{invalid: error && !sources.length}" :disabled="saving || !sources.length">
          <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
            <el-option v-for="item in sources" :key="item.id" :value="item.id" :label="sourceOptionLabel(item, sources)"/>
            <!-- end -->
          </el-select>
        </label>
        <label>目标点位
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <el-select-v2 v-model="pointRef" aria-label="目标点位" filterable :loading="loading" :disabled="saving || loading || !points.length"
            :aria-invalid="!!error && !!sources.length" :class="{invalid: error && sources.length}"
            placeholder="搜索分组或点名" :options="points.map(p => ({value:p.ref, label:[p.group, p.tag, p.label !== p.tag ? p.label : '', unavailable(p)].filter(Boolean).join(' / '), disabled:!!unavailable(p)}))"/>
          <!-- end -->
        </label>
        <!-- modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口 -->
        <p>工程变量名保留为 <code>{{ variable.alias }}</code>。保存后可在「草稿联调」中核对，发布部署后运行页生效。</p>
        <!-- end -->
      </div>
    </div>
    <template #footer>
      <div class="maintenance-actions" v-if="mode === 'inspect'">
        <el-button plain type="danger" :disabled="!saved" @click="mode='delete'">删除变量</el-button>
        <el-button @click="emit('close')">关闭</el-button>
        <el-button type="primary" :disabled="!saved" @click="chooseBinding">更换绑定</el-button>
      </div>
      <div v-else class="maintenance-actions">
        <el-button :disabled="saving" @click="back">取消</el-button>
        <el-button :type="mode === 'delete' ? 'danger' : 'primary'" :loading="saving"
          :disabled="pending || !saved || (mode === 'rebind' && (!target || !!unavailable(target)))" @click="commit">
          {{ mode === 'delete' ? '确认删除变量' : '保存新绑定' }}
        </el-button>
      </div>
    </template>
  </InspectorSurface>
</template>
<!-- end -->
<style scoped>
.variable-maintenance {display:grid; gap:16px; max-height:62dvh; overflow:auto; font-size:13px; color:var(--el-text-color-regular)}
.variable-maintenance header {display:flex; align-items:baseline; flex-wrap:wrap; gap:8px 12px; padding:12px; background:var(--el-fill-color-light)}
.variable-maintenance header strong {font-size:16px;color:var(--el-text-color-primary)}
.variable-maintenance h3,.variable-maintenance h4 {margin:0 0 8px}
.variable-maintenance p {margin:6px 0;line-height:1.6}
.locations {margin:0; padding:0; list-style:none}
.locations li {display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; padding:7px 0; border-bottom:1px solid var(--el-border-color-lighter)}
.locations code {margin-right:auto; overflow-wrap:anywhere}
.locations span {font-size:12px}
.target {display:grid; gap:10px}
.target label {display:grid; grid-template-columns:70px minmax(0,1fr); align-items:center}
.failure {color:#9c401f}
.maintenance-actions {display:flex; justify-content:flex-end; gap:8px}
.maintenance-actions .el-button {margin-left:0}
.maintenance-actions .el-button--danger:first-child {margin-right:auto}
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.inspector-surface .variable-maintenance { max-height: none; overflow: visible; }
.variable-maintenance { grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
.variable-maintenance header { border-radius: 7px; }
.impact-note { background: #eff5ff; padding: 9px 12px; border-radius: 6px; }
.impact-note.failure { background: #fff4f0; }
.impact-list + .impact-list { margin-top: 16px; }
.impact-list h4 { display: flex; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.impact-list h4 span { font-weight: 400; font-size: 12px; color: #62728b; }
.file-kind { color: #285caa; padding: 1px 6px; background: #edf4ff; border-radius: 4px; }
.variable-maintenance .invalid :deep(.el-select__wrapper) { box-shadow: inset 0 0 0 1px #cb5945; }
.maintenance-actions { flex-wrap: wrap; width: 100%; }
@media (max-width: 460px) {
  .maintenance-actions { gap: 4px; }
  .maintenance-actions .el-button { padding-inline: 8px; }
}
/* end */
</style>
<!-- end -->
