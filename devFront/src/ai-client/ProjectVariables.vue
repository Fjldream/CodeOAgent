<!-- modified by jinlong.feng at 2026-12-02 智能客户端工程变量 -->
<script setup>
import { computed, h, nextTick, ref, watch } from "vue";
// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
import { capabilityExample } from "../../../dev/ai-client/src/capability-catalog.mjs";
// end
import { ElMessage, ElMessageBox } from "element-plus";
// modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
import {
  ArrowLeft,
  CopyDocument,
  DocumentCopy,
  Folder,
  FolderOpened,
  Grid,
  List,
  Plus,
  Search,
  Warning,
} from "@element-plus/icons-vue";
// end

// modified by jinlong.feng at 2026-12-02 工程变量维护
import VariableMaintenance from "./VariableMaintenance.vue";
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
import {ElDialog} from 'element-plus';
import ResourceListState from './ResourceListState.vue';
import ResourceListToolbar from './ResourceListToolbar.vue';
const props = defineProps({
  active:{type:Boolean,default:true},
// end
  embedded:Boolean, pending:Boolean, bindings: Object, files: Object, revision: String, api: Function, save: Function, maintain: Function,
});
const managedVariable = ref(null);
// end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
const rows = computed(() => props.bindings.variables || []);
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import {projectSources} from '../../../dev/ai-client/src/project-sources.mjs';
import {registeredPointChoices, sourceOptionLabel} from './project-source-panel.js';
const emit = defineEmits(['manage-sources']);
const historySources = computed(() => projectSources(props.bindings).filter(row => row.history));
const hasHistory = point => Array.isArray(props.bindings.dataSources)
  ? historySources.value.length > 0
  : Object.hasOwn(props.bindings, 'historySource') ? Boolean(props.bindings.historySource) : point.history;
// end
// end
const adding = ref(false),
  sources = ref([]),
  source = ref(""),
  points = ref([]),
  group = ref(""),
  search = ref("");
const selected = ref([]),
  pasted = ref(""),
  feedback = ref(null),
  problem = ref(""),
  busy = ref(false),
  saving = ref(false);
// modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
const pointTableLoaded = ref(false);
// end
// modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
const view = ref("browse");
const librarySource = ref("");
const librarySources = computed(() =>
  Array.from(
    new Map(
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      rows.value.map((p) => [p.sourceId, { id: p.sourceId, name: p.source, appId: p.appId }]),
      // end
    ).values(),
  ),
);
const sourceOptions = computed(() =>
  adding.value ? sources.value : librarySources.value,
);
const currentSource = computed({
  get: () => (adding.value ? source.value : librarySource.value),
  set(id) {
    group.value = "";
    if (adding.value) {
      source.value = id;
      load();
    } else librarySource.value = id;
  },
});
const sourceRows = computed(() =>
  adding.value
    ? points.value
    : rows.value.filter(
        (p) => !librarySource.value || p.sourceId === librarySource.value,
      ),
);
const groups = computed(() => {
  const counts = new Map();
  for (const point of sourceRows.value)
    counts.set(point.group, (counts.get(point.group) || 0) + 1);
  return Array.from(counts, ([name, count]) => ({ name, count }));
});
const types = {
  1: "布尔",
  2: "数值",
  3: "数值",
  4: "数值",
  5: "字符串",
  6: "数值",
  11: "字符串",
};
const typeLabel = (point) => types[point.type] || point.type || "—";
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
const sourceLabel = item => sourceOptionLabel(item, sourceOptions.value);
// end
const matches = computed(() => {
  const query = search.value.trim().toLowerCase();
  return sourceRows.value.filter(
    (p) =>
      (!group.value || p.group === group.value) &&
      [p.alias, p.tag, p.label, p.unit, p.type, typeLabel(p)]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
});
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
const registrySearch = ref('');
const registryPage = ref(1);
const registryMatches = computed(() => rows.value.filter(point =>
  (!librarySource.value || point.sourceId === librarySource.value) &&
  [point.alias, point.tag, point.label, point.unit, typeLabel(point)].join(' ').toLowerCase().includes(registrySearch.value.trim().toLowerCase())));
watch([registrySearch, librarySource], () => { registryPage.value = 1; });
watch(() => registryMatches.value.length, length => {
  registryPage.value = Math.min(registryPage.value, Math.max(1, Math.ceil(length / pageSize)));
});
const registryPageRows = computed(() => registryMatches.value.slice((registryPage.value - 1) * pageSize, registryPage.value * pageSize));
const page = ref(1),
// end
  pageSize = 100;
watch([group, search, currentSource, adding], () => {
  page.value = 1;
});
const reviewPage = ref(1);
const reviewRows = computed(() =>
  selected.value.slice(
    (reviewPage.value - 1) * pageSize,
    reviewPage.value * pageSize,
  ),
);
watch(
  () => selected.value.length,
  (length) => {
    reviewPage.value = Math.min(
      reviewPage.value,
      Math.max(1, Math.ceil(length / pageSize)),
    );
  },
);
const pendingFocus = ref(null);
function editConflict(point) {
  const index = selected.value.findIndex((item) => item.ref === point.ref);
  if (index < 0) return;
  pendingFocus.value = point.ref;
  reviewPage.value = Math.floor(index / pageSize) + 1;
  view.value = "review";
}
async function focusConflictInput(field, point) {
  if (!field || pendingFocus.value !== point.ref) return;
  await nextTick();
  if (!field.input?.isConnected || pendingFocus.value !== point.ref) return;
  pendingFocus.value = null;
  field.focus();
  field.select();
}
const visible = computed(() =>
  matches.value.slice((page.value - 1) * pageSize, page.value * pageSize),
);
function browseGroup(name) {
  group.value = name;
  view.value = "browse";
}
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
async function cancelPicker() {
  if (saving.value) return;
  if (props.embedded && (selected.value.length || pasted.value.trim())) {
    try {
      await ElMessageBox.confirm('关闭后将清除尚未添加的点位。', '放弃本次选点？', {
        confirmButtonText:'放弃选点', cancelButtonText:'继续选点', type:'warning'
      });
    } catch { return; }
  }
  returnToList();
}
// end
function returnToList() {
  ++requestNumber;
  adding.value = false;
  busy.value = false;
  view.value = "browse";
  group.value = "";
  search.value = "";
  problem.value = "";
}
// end
const sourcePoint = (p) => JSON.stringify([p.sourceId, p.tag]);
const already = computed(() => new Set(rows.value.map(sourcePoint)));
const selectedRefs = computed(() => new Set(selected.value.map((p) => p.ref)));
const available = computed(() =>
  matches.value.filter(
    (p) => !already.value.has(sourcePoint(p)) && !p.ambiguous,
  ),
);
const allChecked = computed(
  () =>
    available.value.length &&
    available.value.every((p) => selectedRefs.value.has(p.ref)),
);
const aliasKey = (alias) => alias.trim().normalize("NFC").toLowerCase();
const aliasProblems = computed(() => {
  const counts = new Map(),
    issues = new Map();
  for (const point of [...rows.value, ...selected.value]) {
    const key = aliasKey(point.alias);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const point of selected.value) {
    const key = aliasKey(point.alias);
    if (!key || key.length > 128 || /[\x00-\x1f]/u.test(key))
      issues.set(point.ref, "变量名无效");
    else if (counts.get(key) > 1)
      issues.set(point.ref, "变量同名，请修改引用名");
  }
  return issues;
});
let requestNumber = 0;
async function open() {
  const current = ++requestNumber;
  // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
  pointTableLoaded.value = false;
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  const previousSource = source.value;
  recentSourceIds.value = [];
  // end
  // modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
  view.value = "browse";
  // end
  adding.value = true;
  busy.value = true;
  problem.value = "";
  feedback.value = null;
  selected.value = [];
  sources.value = [];
  source.value = "";
  points.value = [];
  group.value = "";
  search.value = "";
  pasted.value = "";
  try {
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
    const choices = registeredPointChoices(props.bindings, await props.api("/variable-directory", "GET"));
    // end
    if (current !== requestNumber) return;
    sources.value = choices;
    source.value =
      choices.find((item) => item.id === previousSource)?.id ||
      choices[0]?.id ||
      "";
    if (source.value) await load();
  } catch (e) {
    if (current === requestNumber) problem.value = e.message;
  } finally {
    if (current === requestNumber) busy.value = false;
  }
}
async function load() {
  const current = ++requestNumber;
  // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
  pointTableLoaded.value = false;
  // end
  group.value = "";
  search.value = "";
  points.value = [];
  feedback.value = null;
  problem.value = "";
  busy.value = true;
  try {
    const result = await props.api(
      "/variable-directory?source=" + encodeURIComponent(source.value),
      "GET",
    );
    // modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
    if (current === requestNumber) {
      points.value = result;
      pointTableLoaded.value = true;
    }
    // end
  } catch (e) {
    if (current === requestNumber) problem.value = e.message;
  } finally {
    if (current === requestNumber) busy.value = false;
  }
}
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
const maintenance = ref();
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const selectedCount = computed(() => selected.value.length);
const issue = computed(() => {
  if (!adding.value) return maintenance.value?.issue;
  return problem.value || (aliasProblems.value.size ? aliasProblems.value.size + ' 项变量名待处理' : '');
});
const recentSourceIds = ref([]);
const recentSources = computed(() => sources.value.filter(item => recentSourceIds.value.includes(item.id)));
function showNewSource(item) {
  recentSourceIds.value = [];
  view.value = 'browse';
  if (source.value !== item.id) currentSource.value = item.id;
}
function fixFirstAlias() {
  const point = selected.value.find(item => aliasProblems.value.has(item.ref));
  if (point) editConflict(point);
}
// end
const unfinished = computed(() => (adding.value && Boolean(selected.value.length || pasted.value.trim())) || maintenance.value?.editing);
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
defineExpose({issue, adding, selectedCount, unfinished, saving:computed(() => saving.value || maintenance.value?.saving)});
// end
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
watch(() => props.bindings.dataSources, async (next, previous) => {
  if (!props.embedded || !adding.value) return;
  const current = ++requestNumber;
  const prior = Array.isArray(previous) ? previous : sources.value;
  const previousIds = new Set(prior.map(item => item.appId));
  const added = (next || []).filter(item => !previousIds.has(item.appId)).map(item => item.point?.ref);
  const interrupted = busy.value && !pointTableLoaded.value;
  busy.value = true;
  problem.value = '';
  try {
    const choices = registeredPointChoices(props.bindings, await props.api('/variable-directory', 'GET'));
    if (current !== requestNumber) return;
    sources.value = choices;
    recentSourceIds.value = choices.filter(item => added.includes(item.id)).map(item => item.id);
    // Keep the table mounted when returning to an existing source, including its filters and scroll offset.
    if (!source.value || !choices.some(item => item.id === source.value)) {
      source.value = choices[0]?.id || '';
      if (source.value) await load();
      else { points.value = []; group.value = ''; pointTableLoaded.value = false; }
    } else if (interrupted) await load();
  } catch (error) { if (current === requestNumber) problem.value = error.message; }
  finally { if (current === requestNumber) busy.value = false; }
});
// end
// end
function select(point, on) {
  if (!on) selected.value = selected.value.filter((p) => p.ref !== point.ref);
  else if (
    !already.value.has(sourcePoint(point)) &&
    !selectedRefs.value.has(point.ref) &&
    !point.ambiguous
  )
    selected.value.push({ ...point, alias: point.tag });
}
function selectGroup(on) {
  const refs = new Set(available.value.map((p) => p.ref));
  if (!on) selected.value = selected.value.filter((p) => !refs.has(p.ref));
  else
    selected.value.push(
      ...available.value
        .filter((p) => !selectedRefs.value.has(p.ref))
        .map((p) => ({ ...p, alias: p.tag })),
    );
}
function matchNames() {
  const names = pasted.value
    .split(/\r\n?|\n/u)
    .map((s) => s.trim())
    .filter(Boolean);
  const tags = new Map(),
    seen = new Set(),
    result = [];
  for (const p of points.value) {
    if (!tags.has(p.tag)) tags.set(p.tag, []);
    tags.get(p.tag).push(p);
  }
  let count = 0;
  for (const name of names) {
    const found = tags.get(name) || [];
    let message = "";
    if (seen.has(name)) message = "粘贴重复";
    else if (name.includes("\t")) message = "请只粘贴一列";
    else if (!found.length) message = "当前来源未找到";
    else if (found.length > 1 || found[0].ambiguous)
      message = "来源内同名，无法唯一读取";
    else if (already.value.has(sourcePoint(found[0]))) message = "工程中已有";
    else if (selectedRefs.value.has(found[0].ref)) message = "已在待添加列表";
    else {
      select(found[0], true);
      count++;
    }
    // modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
    if (message) result.push({ name, message });
    // end
    seen.add(name);
  }
  // modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
  feedback.value = { count, issues: result };
  // end
}
async function commit() {
  if (saving.value || !selected.value.length || aliasProblems.value.size)
    return;
  saving.value = true;
  problem.value = "";
  try {
    await props.save(
      selected.value.map(({ alias, sourceId, ref }) => ({
        alias,
        sourceId,
        ref,
      })),
    );
    ElMessage.success("已添加 " + selected.value.length + " 个工程变量");
    // modified by jinlong.feng at 2026-12-02 工程变量面板交互优化
    returnToList();
    // end
    pasted.value = "";
  } catch (e) {
    problem.value = e.message;
  } finally {
    saving.value = false;
  }
}
const snippet = ref("");
// modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单
async function copy(point) {
  snippet.value = capabilityExample("value", point).script;
  await copySnippet();
}
async function copyHistory(point) {
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
// modified by jinlong.feng at 2026-12-10 移除工程公共能力面板
  const sources = historySources.value;
  let sourceId = sources.find(row => row.appId === point.appId)?.appId;
  if (!sourceId && sources.length === 1) sourceId = sources[0].appId;
  if (Array.isArray(props.bindings.dataSources) && !sourceId && sources.length > 1) {
    const selected = ref('');
    try {
      await ElMessageBox({
        title: '选择历史数据源',
        message: () => h('label', ['查询「' + point.alias + '」的数据源 ', h('select', {
          value: selected.value, onChange: event => { selected.value = event.target.value; }
        }, [h('option', {value:'', disabled:true}, '请选择'),
          ...sources.map(row => h('option', {value:row.appId}, row.source + ' · ' + row.appId))])]),
        showCancelButton:true, confirmButtonText:'复制历史查询', cancelButtonText:'取消',
        beforeClose(action, instance, done) {
          if (action !== 'confirm' || selected.value) done();
          else ElMessage.info('请先选择历史数据源');
        }
      });
    } catch { return; }
    if (!historySources.value.some(row => row.appId === selected.value)) return;
    sourceId = selected.value;
  }
// end
  const example = capabilityExample("history", {
    alias: point.alias,
    multiSource: Array.isArray(props.bindings.dataSources),
    sourceId: Array.isArray(props.bindings.dataSources) ? sourceId : undefined,
  });
  // end
  snippet.value = example.script + "\n" + example.template.split("\n").map(line => "// " + line).join("\n");
  await copySnippet();
}
// end
async function copySnippet() {
  try {
    await navigator.clipboard.writeText(snippet.value);
    ElMessage.success("已复制 Vue 引用");
    snippet.value = "";
  } catch {
    ElMessage.info("可从下方复制引用");
  }
}
</script>
<!-- modified by jinlong.feng at 2026-12-02 工程变量面板交互优化 -->
<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<template>
  <section class="variable-workspace" :class="{embedded}" :aria-busy="busy || saving">
    <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <div v-if="embedded" v-show="!managedVariable" class="inspector-library">
    <!-- end -->
      <ResourceListToolbar v-model="registrySearch" label="工程变量" placeholder="搜索变量或点位" :count="rows.length" unit="个变量" :disabled="pending" @create="managedVariable = null; open()">
        <el-select v-model="librarySource" aria-label="筛选数据源" placeholder="全部来源">
          <el-option label="全部来源" value=""/>
          <el-option v-for="item in librarySources" :key="item.id" :label="sourceOptionLabel(item, librarySources)" :value="item.id"/>
        </el-select>
      </ResourceListToolbar>
      <el-table class="kf-resource-table" :data="registryPageRows" highlight-current-row row-key="alias" max-height="385" @row-click="row=>managedVariable=row">
        <template #empty>
          <ResourceListState v-if="rows.length" kind="search" title="没有匹配的工程变量" action="清除筛选" @action="registrySearch = ''; librarySource = ''"/>
          <ResourceListState v-else title="尚未添加工程变量" description="点击「新建」从数据源选择点位。"/>
        </template>
<!-- end -->
    <el-table-column prop="alias" label="变量名" min-width="130" show-overflow-tooltip><template #default="{row}"><button class="inspect-alias" @click="managedVariable=row">{{row.alias}}</button></template></el-table-column>
        <el-table-column prop="tag" label="来源点位" min-width="100" show-overflow-tooltip/>
        <el-table-column label="类型" width="70"><template #default="{row}">{{typeLabel(row)}}</template></el-table-column>
        <!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <el-table-column label="操作" width="166" fixed="right">
          <template #default="{row}">
            <div class="variable-actions">
              <el-button link type="primary" @click.stop="managedVariable=row">查看引用</el-button>
              <el-button link @click.stop="copy(row)">复制</el-button>
              <el-button v-if="hasHistory(row)" link @click.stop="copyHistory(row)">历史</el-button>
            </div>
          </template>
        </el-table-column>
        <!-- end -->
<!-- end -->
      </el-table>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
      <el-pagination v-if="registryMatches.length > pageSize" v-model:current-page="registryPage" :total="registryMatches.length" :page-size="pageSize" layout="prev, pager, next"/>
<!-- end -->
    <el-input v-if="snippet" type="textarea" readonly aria-label="Vue 引用" :model-value="snippet"/>
    </div>
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <component :is="embedded ? ElDialog : 'div'" v-if="!embedded || adding"
      v-bind="embedded ? { modelValue:active, title:'新建工程变量', class:'project-resource-dialog kf-resource-create kf-variable-picker',
        width:'min(880px,94vw)', appendToBody:true, closeOnClickModal:false, closeOnPressEscape:!saving,
        showClose:!saving, beforeClose:cancelPicker } : {}">
    <!-- end -->
      <div class="variable-workspace">
      <div class="work-area">
