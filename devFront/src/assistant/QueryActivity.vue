<!-- modified by jinlong.feng at 2026-11-23 KF计算工程业务总览 -->
<script setup>
// modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤
import { computed, ref, watch } from 'vue';
import { ArrowRight, Check, Loading, Warning } from '@element-plus/icons-vue';

const props = defineProps({
  steps: { type: Array, required: true },
  status: String,
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
  showLiveSteps: Boolean,
// end

  created: String,
  completedAt: Number,
  clockOffset: { type: Number, default: 0 },
  // modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
  progress: String,
  hasDetails: Boolean,
  // end
});
// modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态
const canExpand = computed(() => props.steps.length > 0 || props.hasDetails);
// end
const active = computed(() => props.status === 'active');
const expanded = ref(false);
const now = ref(Date.now());
watch(active, (isActive, previous, onCleanup) => {
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
  if (isActive || !previous || !props.showLiveSteps) expanded.value = isActive && props.showLiveSteps;
// end
  if (!isActive) return;
  now.value = Date.now();
  const timer = setInterval(() => { now.value = Date.now(); }, 1000);
  onCleanup(() => clearInterval(timer));
}, { immediate: true });

const start = computed(() => Date.parse(props.created));
function elapsed(at) {
  if (!Number.isFinite(at) || !Number.isFinite(start.value)) return '';
  const seconds = Math.max(0, Math.floor((at - start.value) / 1000));
  return seconds < 60 ? seconds + ' 秒' : Math.floor(seconds / 60) + ' 分 ' + seconds % 60 + ' 秒';
}
const duration = computed(() => elapsed(active.value ? now.value + props.clockOffset : props.completedAt));
const phase = computed(() => {
  if (active.value) {
    const running = props.steps.find(step => step.state === 'running');
// modified by jinlong.feng at 2026-12-07 开发助手实时处理状态
    if (running) return running.label === '模型正在思考' ? running.label : '正在' + running.label;
    const latest = props.steps.at(-1);
    if (props.showLiveSteps && latest?.state === 'failed' && latest.detail) return latest.label;
// end
    if (props.steps.length && props.progress === '正在核对本轮入口') return '正在处理回复';
    return props.progress || '正在处理回复';
  }
  if (props.status === 'interrupted') return '已中断';
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  if (props.status === 'partial') return '部分完成';
// end
  if (props.status === 'failed') return '未完成';
  if (props.status === 'unavailable') return '模型未启用';
  if (duration.value) return '';
  const done = props.steps.filter(step => step.state === 'done').length;
  return done === props.steps.length ? '已完成 ' + done + ' 项核对' : '已完成 ' + done + ' / ' + props.steps.length + ' 项核对';
});
// end
</script>
<template>
  <!-- modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤 -->
  <div class="query-activity">
    <!-- modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态 -->
    <component :is="canExpand ? 'button' : 'span'" class="activity-summary"
      :type="canExpand ? 'button' : undefined" :aria-expanded="canExpand ? expanded : undefined"
      @click="canExpand && (expanded = !expanded)">
      <slot name="summary" :active="active" :phase="phase" :duration="duration">
        <span v-if="phase" aria-live="polite">{{ phase }}</span>
        <span v-if="phase && duration" aria-hidden="true">·</span>
        <span v-if="duration">{{ active ? '已用' : '用时' }} {{ duration }}</span>
      </slot>
      <ArrowRight v-if="canExpand" :class="{ expanded }" aria-hidden="true" />
    </component>
    <!-- end -->
    <!-- end -->
    <ul v-if="expanded">
      <li v-for="step in steps" :key="step.step">
        <!-- modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤 -->
        <small v-if="elapsed(step.startedAt)" class="step-offset">+{{ elapsed(step.startedAt) }}</small>
        <!-- end -->
        <Check v-if="step.state === 'done'" aria-hidden="true" />
        <Loading
          v-else-if="active && step.state === 'running'"
          class="loading"
          aria-hidden="true"
        />
        <Warning v-else aria-hidden="true" />
        <!-- modified by jinlong.feng at 2026-12-07 开发助手实时处理状态 -->
        <span>{{ active && step.state === 'running' && step.label !== '模型正在思考' ? '正在' : '' }}{{ step.label }}</span>
        <!-- end -->
        <small v-if="step.detail">{{ step.detail }}</small>
        <small v-else-if="step.state === 'failed'">未成功</small>
        <small v-else-if="!active && step.state === 'running'">已中断</small>
      </li>
    </ul>
    <!-- modified by jinlong.feng at 2026-12-03 智能客户端逐轮回复状态 -->
    <slot v-if="expanded" name="details" />
    <!-- end -->
  </div>
</template>
<style scoped>
.query-activity {
  margin: 4px 0 8px;
  color: #53667d;
  font-size: 12px;
  line-height: 1.55;
}
button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 0;
  padding: 3px 1px;
  cursor: pointer;
  font: inherit;
  color: inherit;
}
button:hover {
  color: #244c7c;
}
svg {
  width: 13px;
  height: 13px;
  flex: none;
}
button svg {
  width: 10px;
}
.expanded {
  transform: rotate(90deg);
}
ul {
  list-style: none;
  margin: 3px 0 0 5px;
  padding: 2px 0 2px 12px;
  border-left: 1px solid #d5dfeb;
}
li {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px 7px;
  margin: 4px 0;
}
li svg {
  align-self: center;
}
li small {
  font-size: inherit;
  color: #596b80;
}
.loading {
  animation: activity-spin 1.3s linear infinite;
}
@keyframes activity-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .loading {
    animation: none;
  }
}
/* modified by jinlong.feng at 2026-11-25 KF对话用时与核对步骤 */
.activity-summary {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.activity-summary svg { align-self: center; }
.step-offset { min-width: 4em; font-variant-numeric: tabular-nums; }
/* end */
</style>
<!-- end -->
