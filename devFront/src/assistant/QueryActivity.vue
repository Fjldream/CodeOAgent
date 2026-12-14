<!-- modified by jinlong.feng at 2026-12-12 对话界面细节统一 -->
<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowRight, Check, Loading, Warning } from '@element-plus/icons-vue';

const props = defineProps({
  steps: { type: Array, default: () => [] },
  status: String,
  created: String,
  completedAt: Number,
  clockOffset: { type: Number, default: 0 },
  phaseLabel: String,
  progress: String,
  resultLabel: String,
  hasDetails: Boolean,
});

const expanded = ref(false);
const now = ref(Date.now());
const active = computed(() => props.status === 'active');
const canExpand = computed(() => props.status !== 'hidden' && (props.steps.length > 0 || props.hasDetails));
watch(active, (isActive, previous, onCleanup) => {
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
function runningLabel(label) {
  return /^(正在|等待|模型|已)/.test(label) ? label : '正在' + label;
}
const phase = computed(() => {
  if (props.status === 'hidden') return '';
  if (props.phaseLabel) return props.phaseLabel;
  if (active.value) {
    const running = props.steps.findLast(step => step.state === 'running');
    if (running) return runningLabel(running.label);
    const latest = props.steps.at(-1);
    if (latest?.state === 'failed') return latest.label;
    if (props.steps.length && props.progress === '正在核对本轮入口') return '正在处理回复';
    return props.progress || '等待回复';
  }
  if (props.status === 'failed') {
    const last = props.steps.findLast(step => step.state === 'failed') || props.steps.at(-1);
    return last ? '未完成 · ' + last.label : '未完成';
  }
  if (props.status === 'interrupted') return '已中断';
  if (props.status === 'partial') return '部分完成';
  if (props.status === 'unavailable') return '模型未启用';
  if (duration.value || props.resultLabel) return '';
  const done = props.steps.filter(step => step.state === 'done').length;
  if (!props.steps.length) return canExpand.value ? '核对详情' : '';
  return done === props.steps.length ? '已完成 ' + done + ' 项核对' : '已完成 ' + done + ' / ' + props.steps.length + ' 项核对';
});
</script>
<template>
  <div class="query-activity" :class="{ 'activity-failed': status === 'failed' }">
    <div class="turn-heading">
      <span class="turn-brand" aria-hidden="true">KF</span>
      <strong class="turn-author">KF 助手</strong>
      <component :is="canExpand ? 'button' : 'span'" v-if="status !== 'hidden' && (phase || duration || resultLabel)"
        class="activity-summary" :type="canExpand ? 'button' : undefined"
        :aria-expanded="canExpand ? expanded : undefined" @click="canExpand && (expanded = !expanded)">
        <span class="activity-text">
          <span v-if="phase" aria-live="polite">{{ phase }}</span>
          <span v-if="duration" class="activity-duration" role="timer" aria-live="off">{{ active ? '已用' : '用时' }} {{ duration }}</span>
          <span v-if="resultLabel">{{ resultLabel }}</span>
        </span>
        <ArrowRight v-if="canExpand" :class="{ expanded }" aria-hidden="true" />
        <span v-if="canExpand" class="activity-sr">执行步骤</span>
      </component>
    </div>
    <div v-if="expanded && canExpand" class="activity-detail">
      <slot name="steps">
        <ul v-if="steps.length">
          <li v-for="step in steps" :key="step.step">
            <small v-if="elapsed(step.startedAt)" class="step-offset">+{{ elapsed(step.startedAt) }}</small>
            <Check v-if="step.state === 'done'" aria-hidden="true" />
            <Loading v-else-if="active && step.state === 'running'" class="loading" aria-hidden="true" />
            <Warning v-else aria-hidden="true" />
            <span>{{ active && step.state === 'running' ? runningLabel(step.label) : step.label }}</span>
            <small v-if="step.detail">{{ step.detail }}</small>
            <small v-else-if="step.state === 'failed'">未成功</small>
            <small v-else-if="!active && step.state === 'running'">已中断</small>
          </li>
        </ul>
      </slot>
      <slot name="details"/>
    </div>
  </div>
</template>
<style scoped>
.query-activity { margin: 0 0 6px; font: inherit; min-width: 0; }
.turn-heading { display: grid; grid-template-columns: var(--turn-mark-size, 22px) max-content minmax(0, 1fr); align-items: baseline; gap: 7px; }
.turn-brand { align-self: start; display: grid; place-items: center; width: var(--turn-mark-size, 22px); height: var(--turn-mark-size, 22px); border-radius: 6px; font: italic 800 15px/1 system-ui,sans-serif; letter-spacing: -.08em; background: #edf2fa; color: var(--blue, #315ed6); }
.turn-author { font-size: 14px; line-height: 22px; font-weight: 600; color: var(--ink, #232c38); white-space: nowrap; }
.activity-summary { min-width: 0; justify-self: start; display: inline-flex; align-items: baseline; gap: 4px; padding: 2px 0; border: 0; background: none; color: #566476; font: inherit; font-size: 12px; line-height: 1.5; text-align: start; font-variant-numeric: tabular-nums; }
button.activity-summary { cursor: pointer; }
button.activity-summary:hover { color: var(--blue, #2457ab); }
button.activity-summary:focus-visible { outline: 2px solid var(--blue, #2457ab); outline-offset: 2px; border-radius: 3px; }
.activity-failed .activity-summary { color: #9b482c; }
.activity-text { min-width: 0; overflow-wrap: anywhere; }
.activity-text > span + span::before { content: '·' / ''; padding-inline: .4em; }
.activity-duration { white-space: nowrap; }
.activity-summary svg { flex: none; width: 10px; height: 10px; align-self: center; }
.expanded { transform: rotate(90deg); }
.activity-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.activity-detail { color: #536477; font-size: 12px; line-height: 1.55; margin: 5px 0 7px; overflow-wrap: anywhere; }
ul { list-style: none; margin: 0 0 0 7px; padding: 1px 0 1px 12px; border-left: 1px solid #d5dfeb; }
li { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 7px; margin: 4px 0; }
li svg { align-self: center; width: 13px; height: 13px; flex: none; }
li small { font-size: inherit; }
.step-offset { min-width: 4em; font-variant-numeric: tabular-nums; }
.loading { animation: activity-spin 1.3s linear infinite; }
@keyframes activity-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .loading { animation: none; } }
</style>
<!-- end -->