<!-- end -->
      <aside class="sources">
        <div class="source-picker">
          <label for="kf-variable-source">数据源</label>
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <el-select
            id="kf-variable-source"
            v-model="currentSource"
            aria-label="数据源"
            :disabled="saving || !sourceOptions.length"
            :aria-invalid="!!problem && !pointTableLoaded"
            :class="{ 'invalid-name': problem && !pointTableLoaded }"
            :placeholder="adding ? '选择数据源' : '全部数据源'"
          >
            <el-option v-if="!adding" label="全部数据源" value="" />
            <el-option
              v-for="item in sourceOptions"
              :key="item.id"
              :label="sourceLabel(item)"
              :class="{ 'recent-source-option': adding && recentSourceIds.includes(item.id) }"
              :value="item.id"
            />
          </el-select>
          <!-- end -->
        </div>
        <!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
<!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
<el-button v-if="embedded && adding && sourceOptions.length" link type="primary" @click="emit('manage-sources')">管理工程数据源</el-button>
        <div v-if="active && adding && recentSources.length" class="recent-sources" role="status">
          <span>已新增</span>
          <button v-for="item in recentSources" :key="item.id" type="button"
                  :disabled="saving || busy" :title="'查看 ' + sourceLabel(item) + ' 的点位'"
                  @click="showNewSource(item)">{{ sourceLabel(item) }}</button>
        </div>
