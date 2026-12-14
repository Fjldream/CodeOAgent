<!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉 -->
<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from "vue";
import { ElMessageBox } from "element-plus";
import ProjectVariables from "./ProjectVariables.vue";
import ProjectDataSources from "./ProjectDataSources.vue";
import BindingPicker from "./BindingPicker.vue";

// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
const props = defineProps({
  modelsEnabled: Boolean,
// end
  bindings: Object,
  files: Object,
  revision: String,
  api: Function,
  saveVariables: Function,
  maintain: Function,
  saveSources: Function,
  pending: Boolean,
});
const emit = defineEmits(["close", "binding"]);
const tab = ref("variables"),
  variables = ref(),
  sources = ref(),
// modified by jinlong.feng at 2026-12-10 移除工程公共能力面板
  sourceOrigin = ref("");
// end
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const closeButton = ref();
const pressurePicker = ref();
const issues = computed(() => ({
  variables: variables.value?.issue,
  sources: sources.value?.issue,
  pressure: pressurePicker.value?.issue,
}));
// end
const tabs = computed(() => [
  ["variables", "工程变量"],
  ["sources", "数据源"],
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  ...(props.modelsEnabled ? [["models", "三维模型"]] : []),
// end
  ...(props.bindings.pressure &&
  !Array.isArray(props.bindings.dataSources) &&
  !Object.hasOwn(props.bindings, "liveAlarmSource")
    ? [["pressure", "原默认实时点"]]
    : []),
]);
const fromPicker = computed(
  () => sourceOrigin.value === "variables" && variables.value?.adding,
);
let confirming = false;
async function discard(changes) {
  if (!changes) return true;
  if (confirming) return false;
  confirming = true;
  try {
    await ElMessageBox.confirm(
      "有尚未保存的配置，放弃后将清除本次编辑。",
      "放弃未保存的配置？",
      {
        type: "warning",
        confirmButtonText: "放弃更改",
        cancelButtonText: "继续编辑",
      },
    );
    return true;
  } catch {
    return false;
  } finally {
    confirming = false;
  }
}
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
async function switchTab(next, returnToPicker = false) {
// end
  if (next === tab.value || sources.value?.saving || variables.value?.saving)
    return;
  if (tab.value === "sources" && !(await discard(sources.value?.modified)))
    return;
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
  sourceOrigin.value = next === "sources" && returnToPicker ? "variables" : "";
// end
  tab.value = next;
}
async function canDismiss() {
  if (sources.value?.saving || variables.value?.saving) return false;
  return discard(sources.value?.modified || variables.value?.unfinished);
}
async function close() {
  if (await canDismiss()) emit("close");
}
function sourceDone() {
  if (!sourceOrigin.value) return;
  const target = sourceOrigin.value;
  sourceOrigin.value = "";
  tab.value = target;
}
function escape(event) {
  if (
    event.key !== "Escape" ||
    event.defaultPrevented ||
    confirming ||
    !closeButton.value?.getClientRects().length ||
    Array.from(
      document.querySelectorAll(
        ".el-overlay-message-box, .project-resource-dialog, dialog[open], [role=listbox]",
      ),
    ).some(
      (node) =>
        node.getClientRects().length &&
        getComputedStyle(node).visibility !== "hidden",
    )
  )
    return;
  event.preventDefault();
  close();
}
onMounted(() => {
  closeButton.value?.focus({ preventScroll: true });
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
  window.addEventListener("keydown", escape, true);
// end
});
// modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
onBeforeUnmount(() => window.removeEventListener("keydown", escape, true));
// end
defineExpose({ close, canDismiss });
</script>
<template>
  <aside class="project-inspector" aria-label="工程配置">
    <header>
      <strong>工程配置</strong
      ><button
        ref="closeButton"
        class="inspector-close"
        aria-label="关闭工程配置"
        @click="close"
      >
        <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
        <i-ep-close aria-hidden="true"/>
        <!-- end -->
      </button>
    </header>
    <nav aria-label="配置分类">
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <button
        v-for="[id, label] in tabs"
        :key="id"
        :aria-label="label"
        :aria-description="issues[id] || undefined"
        :aria-pressed="tab === id"
        :disabled="sources?.saving || variables?.saving"
        @click="switchTab(id)"
      >
        {{ label }}
        <span v-if="issues[id]" class="tab-issue" :title="issues[id]"
              aria-hidden="true">!</span>
      </button>
      <!-- end -->
    </nav>
    <div v-show="tab === 'variables'" class="inspector-body">
