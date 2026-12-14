<!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { projectSources } from '../../../dev/ai-client/src/project-sources.mjs';
import { sourceVariables } from './project-source-panel.js';

// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
import InspectorSurface from './InspectorSurface.vue';
const props = defineProps({bindings:Object, api:Function, save:Function, embedded:Boolean, returnToPicker:Boolean, pending:Boolean});
const emit = defineEmits(['close','saved','cancel']);
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
import ResourceListToolbar from './ResourceListToolbar.vue';
const search = ref('');
const creating = ref(false);
function startCreate() {
  search.value = '';
  selected.value = [];
  creating.value = true;
}
// end
// end
const capabilities = [
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  ['redis', 'Redis 查询'],
  ['mongo', 'MongoDB 查询'],
// end
  ['sql', 'SQL 查询'],
  ['calculation', '请求式计算'],
// end
  ['point', '实时点位'],
  ['history', '历史数据'],
  ['liveAlarm', '实时报警'],
  ['alarmArchive', '历史报警'],
];
const registered = computed(() => projectSources(props.bindings));
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
import ResourceListState from './ResourceListState.vue';
const rows = ref([...registered.value]);
const listSearch = ref('');
const filteredRows = computed(() => rows.value.filter(row =>
  [row.source, row.appId].join(' ').toLowerCase().includes(listSearch.value.trim().toLowerCase())));
// end
const candidates = ref([]);
const selected = ref([]);
const loading = ref(true);
const saving = ref(false);
const loadError = ref('');
const saveError = ref('');
const additions = computed(() => {
  const added = new Set(rows.value.map(row => row.appId));
  return candidates.value.filter(row => !added.has(row.appId));
});
const visibleIds = computed(() => new Set(candidates.value.map(row => row.appId)));
const hasChanges = computed(() => {
  const prior = new Set(registered.value.map(row => row.appId));
  return rows.value.length !== prior.size || rows.value.some(row => !prior.has(row.appId));
});
const legacyAlarm = computed(() => !Array.isArray(props.bindings.dataSources) && props.bindings.alarm);
const legacyAlarmName = computed(() => legacyAlarm.value && [...new Set([
  legacyAlarm.value.serverId || legacyAlarm.value.source, legacyAlarm.value.alias, legacyAlarm.value.tag,
].filter(Boolean))].join(' / '));
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
const detail = ref(null);
const detailOpen = computed({get:() => Boolean(detail.value), set:open => { if (!open) detail.value = null; }});
const repeatedNames = computed(() => {
  const seen = new Set(), repeated = new Set();
  for (const source of new Map([...rows.value, ...candidates.value].map(row => [row.appId, row])).values()) {
    if (seen.has(source.source)) repeated.add(source.source);
    seen.add(source.source);
  }
  return repeated;
});
function supportedCapabilities(row) {
  return capabilities.filter(([key]) => row[key]).map(([key, label]) =>
    key === 'point' && row.point.realtime === false ? '点位目录' : label).join('、') || '暂无';
}
// end
const confirmedReplacement = ref(false);
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
const nextLiveSources = computed(() => rows.value.filter(row => row.liveAlarm));
// end
watch(() => JSON.stringify(nextLiveSources.value.map(row => row.appId).sort()), () => {
  confirmedReplacement.value = false;
});
const canMigrate = computed(() => !Array.isArray(props.bindings.dataSources) && (registered.value.length > 0 || !!legacyAlarm.value));
const canSave = computed(() => (hasChanges.value || canMigrate.value)
  && (!legacyAlarm.value || confirmedReplacement.value));
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
const visibleCandidates = computed(() => additions.value.filter(row => [row.source, row.appId].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())));
const modified = computed(() => Boolean(hasChanges.value || confirmedReplacement.value));
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const unavailableSources = computed(() => loading.value || loadError.value ? [] :
  rows.value.filter(row => !visibleIds.value.has(row.appId)));
const issue = computed(() => loadError.value || saveError.value ||
  (unavailableSources.value.length ? unavailableSources.value.length + ' 个数据源当前不可选' : ''));
