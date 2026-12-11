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
const rows = ref([...registered.value]);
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
defineExpose({modified, saving});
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
    <ResourceListToolbar :count="rows.length" unit="个数据源" :disabled="saving || pending" @create="startCreate"/>
    <div v-if="loadError && rows.length" role="alert">{{ loadError }} <el-button link @click="load">重试</el-button></div>
<!-- end -->
    <p v-if="canMigrate" class="hint">清单已汇集原工程变量和已配置的来源。保存后可按各数据源支持的能力使用。</p>
    <div v-if="legacyAlarm" class="legacy-alarm">
      <p>原预置报警绑定：{{ legacyAlarmName || '预置报警源' }}</p>
      <p>切换后的实时报警订阅：{{ nextLiveSources.length ? nextLiveSources.map(row => row.source + ' · ' + row.appId).join('、') : '无订阅来源' }}</p>
      <el-checkbox v-model="confirmedReplacement" :disabled="saving">切换为工程来源清单并解除旧报警绑定</el-checkbox>
    </div>
    <el-table :data="rows" row-key="appId" max-height="385" empty-text="尚未添加工程数据源">
      <el-table-column label="工程数据源" min-width="155">
        <template #default="{row}"><span>{{ row.source }}</span><small :title="row.appId">{{ row.appId }}</small>
          <em v-if="!loading && !loadError && !visibleIds.has(row.appId)">当前不可选</em></template>
      </el-table-column>
      <el-table-column label="支持能力" min-width="160">
        <template #default="{row}">{{ capabilities.filter(([key]) => row[key]).map(([key,label]) => key === 'point' && row.point.realtime === false ? '点位目录' : label).join('、') }}</template>
      </el-table-column>
      <el-table-column label="工程变量" width="95">
        <template #default="{row}"><span :title="referencedNames(row)">{{ sourceVariables(bindings, row).length }} 个</span></template>
      </el-table-column>
      <el-table-column label="操作" width="72">
        <template #default="{row}">
          <span :title="referencedNames(row) ? '请先换绑或删除变量：' + referencedNames(row) : ''">
            <el-button link type="primary" :disabled="saving || !!referencedNames(row)" :aria-label="'移除 ' + row.source" @click="remove(row)">移除</el-button>
          </span>
        </template>
      </el-table-column>
    </el-table>
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<!-- modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 -->
    <el-dialog v-model="creating" class="project-resource-dialog" title="新建数据源" width="min(540px,94vw)"
      append-to-body destroy-on-close :close-on-click-modal="false" @closed="selected = []">
      <section class="add-sources">
        <el-input v-model="search" clearable aria-label="搜索可用数据源" placeholder="搜索名称或实例 ID">
          <template #prefix><i-ep-search aria-hidden="true"/></template>
        </el-input>
        <p v-if="loading" role="status">正在读取可用数据源…</p>
        <p v-else-if="loadError" role="alert">{{ loadError }} <el-button link type="primary" @click="load">重试</el-button></p>
        <el-checkbox-group v-else-if="visibleCandidates.length" v-model="selected" aria-label="可接入来源">
          <el-checkbox v-for="row in visibleCandidates" :key="row.appId" :value="row.appId">
            <strong>{{ row.source }}</strong><small>{{ row.appId }} · {{ capabilities.filter(([key]) => row[key]).map(([,label]) => label).join('、') }}</small>
          </el-checkbox>
        </el-checkbox-group>
        <p v-else>{{ search.trim() ? '没有匹配的数据源' : '没有可添加的数据源' }}</p>
      </section>
      <template #footer>
        <el-button @click="creating = false">取消</el-button>
        <el-button type="primary" :disabled="!selected.length || loading || !!loadError || pending" @click="add">添加到清单</el-button>
      </template>
    </el-dialog>
<!-- end -->
<!-- end -->
    <div v-if="saveError" role="alert">{{ saveError }}</div>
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
</style>
<!-- end -->