<!-- end -->
<!-- end -->
        <div class="group-heading">变量分组</div>
        <nav class="group-list" aria-label="变量分组">
          <button
            type="button"
            :class="{ active: !group }"
            :aria-pressed="!group"
            @click="browseGroup('')"
          >
            <!-- modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类 -->
            <el-icon><Grid /></el-icon><span>全部分组</span>
            <small v-if="!adding || pointTableLoaded">{{ sourceRows.length }}</small>
            <!-- end -->
          </button>
          <button
            v-for="item in groups"
            :key="item.name"
            type="button"
            :class="{ active: group === item.name }"
            :aria-pressed="group === item.name"
            @click="browseGroup(item.name)"
          >
            <el-icon
              ><component :is="group === item.name ? FolderOpened : Folder"
            /></el-icon>
            <span :title="item.name">{{ item.name }}</span
            ><small>{{ item.count }}</small>
          </button>
        </nav>
      </aside>

      <div class="main-pane">
        <div class="pane-tools">
          <div class="pane-heading">
            <button
              v-if="adding && view !== 'browse'"
              type="button"
              class="back"
              aria-label="返回选点"
              @click="view = 'browse'"
            >
              <el-icon><ArrowLeft /></el-icon>
            </button>
            <h3>
              {{
                !adding
                  ? "变量清单"
                  : view === "review"
                    ? "待添加清单"
                    : view === "paste"
                      ? "从 Excel 粘贴"
                      : "快速添加"
              }}
            </h3>
          </div>
          <div class="actions" v-if="view === 'browse'">
            <el-input
              v-model="search"
              class="point-search"
              :prefix-icon="Search"
              clearable
              :aria-label="adding ? '筛选点位' : '搜索变量'"
              :placeholder="adding ? '搜索点名或描述' : '搜索变量或点名'"
            />
            <el-button v-if="!adding" type="primary" :icon="Plus" @click="open"
              >快速添加</el-button
            >
            <!-- modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类 -->
            <el-button
              v-else
              :icon="DocumentCopy"
              :disabled="!pointTableLoaded || saving"
              @click="view = 'paste'"
              >Excel 粘贴</el-button
            >
            <!-- end -->
          </div>
        </div>