defineExpose({modified, saving, issue});
// end
// end
function referencedNames(row) {
  return sourceVariables(props.bindings, row).map(variable => variable.alias).join('、');
}
async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const result = await props.api('/project-data-sources', 'GET');
    if (!Array.isArray(result.availableSources)) throw Error('当前工程服务尚未提供多数据源目录。');
    candidates.value = result.availableSources;
    if (!Array.isArray(props.bindings.dataSources)) {
      rows.value = rows.value.map(row => candidates.value.find(candidate =>
        candidate.appId === row.appId && candidate.projectId === row.projectId) || row);
    }
  } catch (error) { loadError.value = error.message; }
  finally { loading.value = false; }
}
onMounted(load);
function add() {
  const ids = new Set(selected.value);
  rows.value.push(...additions.value.filter(row => ids.has(row.appId)));
  selected.value = [];
  creating.value = false;
  saveError.value = '';
}
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
function cancel() {
  rows.value = [...registered.value];
  confirmedReplacement.value = false;
  saveError.value = '';
  if (!props.embedded || props.returnToPicker) emit(props.embedded ? 'cancel' : 'close');
}
function remove(row) {
// end
  if (sourceVariables(props.bindings, row).length) return;
  rows.value = rows.value.filter(other => other.appId !== row.appId);
  saveError.value = '';
}
async function apply() {
  if (saving.value || !canSave.value) return;

  saving.value = true;
  saveError.value = '';
  try {
    await props.save(rows.value, Boolean(legacyAlarm.value && confirmedReplacement.value));
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
    confirmedReplacement.value = false;
    emit(props.embedded ? 'saved' : 'close');
// end
  } catch (error) { saveError.value = error.message; }
  finally { saving.value = false; }
}
</script>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<template>
  <InspectorSurface :embedded="embedded" :model-value="true" title="数据源管理" width="min(850px, 94vw)"
    append-to-body :close-on-click-modal="false" :show-close="!saving" :close-on-press-escape="!saving" @close="emit('close')">
<!-- modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <ResourceListToolbar v-model="listSearch" label="数据源" placeholder="搜索数据源名称或实例 ID" :count="rows.length" unit="个数据源" :disabled="saving || pending" @create="startCreate"/>
    <el-alert v-if="loadError && rows.length" type="warning" :closable="false" show-icon>
      <template #title>可用数据源读取失败 <el-button link type="primary" @click="load">重新加载</el-button></template>
      {{ loadError }}
    </el-alert>
<!-- end -->
    <!-- end -->
    <p v-if="canMigrate" class="hint">清单已汇集原工程变量和已配置的来源。保存后可按各数据源支持的能力使用。</p>
    <div v-if="legacyAlarm" class="legacy-alarm">
      <p>原预置报警绑定：{{ legacyAlarmName || '预置报警源' }}</p>
      <p>切换后的实时报警订阅：{{ nextLiveSources.length ? nextLiveSources.map(row => row.source + ' · ' + row.appId).join('、') : '无订阅来源' }}</p>
      <el-checkbox v-model="confirmedReplacement" :disabled="saving">切换为工程来源清单并解除旧报警绑定</el-checkbox>
    </div>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <el-table class="kf-resource-table" :data="filteredRows" row-key="appId" max-height="385">
      <template #empty>
        <ResourceListState v-if="rows.length" kind="search" title="没有匹配的数据源" action="清除筛选" @action="listSearch = ''"/>
        <ResourceListState v-else-if="loading" kind="loading" title="正在读取可用数据源…"/>
        <ResourceListState v-else-if="loadError" kind="error" title="可用数据源读取失败" :description="loadError" action="重新加载" @action="load"/>
        <ResourceListState v-else title="尚未添加数据源" description="点击「新建」选择要接入的数据源。"/>
      </template>
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
      <el-table-column label="数据源名称" min-width="145" show-overflow-tooltip>
        <template #default="{row}">{{ row.source }}
          <small v-if="repeatedNames.has(row.source)">{{ row.appId }}</small>
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <em v-if="!loading && !loadError && !visibleIds.has(row.appId)"
              class="unavailable" :title="row.source + ' 当前不可选'">当前不可选</em>
          <!-- end -->
        </template>
      </el-table-column>
      <el-table-column label="关联变量" width="90">
        <template #default="{row}"><span :title="referencedNames(row)">{{ sourceVariables(bindings, row).length }} 个</span></template>
      </el-table-column>
      <el-table-column label="操作" width="118">
        <template #default="{row}">
          <div class="source-actions">
          <el-button link type="primary" @click="detail = row">详情</el-button>
          <span :title="referencedNames(row) ? '请先换绑或删除变量：' + referencedNames(row) : ''">
            <el-button link :disabled="saving || !!referencedNames(row)" :aria-label="'移除 ' + row.source" @click="remove(row)">移除</el-button>
          </span>
          </div>
        </template>
      </el-table-column>
<!-- end -->
    </el-table>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<!-- modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <el-dialog v-model="creating" class="project-resource-dialog kf-resource-create" title="新建数据源" width="min(540px,94vw)"
      append-to-body destroy-on-close :close-on-click-modal="false" @closed="selected = []">
<!-- end -->
    <section class="add-sources">
        <el-input v-model="search" clearable aria-label="搜索可用数据源" placeholder="搜索名称或实例 ID">
          <template #prefix><i-ep-search aria-hidden="true"/></template>
        </el-input>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
        <ResourceListState v-if="loading" kind="loading" title="正在读取可用数据源…"/>
        <ResourceListState v-else-if="loadError" kind="error" title="可用数据源读取失败" :description="loadError" action="重新加载" @action="load"/>
