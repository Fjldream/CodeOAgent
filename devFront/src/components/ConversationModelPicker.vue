<script setup>
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import { computed, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { ArrowDown, Check, Lightning } from '@element-plus/icons-vue';
import { effortLabels } from './useConversationModel.js';
const props = defineProps({ state: { type: Object, required: true }, disabled: Boolean, image: Boolean });
const open = ref(false);
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
const trigger = ref(null);
const floatingWindow = computed(() => trigger.value?.closest('.assistant-float') || undefined);
// end
const groups = computed(() => {
  const entries = new Map();
  for (const row of props.state.models.value) {
    if (!entries.has(row.connection)) entries.set(row.connection, []);
    entries.get(row.connection).push(row);
  }
  return entries;
});
async function select(row, effort = '') {
  try {
    await props.state.choose(row, effort);
    open.value = false;
  } catch (error) {
    ElMessage.error(error.message);
  }
}
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 -->
  <el-popover
    v-if="state.managed.value || state.models.value.length || state.error.value"
    v-model:visible="open"
    :append-to="floatingWindow"
    trigger="click"
    placement="top-start"
    :width="280"
    :disabled="disabled"
    @show="state.refresh"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="model-trigger"
        :disabled="disabled"
        aria-label="选择对话模型"
        :title="state.current.value?.name || '选择模型'"
      >
        <Lightning /><span>{{ state.current.value?.name || '选择模型' }}</span>
        <small v-if="state.selection.value?.effort">{{ effortLabels[state.selection.value.effort] }}</small
        ><ArrowDown />
      </button>
    </template>
    <div class="model-menu">
      <strong>选择模型</strong>
      <small v-if="state.error.value" role="alert">{{ state.error.value }}</small>
      <small v-else-if="state.preference.value && !state.current.value"
        >上次的模型或档位已停用，请重新选择。</small
      >
      <small v-if="!groups.size">暂无可用模型，请联系系统管理员。</small>
      <section v-for="[name, rows] in groups" :key="name">
        <small>{{ name }}</small>
        <button
          v-for="row in rows"
          :key="row.id"
          type="button"
          :class="{ selected: row.id === state.selection.value?.id }"
          :disabled="image && !row.image"
          @click="select(row)"
        >
          <span>{{ row.name }}</span> <small v-if="image && !row.image">不支持图片</small
          ><Check v-else-if="row.id === state.selection.value?.id" />
        </button>
      </section>
      <section v-if="state.current.value?.efforts?.length" class="efforts">
        <small>推理强度</small>
        <button
          v-for="effort in [
            '',
            ...Object.keys(effortLabels).filter((value) => state.current.value.efforts.includes(value)),
          ]"
          :key="effort"
          type="button"
          :class="{ selected: state.selection.value?.effort === effort }"
          @click="select(state.current.value, effort)"
        >
          {{ effortLabels[effort] || '默认' }}
        </button>
      </section>
    </div>
  </el-popover>
  <!-- end -->
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 */
.model-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: min(200px, 48vw);
  border: 0;
  border-radius: 5px;
  background: #eff3fa;
  color: #253958;
  padding: 5px 7px;
  cursor: pointer;
  font-size: 12px;
}
.model-trigger span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-trigger svg,
.model-menu svg {
  width: 13px;
  min-width: 13px;
}
.model-trigger:disabled {
  opacity: 0.6;
  cursor: default;
}
.model-menu {
  max-height: min(420px, 55vh);
  overflow: auto;
  color: #243349;
}
.model-menu strong {
  font-size: 14px;
}
.model-menu small {
  display: block;
  color: #657387;
  font-size: 12px;
  margin: 6px 0;
}
.model-menu button {
  border: 0;
  background: transparent;
  width: 100%;
  text-align: left;
  padding: 7px 8px;
  color: inherit;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  overflow-wrap: anywhere;
}
.model-menu button:hover,
.model-menu button.selected {
  background: #eef3ff;
  color: #1647cf;
}
.model-menu button:disabled {
  color: #9099a6;
  cursor: default;
}
.model-menu .efforts {
  border-top: 1px solid #dce2eb;
  margin-top: 8px;
  padding-top: 4px;
}
.efforts button {
  display: inline-block;
  width: auto;
  margin-right: 4px;
}
/* end */
</style>
