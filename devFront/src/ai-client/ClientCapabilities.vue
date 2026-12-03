<!-- modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单 -->
<script setup>
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { capabilityExample, clientCapabilities } from '../../../dev/ai-client/src/capability-catalog.mjs';

// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
const props = defineProps({ bindings: Object, file: String, initialCapability:String, initialAlias:String });
// end
defineEmits(['configure']);
const selected = ref(clientCapabilities[0]);
const variables = computed(() => props.bindings?.variables || []);
const alias = ref('');
watch(variables, rows => {
  if (!rows.some(row => row.alias === alias.value)) alias.value = rows.length === 1 ? rows[0].alias : '';
}, { immediate:true });
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
watch(() => [props.initialCapability, props.initialAlias], ([id, initialAlias]) => {
  const item = clientCapabilities.find(row => row.id === id);
  if (item) selected.value = item;
  if (initialAlias && variables.value.some(row => row.alias === initialAlias)) alias.value = initialAlias;
}, {immediate:true});
const sourceId = ref('');
const multiSource = computed(() => Array.isArray(props.bindings?.dataSources));
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
const capability = computed(() => ({alarm:'liveAlarm', alarmArchive:'alarmArchive', history:'history',fields:'point',
  nativeSamples:'history',sql:'sql',redis:'redis',mongo:'mongo',calculation:'calculation',write:'point',ack:'point',alarmDeletionEvent:'liveAlarm'})[selected.value.id]);
// end
const sources = computed(() => (props.bindings?.dataSources || []).filter(row => row[capability.value]));
watch([capability, sources], () => {
  if (!sources.value.some(row => row.appId === sourceId.value)) sourceId.value = '';
});

// end
const variable = computed(() => variables.value.find(row => row.alias === alias.value));
const exampleFile = computed(() => props.file?.endsWith('.vue') ? props.file : 'src/App.vue');
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
const ambiguousHistory = computed(() => multiSource.value && selected.value.id === 'history' && variable.value &&
  !sourceId.value && sources.value.length > 1 && !sources.value.some(row => row.appId === variable.value.appId));

// end
const example = computed(() => {
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  if (multiSource.value && capability.value && (!sources.value.length || ambiguousHistory.value)) return '';
  if (!multiSource.value && selected.value.id === 'history' && !(Object.hasOwn(props.bindings,'historySource') ? props.bindings.historySource : variable.value?.history)) return '';
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
  const parts = capabilityExample(selected.value.id, {alias:alias.value, file:exampleFile.value, sourceId:sourceId.value || undefined, multiSource:multiSource.value});
// end
  if (!parts) return '';
  return '<script setup>\n' + parts.script + '\n</' + 'script>\n\n<template>\n' + parts.template + '\n</template>';
});
const code = ref(null);
async function copy() {
  try {
    await navigator.clipboard.writeText(example.value);
    ElMessage.success('已复制 Vue 示例');
  } catch {
    code.value.focus();
    code.value.select();
    ElMessage.info('已选中示例，可手动复制');
  }
}
</script>
<template>
  <section class="kf-capabilities">
    <nav aria-label="公共能力列表">
      <button v-for="item in clientCapabilities" :key="item.id" type="button"
        :aria-pressed="selected.id === item.id" @click="selected = item">
        {{ item.name }} <small>{{ item.status }}</small>
      </button>
    </nav>
    <section :aria-label="selected.name" class="details">
      <h3>{{ selected.name }}</h3>
      <p>{{ selected.usage }}</p>
      <el-button v-if="selected.id === 'binding'" @click="$emit('configure','variables')">打开工程变量</el-button>
      <template v-if="selected.variable">
        <label for="kf-capability-variable">示例使用的工程变量</label>
        <el-select id="kf-capability-variable" v-model="alias" filterable placeholder="选择工程变量">
          <el-option v-for="row in variables" :key="row.alias" :label="row.alias" :value="row.alias"/>
        </el-select>
        <p v-if="!variables.length">本工程尚未添加变量。<el-button link type="primary" @click="$emit('configure','variables')">打开工程变量</el-button></p>