<!-- end -->
    <el-checkbox-group v-else-if="visibleCandidates.length" v-model="selected" aria-label="可接入来源">
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
          <div v-for="row in visibleCandidates" :key="row.appId" class="source-choice">
            <el-checkbox :value="row.appId">
              <strong>{{ row.source }}</strong>
              <small v-if="repeatedNames.has(row.source)">{{ row.appId }}</small>
            </el-checkbox>
            <el-button link :aria-label="row.source + '详情'" @click="detail = row">详情</el-button>
          </div>
<!-- end -->
        </el-checkbox-group>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
        <ResourceListState v-else-if="additions.length" kind="search" title="没有匹配的数据源" action="清除筛选" @action="search = ''"/>
        <ResourceListState v-else title="没有可添加的数据源"/>
<!-- end -->
      </section>
      <template #footer>
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <span class="selected-count" aria-live="polite">已选 {{ selected.length }} 个数据源</span>
        <el-button @click="creating = false">取消</el-button>
        <!-- end -->
        <el-button type="primary" :disabled="!selected.length || loading || !!loadError || pending" @click="add">添加到清单</el-button>
      </template>
    </el-dialog>
<!-- end -->
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <el-dialog v-model="detailOpen" :title="detail?.source || '数据源详情'" class="project-resource-dialog kf-resource-create"
      width="min(440px,94vw)" append-to-body destroy-on-close>
      <dl v-if="detail" class="source-facts">
        <dt>实例 ID</dt><dd>{{ detail.appId }}</dd>
        <dt>支持能力</dt><dd>{{ supportedCapabilities(detail) }}</dd>
        <dt>关联变量</dt><dd>{{ referencedNames(detail) || '暂无' }}</dd>
      </dl>
    </el-dialog>
<!-- end -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <div v-if="saveError" class="save-error" role="alert">{{ saveError }}</div>
    <!-- end -->
    <template #footer>
      <el-button v-if="!embedded || modified || returnToPicker" :disabled="saving" @click="cancel">取消</el-button>
      <el-button v-if="!embedded || canMigrate || hasChanges || returnToPicker" type="primary" :loading="saving"
        :disabled="pending || loading || !!loadError || !canSave"
        @click="apply">{{ returnToPicker ? '保存并返回选点' : '保存到工程草稿' }}</el-button>
    </template>
  </InspectorSurface>
</template>
<!-- end -->
<style scoped>
/* modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 */
.add-sources .el-checkbox-group {display:grid;margin-top:10px;max-height:min(48vh,360px);overflow:auto}
.add-sources .el-checkbox {height:auto;min-height:44px;margin:0;padding:6px 8px;border-bottom:1px solid var(--el-border-color-lighter)}
.add-sources .el-checkbox :deep(.el-checkbox__label) {min-width:0}
.add-sources strong {font-weight:500}
.add-sources p {margin:22px 0;text-align:center;color:var(--el-text-color-secondary)}
/* end */
.legacy-alarm { padding:8px 12px; margin:10px 0; border-left:3px solid var(--el-color-warning); background:var(--el-color-warning-light-9); }
.legacy-alarm p { margin:2px 0; overflow-wrap:anywhere; }
small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--el-text-color-secondary); }
em, [role=alert] { color:var(--el-color-warning-dark-2); font-style:normal; }
.hint { margin:10px 0; font-size:13px; line-height:1.6; color:var(--el-text-color-secondary); }
/* modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 */
.source-choice {display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--el-border-color-lighter)}
.source-choice .el-checkbox {flex:1;min-width:0;min-height:38px;border:0}
.source-choice strong,.source-choice small {white-space:normal;overflow-wrap:anywhere}
.source-choice .el-button {margin-right:8px;color:var(--el-text-color-secondary)}
.source-choice .el-button:hover,.source-choice .el-button:focus-visible {color:var(--el-color-primary)}
.source-facts {display:grid;grid-template-columns:5em 1fr;gap:14px;margin:4px 0;font-size:14px;line-height:1.6}
.source-facts dt {color:var(--el-text-color-secondary)}
.source-facts dd {margin:0;overflow-wrap:anywhere}
.kf-resource-table em {margin-left:6px}
.source-actions {display:flex;align-items:center;gap:10px;white-space:nowrap}
.source-actions .el-button.is-link {min-height:24px;height:auto;padding:0}
@media (hover:hover) {
  .source-choice:not(:hover):not(:focus-within) .el-button {opacity:0}
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.selected-count { float: left; color: #54647b; font-size: 13px; line-height: 32px; }
.save-error { position: sticky; bottom: 0; padding: 8px 12px; background: #fff4f0; z-index: 2; }
.kf-resource-table .unavailable {
  display: block;
  margin-left: 0;
  font-size: 12px;
  line-height: 18px;
  color: #a72d20;
}
@media (max-width: 440px) {
  .selected-count { display: block; float: none; text-align: left; }
}
/* end */
</style>
<!-- end -->