<!-- modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 -->
      <ProjectVariables
        :active="tab === 'variables'"
        embedded
        ref="variables"
        :pending="pending"
        :bindings="bindings"
        :files="files"
        :revision="revision"
        :api="api"
        :save="saveVariables"
        :maintain="maintain"
        @manage-sources="switchTab('sources', !!variables?.adding)"
      />
<!-- end -->
    </div>
    <template v-if="tab === 'sources'">
      <div v-if="fromPicker" class="return-path">
        <button @click="switchTab(sourceOrigin)">
          <!-- modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 -->
          <i-ep-back aria-hidden="true"/>
          <!-- end -->
<!-- modified by jinlong.feng at 2026-12-10 移除工程公共能力面板 -->
          返回选点
<!-- end -->
        </button>
        <span>已保留 {{ variables?.selectedCount }} 个已选点位</span
        >
      </div>
      <ProjectDataSources
        ref="sources"
        embedded
        :return-to-picker="fromPicker"
        :pending="pending"
        :bindings="bindings"
        :api="api"
        :save="saveSources"
        @saved="sourceDone"
        @cancel="switchTab(sourceOrigin || 'variables')"
      />
    </template>
<!-- modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理 -->
    <div v-if="tab === 'models'" class="inspector-body"><slot name="models"/></div>
<!-- end -->
    <div v-if="tab === 'pressure'" class="inspector-body">
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <BindingPicker
        ref="pressurePicker"
        kind="pressure"
        :bindings="bindings"
        :load="() => api('/binding-candidates', 'GET')"
        @confirm="emit('binding', $event)"
        @close="close"
      />
      <!-- end -->
    </div>
  </aside>