<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
        <div v-if="problem && (pointTableLoaded || !adding)" class="error" role="alert">
          <el-icon><Warning/></el-icon>{{ problem }}
        </div>
<!-- end -->
        <div v-if="adding && view === 'paste'" class="paste-pane">
          <label for="kf-variable-paste">点名</label>
          <el-input
            id="kf-variable-paste"
            v-model="pasted"
            aria-label="从 Excel 粘贴一列点名"
            type="textarea"
            :rows="4"
            placeholder="从 Excel 复制一列点名，每行一个，按当前数据源匹配。"
            @input="feedback = null"
          />
          <div class="match-line">
            <!-- modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类 -->
            <el-button
              :disabled="!pasted.trim() || !pointTableLoaded || saving"
              @click="matchNames"
              >匹配点名</el-button
            >
            <!-- end -->
            <span v-if="feedback" aria-live="polite"
              >匹配加入 <b>{{ feedback.count }}</b> 项<span
                v-if="feedback.issues.length"
                >，跳过 {{ feedback.issues.length }} 项</span
              ></span
            >
          </div>
          <ul
            v-if="feedback?.issues.length"
            class="match-errors"
            aria-label="未加入的点名"
          >
            <li v-for="(item, i) in feedback.issues" :key="i">
              <code>{{ item.name }}</code
              ><span>{{ item.message }}</span>
            </li>
          </ul>
        </div>

        <div v-else-if="adding && view === 'review'" class="grid-area">
          <el-table
            :data="reviewRows"
            height="100%"
            row-key="ref"
            empty-text="尚未选择点位"
          >
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
            <el-table-column label="来源点位" min-width="131"
              ><template #default="{ row }"
                ><code>{{ row.tag }}</code
                ><small
                  class="secondary"
                  :title="row.source + ' / ' + row.group"
                  >{{ row.source }} / {{ row.group }}</small
                ></template
              ></el-table-column
            >
            <el-table-column label="工程变量名" min-width="148"
              ><template #default="{ row }">
                <el-input
                  v-model="row.alias"
                  :ref="(field) => focusConflictInput(field, row)"
                  :disabled="saving"
                  :aria-invalid="aliasProblems.has(row.ref)"
                  :aria-label="row.tag + ' 的工程变量名'"
                  :class="{ 'invalid-name': aliasProblems.has(row.ref) }"
                />
                <small v-if="aliasProblems.has(row.ref)" class="invalid-text">{{
                  aliasProblems.get(row.ref)
                }}</small>
              </template></el-table-column
            >
            <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
            <el-table-column label="操作" width="60" align="center" fixed="right"
              ><template #default="{ row }"
                ><el-button link :disabled="saving" @click="select(row, false)"
                  >移除</el-button
                ></template
              ></el-table-column
            >
            <!-- end -->
          </el-table>
        </div>

        <!-- modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类 -->
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <ResourceListState v-else-if="adding && busy && !pointTableLoaded" kind="loading" title="正在读取点位目录…"/>
        <!-- end -->
        <ResourceListState v-else-if="adding && !pointTableLoaded && problem" kind="error" title="点位目录读取失败"
          :description="problem" action="重新加载" @action="source ? load() : open()"/>
        <ResourceListState v-else-if="adding && !sourceOptions.length" title="没有可供选点的数据源"
          description="先在工程数据源中添加支持点位的来源。" action="管理工程数据源" @action="emit('manage-sources')"/>
<!-- end -->
        <!-- end -->
        <div v-else class="grid-area" v-loading="busy && adding">
          <!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
          <el-table
            :key="adding ? 'directory' : 'registry'"
            :data="visible"
            row-key="ref"
            height="100%"
            table-layout="fixed"
            :empty-text="
              adding
                ? !sourceOptions.length
                  ? '工程内没有当前账号可读的点表'
                  : '没有匹配的点位'
                : rows.length
                  ? '没有匹配的变量'
                  : '暂无工程变量，点击「快速添加」选点'
            "
          >
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
            <template v-if="adding" #empty>
              <ResourceListState v-if="points.length" kind="search" title="没有匹配的点位" action="清除筛选" @action="search = ''; browseGroup('')"/>
              <ResourceListState v-else title="当前数据源暂无点位"/>
            </template>
