<!-- modified by jinlong.feng at 2026-12-02 智能客户端公共能力清单 -->
<script setup>
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { capabilityExample, clientCapabilities } from '../../../dev/ai-client/src/capability-catalog.mjs';

const props = defineProps({ bindings: Object, file: String });
defineEmits(['configure']);
const selected = ref(clientCapabilities[0]);
const variables = computed(() => props.bindings?.variables || []);
const alias = ref('');
watch(variables, rows => {
  if (!rows.some(row => row.alias === alias.value)) alias.value = rows.length === 1 ? rows[0].alias : '';
}, { immediate:true });
const variable = computed(() => variables.value.find(row => row.alias === alias.value));
const exampleFile = computed(() => props.file?.endsWith('.vue') ? props.file : 'src/App.vue');
const example = computed(() => {
  if (selected.value.id === 'history' && !variable.value?.history) return '';
  const parts = capabilityExample(selected.value.id, {alias:alias.value, file:exampleFile.value});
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
        <p v-else-if="selected.id === 'history' && variable && !variable.history">当前变量的来源未提供历史查询。</p>
      </template>
      <p v-if="selected.id === 'alarm' && !bindings?.alarm">本工程尚未配置报警来源。<el-button link type="primary" @click="$emit('configure','alarm')">配置报警来源</el-button></p>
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
