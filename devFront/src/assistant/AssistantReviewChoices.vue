<!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
<script setup>
import { computed, ref, watch } from 'vue';

// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const props = defineProps({
  choices: Object, identity: String, deferred: Boolean, busy: Boolean, canAsk: Boolean,
});
const emit = defineEmits(['focus', 'follow-up', 'resize', 'defer']);
const selected = ref('');
const filter = ref('');
const search = computed(() => props.choices.rows.length > 5);
const rows = computed(() => {
  const terms = filter.value.trim().toLowerCase().split(/\s+/);
  return props.choices.rows.filter(row => {
    const fields = [row.label, row.detail, row.app?.appId].join(' ').toLowerCase();
    return terms.every(term => fields.includes(term));
  });
});
watch(() => props.identity, () => {
  selected.value = '';
  filter.value = '';
});
watch([selected, () => props.deferred], () => emit('resize'));
watch(rows, list => {
  if (!list.some(row => row.id === selected.value)) selected.value = '';
});

// end
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
// Only a visible choice tied to a real handoff step can mark a pending row.
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
const activeStep = computed(() => props.deferred ? '' : props.choices.rows[0].point ? 'point' : 'app');
defineExpose({activeStep});
const current = computed(() => rows.value.find(row => row.id === selected.value));
const followUp = computed(() => current.value?.followUp ?? props.choices.rows.every(row => row.followUp));

// end
// end
function confirm() {
  const row = current.value;
  if (props.busy || !row) return;
  if (row.followUp) {
    if (!props.canAsk) return;
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
    emit('follow-up', row.question, row);
    // end
  } else {
    emit('focus', row.point ? { point: row.point.name } : { appId: row.app.appId });
  }
}
</script>

<template>
  <div v-if="choices" class="review-prompt">
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
    <button v-if="deferred" type="button" class="resume" @click="$emit('defer', false)" >继续选择核对目标</button>
    <!-- end -->
    <template v-else>
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <strong>{{ choices.title }}</strong>
      <div v-if="search" class="filter">
        <input v-model="filter" type="search" :disabled="busy" maxlength="160" aria-label="筛选核对候选"
          :placeholder="choices.rows[0].point ? '搜索设备、点名或地址' : '搜索实例、节点或 ID'" />
        <span role="status">{{ rows.length }} / {{ choices.rows.length }}</span>
      </div>
      <p v-if="!rows.length" role="status">没有匹配项，请更换关键词。</p>
      <!-- end -->
      <div role="radiogroup" :aria-label="choices.title" class="choice-list">
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <label v-for="row in rows" :key="row.id" :class="{ chosen: selected === row.id }"
          :title="[row.label, row.detail, row.app?.appId].filter(Boolean).join(' · ')">
        <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <input v-model="selected" type="radio" name="assistant-review-target" :value="row.id" :disabled="busy" />
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
          <span class="choice-name">
            <template v-if="row.point?.device && row.point.name">
              <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
              <b>{{ row.point.device }}</b><span class="choice-divider"> / </span>{{ row.point.name }}
              <!-- end -->
            </template>
            <template v-else>{{ row.label }}</template>
          </span>
          <!-- end -->
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
          <small v-if="row.detail" :class="{ difference: row.followUp }">{{ row.detail }}</small>
          <!-- end -->
        </label>
      </div>
      <p v-if="current?.followUp" role="status">
        {{ canAsk ? '同名点将按所选设备与地址继续提问，不更改方案绑定。' : '模型未启用，暂不能追问同名点。' }}
      </p>
      <div class="choice-actions">
        <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
        <button type="button" :disabled="!current || busy || (current.followUp && !canAsk)" @click="confirm">
          {{ followUp ? '按此来源继续核对' : '设为核对目标' }}
        </button>
        <button type="button" :disabled="busy" @click="$emit('defer', true)">稍后处理</button>
        <!-- end -->
      </div>
    </template>
  </div>
</template>
<style scoped>
.review-prompt { margin-top: 20px; }
strong { display: block; font-size: 16px; font-weight: 550; margin-bottom: 10px; overflow-wrap: anywhere; }
.choice-list { max-height: min(32cqh, 210px); overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; }
label {
  display: flex;
  align-items: center;
  gap: 15px;
  min-height: 40px;
  padding: 6px clamp(9px, 1.35cqw, 16px);
  border-radius: 8px;
  border: 1px solid var(--line);
  cursor: pointer;
  margin-bottom: 2px;
  overflow-wrap: anywhere;
}
label:hover { background: #f8faff; }
label.chosen { background: #f1f5ff; border-color: var(--blue); }
input { flex: none; width: 17px; height: 17px; margin: 0; accent-color: var(--blue); }
span { font-weight: 500; }
small { margin-left: auto; font-size: 14px; color: var(--muted); text-align: right; }
p { color: var(--muted); font-size: 13px; margin: 6px 0 0; }
.review-prompt button { min-height: 35px; padding: 5px 12px; font-size: 15px; border: 0; background: none; color: var(--muted); border-radius: 7px; font-family: inherit; cursor: pointer; }
.review-prompt .resume { color: var(--blue); padding-inline: 0; }
.choice-actions { display: flex; align-items: center; gap: 10px; margin-top: 16px; }
.review-prompt .choice-actions button:first-child { background: var(--blue); color: white; padding-inline: 18px; }
button:hover:enabled { filter: brightness(.91); }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
@container assistant (min-width: 900px) and (min-height: 461px) {
  strong { font-size: 17px; font-weight: 500; }
  .choice-name { font-size: 16px; min-width: 0; }
  .choice-divider { padding-inline: 7px; }
  .choice-list label { gap: 18px; padding-inline: 16px; }
  .choice-list input { width: 18px; height: 18px; }
  .choice-list small { font-size: 15px; }
  .review-prompt .choice-actions button:first-child { padding-inline: 20px; }
  .review-prompt:has(p) { margin-top: 14px; }
  .review-prompt p { margin-top: 4px; line-height: 18px; }
  p + .choice-actions { margin-top: 8px; }
}
@container assistant (max-width: 520px) {
  .choice-actions { gap: 4px; flex-wrap: wrap; }
  .choice-list label { gap: 8px; }
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.review-prompt:has(.filter) .choice-list { max-height: min(23cqh, 166px); }
.filter { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.filter input { box-sizing: border-box; flex: 1; min-width: 0; height: 34px; border: 1px solid var(--line); border-radius: 7px; padding-inline: 10px; color: var(--ink); font: inherit; }
.filter span { color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.choice-name { min-width: 0; }
.choice-name b { font-weight: 600; }
.choice-list :is(.chosen b, .chosen .difference) { color: var(--blue); }
.choice-list small { min-width: 0; max-width: 45%; font-variant-numeric: tabular-nums; }
.choice-list label:focus-within, .filter input:focus-visible { outline: 2px solid var(--blue); outline-offset: -2px; }
@media (prefers-reduced-motion: no-preference) {
  .choice-list label { transition: background-color 120ms, border-color 120ms; }
}
@container assistant (max-width: 520px) {
  .choice-list label { display: grid; grid-template-columns: auto minmax(0,1fr); row-gap: 3px; }
  .choice-list label input { grid-row: 1 / 3; }
  .choice-list label small { text-align: left; max-width: none; grid-column: 2; margin: 0; font-size: 13px; }
  .review-prompt .choice-actions button { font-size: 14px; padding-inline: 10px; }
}
/* end */
</style>
<!-- end -->