<!-- end -->
            <el-table-column v-if="adding" width="42" align="center">
              <template #header
                ><el-checkbox
                  :model-value="!!allChecked"
                  :disabled="!available.length || saving"
                  :indeterminate="
                    !allChecked &&
                    available.some((p) => selectedRefs.has(p.ref))
                  "
                  aria-label="选择当前筛选的全部点"
                  @change="selectGroup"
              /></template>
              <template #default="{ row }"
                ><el-checkbox
                  :model-value="
                    already.has(sourcePoint(row)) || selectedRefs.has(row.ref)
                  "
                  :disabled="
                    already.has(sourcePoint(row)) || row.ambiguous || saving
                  "
                  :aria-label="row.group + ' / ' + row.tag"
                  @change="(on) => select(row, on)"
              /></template>
            </el-table-column>
            <el-table-column
              :label="adding ? '点名' : '工程变量名'"
              min-width="135"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <code class="primary-name">{{
                  adding ? row.tag : row.alias
                }}</code>
                <small v-if="!adding && row.alias !== row.tag" class="secondary"
                  >点名 {{ row.tag }}</small
                >
              </template>
            </el-table-column>
            <el-table-column label="描述" min-width="118" show-overflow-tooltip>
              <template #default="{ row }">{{
                row.label && row.label !== row.tag ? row.label : "—"
              }}</template>
            </el-table-column>
            <el-table-column
              v-if="!adding"
              label="数据源"
              prop="source"
              min-width="145"
              show-overflow-tooltip
            />
            <el-table-column
              prop="group"
              label="分组"
              min-width="76"
              show-overflow-tooltip
            />
            <el-table-column label="类型" width="68"
              ><template #default="{ row }">{{
                typeLabel(row)
              }}</template></el-table-column
            >
            <el-table-column v-if="adding" label="状态" width="100"
              ><template #default="{ row }">
                <span v-if="row.ambiguous" class="invalid-text">来源内同名</span
                ><span v-else-if="already.has(sourcePoint(row))" class="muted"
                  >工程中已有</span
                >
                <button
                  v-else-if="aliasProblems.has(row.ref)"
                  type="button"
                  class="row-conflict"
                  :aria-label="'处理 ' + row.tag + ' 的变量名'"
                  @click="editConflict(row)"
                >
                  名称待处理
                </button>
                <span v-else-if="selectedRefs.has(row.ref)" class="marked"
                  >已选</span
                ><span v-else class="muted">可添加</span>
              </template></el-table-column
            >
            <!-- modified by jinlong.feng at 2026-12-02 工程变量维护 -->
            <el-table-column v-if="!adding" label="维护" width="64" align="center">
              <template #default="{ row }">
                <el-button link type="primary" :aria-label="'维护 ' + row.alias" @click="managedVariable = row">维护</el-button>
              </template>
            </el-table-column>
            <!-- end -->
            <!-- modified by jinlong.feng at 2026-12-02 智能客户端历史趋势 -->
            <!-- modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理 -->
            <el-table-column v-if="!adding" label="引用" :width="rows.some(hasHistory) ? 105 : 64" align="center">
            <!-- end -->
            <!-- end -->
              <template #default="{ row }">
                <el-tooltip
                  content="复制 Vue 引用"
                  placement="left"
                  :show-after="250"
                >
                  <el-button
                    class="copy-reference"
                    link
                    :icon="CopyDocument"
                    aria-label="复制引用"
                    @click="copy(row)"
                  />
                </el-tooltip>
                <!-- modified by jinlong.feng at 2026-12-02 智能客户端历史趋势 -->
                <!-- modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理 -->
                <el-button v-if="hasHistory(row)" link type="primary" :aria-label="'复制 ' + row.alias + ' 历史查询'" @click="copyHistory(row)">历史</el-button>
                <!-- end -->
                <!-- end -->
              </template>
            </el-table-column>
          </el-table>
          <!-- end -->
        </div>

        <div
          v-if="view === 'review' && selected.length > pageSize"
          class="table-foot"
        >
          <span>已选择 {{ selected.length }} 项</span
          ><el-pagination
            v-model:current-page="reviewPage"
            :page-size="pageSize"
            :total="selected.length"
            :pager-count="5"
            layout="prev, pager, next"
          />
        </div>
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类 -->
        <div v-if="view === 'browse' && (!adding || pointTableLoaded)" class="table-foot">
          <span
            >{{ adding ? points[0]?.directoryKind || "来源点表" : "工程草稿"
            }}<i aria-hidden="true">·</i>{{ matches.length }}
            {{ adding ? "个点位" : "个变量" }}</span
          >
          <el-pagination
            v-if="matches.length > pageSize"
            v-model:current-page="page"
            :page-size="pageSize"
            :total="matches.length"
            :pager-count="5"
            layout="prev, pager, next"
          />
        </div>
        <!-- end -->
        <el-input
          v-if="!adding && snippet"
          type="textarea"
          readonly
          aria-label="Vue 引用"
          :model-value="snippet"
          @focus="$event.target.select()"
        />
      </div>
    </div>

    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <div v-if="adding" class="batch-foot">
      <div class="basket">
        <el-button
          link
          :icon="List"
          :disabled="saving"
          :aria-expanded="view === 'review'"
          @click="view = view === 'review' ? 'browse' : 'review'"
          >待添加清单 <b aria-live="polite">已选 {{ selected.length }} 个点位</b></el-button
        >
        <button
          v-if="aliasProblems.size"
          type="button"
          class="conflict"
          @click="fixFirstAlias"
        >
          <el-icon><Warning /></el-icon>{{ aliasProblems.size }} 项名称待处理
        </button>
      </div>
    <!-- end -->
      <div class="confirm">
        <!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
<el-button :disabled="saving" @click="cancelPicker">取消</el-button>
<!-- end -->

        <el-button
          type="primary"
          :loading="saving"
          :disabled="pending || busy || !selected.length || !!aliasProblems.size"
          @click="commit"
          >添加到工程草稿</el-button
        >
      </div>
    </div>
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
      </div>
    </component>