</template>
<style scoped>
.project-inspector {
  position: absolute;
  z-index: 8;
  top: var(--inspector-top, 47px);
  right: 0;
  bottom: 0;
  box-sizing: border-box;
  width: min(760px, max(66%, 570px), 100%);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #242831;
  background: #fff;
  border-left: 1px solid #d6d9df;
  box-shadow: -8px 0 24px #17233812;
  font:
    13px/1.5 -apple-system,
    BlinkMacSystemFont,
    "PingFang SC",
    sans-serif;
}
.project-inspector > header {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  border-bottom: 1px solid #e4e6ea;
}
header strong {
  font-size: 16px;
}
button {
  cursor: pointer;
  font: inherit;
}
.inspector-close {
  border: 0;
  background: transparent;
  color: #555d6a;
  font-size: 22px;
  line-height: 24px;
}
nav {
  display: flex;
  align-self: flex-start;
  margin: 10px 16px;
  padding: 2px;
  background: #f0f1f4;
  border: 1px solid #e1e3e8;
  border-radius: 7px;
}
nav button {
  border: 0;
  border-radius: 5px;
  background: transparent;
  padding: 4px 12px;
  color: #49515e;
}
nav button[aria-pressed="true"] {
  background: #fff;
  box-shadow: 0 1px 3px #26354725;
  color: #215ac1;
  font-weight: 600;
}
.inspector-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 14px 12px;
}
.return-path {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 16px 9px;
  border-bottom: 1px solid #e5e8ef;
  color: #657185;
}
.return-path button {
  border: 0;
  background: none;
  color: #2862c7;
}
.project-inspector :deep(.inspector-surface) {
  min-height: 0;
}
/* modified by jinlong.feng at 2026-12-03 智能客户端工作台视觉还原 */
.project-inspector > header { min-height: 48px; padding: 6px 18px; }
header strong { font-size: 16px; font-weight: 600; }
.inspector-close { display: grid; place-items: center; width: 30px; height: 30px; border-radius: var(--studio-control-radius); }
.inspector-close svg { width: 16px; height: 16px; }
.inspector-close:hover { background: #f0f4f9; }
nav {
  max-width: calc(100% - 32px); flex-wrap: wrap; gap: 2px; margin: 12px 18px;
  padding: 2px; border-color: #dae1ea; background: #f9fafc; border-radius: var(--studio-control-radius);
}
nav button { min-height: 24px; padding: 0 14px; font-size: 14px; font-weight: 500; }
nav button[aria-pressed="true"] { color: #114fd4; background: #e0ebff; box-shadow: none; }
.inspector-body { padding-inline: 18px; }
.return-path button { display: inline-flex; align-items: center; gap: 7px; min-height: 30px; }
.return-path button svg { width: 16px; height: 16px; }
.return-path span { border-left: 1px solid #d6dde9; padding-left: 12px; }
.project-inspector :deep(.el-table) {
  --el-table-header-bg-color: #f5f7fa;
  --el-table-header-text-color: #394559;
  --el-table-current-row-bg-color: #e2ecff;
}
.project-inspector :deep(.el-button .el-icon) { width: var(--studio-icon-size); height: var(--studio-icon-size); font-size: var(--studio-icon-size); }
.project-inspector :deep(.el-button .el-icon svg) { width: 100%; height: 100%; }
.project-inspector :deep(.el-button:not(.is-link):not(.is-text):not(.is-circle)) {
  height: var(--studio-control-height); padding: 0 11px; border-radius: var(--studio-control-radius); line-height: 1.2;
}
.project-inspector :deep(.library-tools .el-button), .project-inspector :deep(.library-tools .el-input__wrapper),
.project-inspector :deep(.library-tools .el-select__wrapper), .project-inspector :deep(.add-sources .el-input__wrapper) {
  min-height: var(--studio-control-height); height: var(--studio-control-height); border-radius: var(--studio-control-radius);
}
.project-inspector :deep(.el-button--primary:not(.is-link):not(.is-text)) {
  --el-button-bg-color: var(--studio-blue);
  --el-button-border-color: var(--studio-blue);
}
.project-inspector :is(.inspector-close, nav button):focus-visible { outline: 2px solid #3974df; outline-offset: 2px; }
@media (max-width: 820px) {
  nav { margin-inline: 10px; }
  nav button { padding-inline: 9px; }
  .inspector-body { padding-inline: 10px; }
}
/* end */
/* modified by jinlong.feng at 2026-12-11 工程配置资源交互统一 */
.project-inspector > .inspector-surface :deep(.surface-content) {padding:0 18px 12px}
.project-inspector > .inspector-surface :deep(.surface-footer:not(:has(button))) {display:none}
@media (max-width:820px) {
  .project-inspector > .inspector-surface :deep(.surface-content) {padding-inline:10px}
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
nav { flex: none; }
nav button { display: inline-flex; align-items: center; gap: 5px; }
.tab-issue {
  display: inline-grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  font: 600 11px/1 system-ui, sans-serif;
  color: #a72d20;
  background: #ffdfd9;
}
.inspector-body { overscroll-behavior: contain; }
.return-path { flex: none; flex-wrap: wrap; gap: 4px 8px; }
.project-inspector > .inspector-surface { flex: 1; height: auto; }
.project-inspector :deep(.resource-list-toolbar) {
  position: sticky;
  top: 0;
  z-index: 4;
  padding-block: 2px 8px;
  background: white;
  margin-bottom: 4px;
}
@media (prefers-reduced-motion: no-preference) {
  .project-inspector :is(.inspector-close, nav button) {
    transition: background-color 120ms, color 120ms;
  }
}
/* end */
</style>
<!-- end -->