<!-- modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理 -->
<!-- modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理 -->
        <p v-if="!multiSource && selected.id === 'history' && Object.hasOwn(bindings,'historySource') && !bindings.historySource">请添加历史数据来源。<el-button link type="primary" @click="$emit('configure','historySource')">数据源管理</el-button></p>
        <p v-else-if="!multiSource && selected.id === 'history' && !Object.hasOwn(bindings,'historySource') && variable && !variable.history">当前变量的来源未提供历史查询。</p>
      </template>
      <template v-if="multiSource && capability">
        <p v-if="!sources.length">工程尚未添加支持此能力的来源。<el-button link type="primary" @click="$emit('configure','historySource')">数据源管理</el-button></p>
        <template v-else>
          <label for="kf-example-source">示例使用的数据源</label>
          <el-select id="kf-example-source" v-model="sourceId" filterable>
            <el-option :label="selected.id === 'history' ? '按工程变量选择' : '全部已登记的报警来源'" value=""/>
            <el-option v-for="row in sources" :key="row.appId" :label="row.source + (sources.filter(s => s.source === row.source).length > 1 ? ' · ' + row.appId : '')" :value="row.appId"/>
          </el-select>
          <p v-if="ambiguousHistory">该变量的数据源不提供历史记录，请选择本次查询使用的历史源。</p>
        </template>
      </template>
      <p v-else-if="selected.id === 'alarm' && !(bindings.liveAlarmSource || bindings.alarm)">本工程尚未配置报警来源。<el-button link type="primary" @click="$emit('configure','alarm')">配置报警来源</el-button></p>
      <p v-else-if="selected.id === 'alarmArchive' && !bindings.alarmArchive">本工程尚未配置历史报警源。<el-button link type="primary" @click="$emit('configure','alarmArchive')">配置历史报警源</el-button></p>
<!-- end -->
<!-- end -->
      <template v-if="example">
        <div class="code-heading"><label for="kf-vue-example">{{ exampleFile }}</label>
          <el-button link type="primary" @click="copy">复制 Vue 示例</el-button></div>
        <textarea id="kf-vue-example" ref="code" :value="example" spellcheck="false" aria-label="Vue 引用示例" readonly />
      </template>
    </section>
  </section>
</template>
<style scoped>
.kf-capabilities { display:grid; grid-template-columns:minmax(170px,24%) minmax(0,1fr); min-height:365px; }
nav { display:flex; flex-direction:column; gap:2px; padding-right:14px; border-right:1px solid var(--el-border-color-light); }
nav button { display:flex; justify-content:space-between; align-items:center; gap:8px; border:0; background:transparent;
  color:var(--el-text-color-primary); text-align:left; padding:8px 10px; cursor:pointer; font:inherit; border-radius:4px; }
nav button:hover, nav button[aria-pressed="true"] { color:var(--el-color-primary); background:var(--el-color-primary-light-9); }
small { color:var(--el-text-color-secondary); font-size:12px; }
.details { padding:0 0 12px 20px; }
h3 { margin:4px 0 12px; }
p { margin:8px 0 14px; line-height:1.65; }
label { display:block; margin-bottom:5px; }
.code-heading { display:flex; justify-content:space-between; align-items:baseline; margin:12px 0 3px; }
textarea { box-sizing:border-box; width:100%; min-height:200px; resize:vertical; border:1px solid var(--el-border-color);
  border-radius:4px; padding:10px; color:var(--el-text-color-primary); background:var(--el-fill-color-lighter); font:13px/1.55 monospace; }
@media (max-width:650px) { .kf-capabilities { grid-template-columns:1fr; } nav { display:grid; grid-template-columns:repeat(2,1fr); border:0; padding:0; } .details { padding:12px 0; } }
</style>
<!-- end -->