<!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 工程变量维护 -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
    <VariableMaintenance ref="maintenance" :key="managedVariable?.alias"  :embedded="embedded" :pending="pending" v-if="managedVariable" :variable="managedVariable" :files="files" :revision="revision"
      :api="api" :save="maintain" @close="managedVariable = null" @manage-sources="emit('manage-sources')"/>
    <!-- end -->
    <!-- end -->
  </section>
</template>
<!-- end -->
<style scoped>
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 */
.variable-workspace.embedded:has(.batch-foot){display:flex;flex-direction:column;height:100%;min-height:340px}
.variable-workspace.embedded .work-area{flex:1;min-height:0;height:auto;display:flex;flex-direction:column}
.variable-workspace.embedded .sources{flex:none;padding:8px 4px;background:transparent;display:grid;grid-template-columns:1fr auto;gap:6px;border:0;border-bottom:1px solid #dfe4eb}
.embedded .source-picker{display:flex;align-items:center;gap:8px}.embedded .source-picker label{margin:0;white-space:nowrap}.embedded .source-picker .el-select{max-width:195px}
.embedded .group-heading{display:none}.embedded .group-list{grid-column:1/-1;display:flex;gap:6px;overflow-x:auto;white-space:nowrap}.embedded .group-list button{width:auto;flex:none;height:28px}
.embedded .main-pane{flex:1}.embedded .pane-tools{gap:6px;flex-wrap:wrap}.embedded .batch-foot{flex:none}.embedded .actions{min-width:0}
.inspector-library :deep(.el-table__row){cursor:pointer}.inspector-library :deep(.el-table__row td){height:38px}

/* end */
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 */
.library-tools {display:flex;gap:8px;align-items:center;margin:6px 0 12px}.library-tools .el-select{max-width:145px}
.inspect-alias {border:0;background:none;text-align:left;cursor:pointer;font:inherit;color:inherit}.inspector-library {padding-bottom:14px}
.variable-workspace:has(.inspector-library) :deep(.inspector-surface){height:auto;border:1px solid #e2e5ea;border-radius:7px}

/* end */
.variable-workspace {
  color: #28374a;
  font-size: 13px;
  --rule: #dfe5ed;
  --accent: var(--el-color-primary, #064bdb);
}
.work-area {
  display: grid;
  grid-template-columns: 202px minmax(0, 1fr);
  height: clamp(245px, 53dvh, 510px);
}
.sources {
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #f7f9fc;
  border-right: 1px solid var(--rule);
  padding: 18px 12px;
}
.source-picker {
  padding: 0 3px;
}
.source-picker label,
.group-heading,
.paste-pane label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: #53647a;
  line-height: 20px;
  margin-bottom: 6px;
}
.group-heading {
  margin: 22px 3px 7px;
}
.group-list {
  overflow: auto;
  min-height: 0;
}
.group-list button {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: left;
  padding: 0 10px;
  height: 34px;
  color: #40516a;
  border-radius: 4px;
}
.group-list button:hover,
.back:hover {
  background: #edf1f7;
}
.group-list button.active {
  background: #e5edff;
  color: #0747c6;
  font-weight: 600;
}
.group-list .el-icon {
  font-size: 15px;
  flex: none;
}
.group-list button span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group-list small {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.main-pane {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}
.pane-tools,
.actions,
.pane-heading,
.table-foot,
.batch-foot,
.basket,
.confirm,
.match-line,
.conflict,
.error {
  display: flex;
  align-items: center;
}
.pane-tools {
  min-height: 60px;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  box-sizing: border-box;
}
.pane-heading {
  min-width: 0;
  gap: 6px;
}
.pane-heading h3 {
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
  white-space: nowrap;
  color: #1e2f46;
  margin: 0;
}
.actions {
  gap: 8px;
  min-width: 0;
}
.actions .point-search {
  width: clamp(138px, 18vw, 232px);
}
.grid-area {
  flex: 1;
  min-height: 0;
  min-width: 0;
}
.grid-area :deep(.el-table) {
  --el-table-header-bg-color: #f2f5f9;
  --el-table-header-text-color: #526279;
  --el-table-row-hover-bg-color: #f1f6ff;
  --el-table-border-color: #e5eaf0;
  font-size: 13px;
}
.grid-area :deep(.el-table .el-table__cell) {
  padding: 6px 0;
}
.grid-area :deep(.el-table .cell) {
  padding-inline: 12px;
  line-height: 21px;
}
.grid-area :deep(.el-checkbox) {
  height: 22px;
  vertical-align: middle;
}
.grid-area :deep(.el-table__inner-wrapper::before) {
  height: 0;
}
.grid-area code,
.match-errors code {
  font:
    12.5px/1.5 ui-monospace,
    SFMono-Regular,
    Consolas,
    monospace;
  color: #384961;
}
.grid-area .copy-reference {
  color: #54749a;
  min-width: 28px;
  min-height: 26px;
}
.grid-area .copy-reference:hover {
  color: var(--accent);
  background: #e9f1ff;
}
.grid-area .primary-name {
  font:
    600 13px/1.5 ui-monospace,
    SFMono-Regular,
    Consolas,
    monospace;
  color: #1d3556;
}
.secondary {
  display: block;
  line-height: 16px;
  color: #637289;
  font-size: 11px;
  text-overflow: ellipsis;
  overflow: hidden;
}
.table-foot {
  justify-content: space-between;
  padding: 6px 16px;
  min-height: 32px;
  box-sizing: border-box;
  border-top: 1px solid var(--rule);
  font-size: 12px;
  color: #607088;
}
.table-foot i {
  font-style: normal;
  margin: 0 7px;
}
.batch-foot {
  justify-content: space-between;
  gap: 10px;
  border-top: 1px solid var(--rule);
  background: #fafbfd;
  padding: 11px 18px;
}
.basket,
.confirm,
.match-line {
  gap: 12px;
}
.confirm .el-button + .el-button {
  margin-left: 0;
}
.basket b {
  margin-left: 6px;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.marked {
  color: var(--accent);
}
.muted {
  color: #63738a;
}
.row-conflict,
.conflict,
.invalid-text,
.error {
  color: #a84424;
}
.conflict,
.error {
  gap: 5px;
}
.error {
  padding: 7px 16px;
  background: #fff5ed;
}
.row-conflict {
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  line-height: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.row-conflict:hover {
  text-decoration: underline;
}
.invalid-text {
  display: block;
  font-size: 12px;
}
.invalid-name :deep(.el-input__wrapper) {
  box-shadow: 0 0 0 1px #cb6746 inset;
}
.paste-pane {
  border-top: 1px solid var(--rule);
  padding: 16px 18px;
  overflow: auto;
}
.match-line {
  margin: 12px 0;
  font-size: 13px;
}
.match-errors {
  margin: 0;
  padding: 0;
}
.match-errors li {
  display: flex;
  align-items: baseline;
  gap: 18px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--rule);
}
.match-errors li span {
  color: #745738;
}
.back {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  color: #4a5b73;
  border-radius: 4px;
}
.variable-workspace button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
@media (max-width: 760px) {
  .work-area {
    grid-template-columns: 160px minmax(0, 1fr);
  }
  .pane-tools {
    flex-wrap: wrap;
    padding: 8px 12px;
    gap: 6px;
  }
}
@media (max-width: 600px) {
  .work-area {
    display: flex;
    flex-direction: column;
    height: clamp(235px, 57dvh, 510px);
  }
  .sources {
    padding: 8px 12px;
    gap: 6px;
    border-right: 0;
    border-bottom: 1px solid var(--rule);
    flex: none;
  }
  .source-picker {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0;
  }
  .source-picker label {
    white-space: nowrap;
    margin: 0;
  }
  .group-heading {
    display: none;
  }
  .group-list {
    display: flex;
    overflow-x: auto;
  }
  .group-list button {
    width: auto;
    flex: none;
    height: 28px;
  }
  .main-pane {
    flex: 1;
  }
  .pane-tools {
    min-height: 46px;
  }
  .actions {
    flex-wrap: wrap;
  }
  .batch-foot {
    padding: 9px 12px;
    flex-wrap: wrap;
  }
  .basket {
    gap: 5px;
  }
}
/* modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 */
.kf-resource-create .batch-foot {margin:0 -20px -16px;padding:12px 20px}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.variable-workspace.embedded:has(.inspector-surface) {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}
.variable-workspace.embedded :deep(.inspector-surface) { flex: 1; min-height: 0; overflow: hidden; }
.variable-workspace.embedded :deep(.surface-footer) { flex: none; }
.variable-actions { display: flex; align-items: center; gap: 10px; white-space: nowrap; }
.variable-actions .el-button.is-link { padding-inline: 0; margin: 0; }
.sources { min-width: 0; }
.source-picker .invalid-name :deep(.el-select__wrapper) { box-shadow: inset 0 0 0 1px #cb5945; }
.recent-sources {
  display: flex;
  align-items: center;
  flex: none;
  flex-wrap: wrap;
  overflow: auto;
  max-height: 72px;
  margin-top: 6px;
  padding: 4px;
  gap: 5px;
  border-radius: 5px;
  font-size: 12px;
  color: #53647a;
}
.recent-sources button {
  overflow: hidden;
  max-width: 100%;
  padding: 3px 6px;
  border: 0;
  border-radius: 4px;
  background: #e6efff;
  color: #1755bb;
  font: inherit;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.recent-sources button:hover { background: #d8e8ff; }
:global(.el-select-dropdown__item.recent-source-option) { color: #1755bb; font-weight: 600; }
@media (prefers-reduced-motion: no-preference) {
  .recent-sources { animation: new-source 2.2s ease-out; }
  @keyframes new-source {
    0%, 45% { background: #e0ecff; }
    100% { background: transparent; }
  }
}
:global(.el-dialog.kf-variable-picker > .el-dialog__body) {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
}
.kf-variable-picker .variable-workspace { min-height: 0; display: flex; flex-direction: column; }
.kf-variable-picker .work-area { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.kf-variable-picker .sources, .kf-variable-picker .main-pane { min-height: 220px; }
.kf-variable-picker .batch-foot { flex: none; margin: 0; flex-wrap: wrap; }
.basket { flex-wrap: wrap; }
.confirm { margin-left: auto; }
@media (max-width: 600px) {
  .kf-variable-picker .sources { min-height: 0; }
  .kf-variable-picker .batch-foot { padding: 8px 12px; gap: 6px; }
  .kf-variable-picker .main-pane { min-height: 245px; }
  .table-foot { flex-wrap: wrap; }
  .grid-area :deep(.el-table .cell) { padding-inline: 6px; }
  .variable-workspace.embedded :deep(.surface-footer) { padding: 8px; }
}
/* end */
</style>
<!-- end -->
<!-- end -->
