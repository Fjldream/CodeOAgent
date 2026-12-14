<!-- modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复 -->
<script setup>
import {computed,ref,watch} from 'vue';
import {ArrowRight,VideoPlay} from '@element-plus/icons-vue';
import {taskCost,taskCostLabel,taskResumeLabel,taskStage,tokenCount} from './studio-task-meter.js';

const props = defineProps({usage:{type:Object,required:true},actionable:Boolean,busy:Boolean});
defineEmits(['continue','stop']);
const counters = [['input','输入'],['output','输出'],['reasoning','推理'],['cacheRead','缓存读取'],['cacheWrite','缓存写入']];
const budget = computed(()=>[
  props.usage.tokenBudget && tokenCount(props.usage.tokenBudget)+' tokens',
  props.usage.costBudget && taskCost(props.usage.costBudget,props.usage.currency),
].filter(Boolean).join(' / '));
const increment = computed(()=>[
  props.usage.tokenStep && tokenCount(props.usage.tokenStep)+' tokens',
  props.usage.costStep && taskCost(props.usage.costStep,props.usage.currency),
].filter(Boolean).join(' 和 '));
const now = ref(Date.now());
const remaining = computed(()=>Math.max(0,Math.ceil(((props.usage.retryAt || 0)-now.value)/1000)));
watch(()=>props.actionable && props.usage.retryAt,(retryAt,_,cleanup)=>{
  now.value=Date.now();
  if (!retryAt || !remaining.value) return;
  const timer=setInterval(()=>{
    now.value=Date.now();
    if (!remaining.value) clearInterval(timer);
  },1000);
  cleanup(()=>clearInterval(timer));
},{immediate:true});
</script>

<template>
  <div class="task-meter" data-testid="task-usage">
    <details>
      <summary>
        <ArrowRight class="caret" aria-hidden="true"/>
        <span>任务累计</span>
        <span>{{ tokenCount(usage.total) }} tokens</span>
        <span>{{ taskCostLabel(usage) }}</span>
      </summary>
      <div class="receipt">
        <dl>
          <div v-for="[field,label] in counters" :key="field">
            <dt>{{ label }}</dt><dd>{{ tokenCount(usage[field]) }}</dd>
          </div>
          <div><dt>模型调用</dt><dd>{{ tokenCount(usage.calls) }}</dd></div>
        </dl>
        <p v-if="usage.unpriced">有 {{ usage.unpriced }} 次调用未提供价格。</p>
        <p v-if="usage.missing">有 {{ usage.missing }} 次调用缺少完整用量回执。</p>
        <p v-if="usage.estimated">费用按配置单价估算，以供应商账单为准。</p>
        <p v-if="budget">当前预算　{{ budget }}</p>
        <p v-if="taskStage(usage)">执行阶段　{{ taskStage(usage) }}</p>
        <p>任务编号　<code>{{ usage.id }}</code></p>
        <p class="hint">同一任务截至本轮的累计用量，接回记录无需相加。</p>
      </div>
    </details>
    <template v-if="actionable">
      <p v-if="usage.pause==='budget' && increment" class="notice">继续将从当前用量起追加 {{ increment }}。</p>
      <div class="actions">
        <el-button type="primary" native-type="button" :icon="VideoPlay"
          :disabled="busy || remaining>0" @click="$emit('continue')">
          {{ taskResumeLabel(usage.pause) }}<template v-if="remaining">（{{ remaining }} 秒）</template>
        </el-button>
        <el-button native-type="button" :disabled="busy" @click="$emit('stop')">停止任务</el-button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.task-meter {margin-top:8px;min-width:0;color:#586982;font:13px/1.6 system-ui,sans-serif;font-variant-numeric:tabular-nums}
summary,.actions {display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
summary {width:fit-content;max-width:100%;cursor:pointer;list-style:none;overflow-wrap:anywhere}
summary::-webkit-details-marker {display:none}
summary:focus-visible {outline:2px solid var(--el-color-primary);outline-offset:3px}
summary:hover,details[open] summary {color:var(--el-color-primary)}
summary span+span::before {content:"·";margin-right:8px}
.caret {width:12px;height:12px}
details[open] .caret {transform:rotate(90deg)}
.receipt {margin-top:7px;padding:10px 12px;background:#f6f8fc;border:1px solid #e1e7f0;border-radius:8px;overflow-wrap:anywhere}
dl {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));gap:9px 12px;padding:0 0 9px;margin:0 0 8px;border-bottom:1px solid #e1e7f0}
dd {margin:0;color:#182941;font-weight:600;font-size:15px}
code {font-size:12px;user-select:all}
p {margin:3px 0}
.hint {font-size:12px}
.notice {margin-top:8px;color:#85500a}
.actions {margin-top:10px}
.actions :deep(.el-button) {margin:0;min-height:34px;padding-inline:12px;font-size:14px;border-radius:6px}
</style>
<!-- end -->
