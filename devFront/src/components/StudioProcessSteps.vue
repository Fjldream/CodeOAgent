<!-- modified by jinlong.feng at 2026-12-11 智能客户端改稿过程步骤 -->
<script setup>
import {computed} from 'vue';
import ThoughtChain from 'vue-element-plus-x/es/ThoughtChain/index.js';

const props = defineProps({steps:{type:Array,required:true},status:String});
const titles = {read:'读取工程',write:'生成文件改动',preview:'校验运行预览',other:'任务进度'};
function statusText(step) {
  if (step.state === 'failed') return props.status === 'interrupted' && step === props.steps.at(-1) ? '已中断' : '未通过';
  if (step.state === 'paused' || (step.state === 'running' && props.status !== 'active')) return '已中断';
  return step.state === 'running' ? '进行中' : '已完成';
}
const items = computed(() => {
  const groups = new Map();
  for (const step of props.steps) {
    const category = Object.hasOwn(titles,step.category) ? step.category : 'other';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(step);
  }
  // Keep infrastructure messages available without interrupting the file and preview stages.
  const categories = [...groups.keys()].filter(key => key !== 'other');
  if (groups.has('other')) categories.push('other');
  return categories.map(category => {
    const steps = groups.get(category);
    const last = steps.at(-1);
    const state = statusText(last);
    const files = [...new Set(steps.map(step => step.detail).filter(Boolean))];
    let summary = state;
    if ((category === 'read' || category === 'write') && files.length)
      summary = files.length === 1 ? files[0].split('/').at(-1) : files.length + ' 个文件';
    if (state === '进行中' && summary !== state) summary += ' · 进行中';
    if (category === 'preview' && last.label === '预览校验通过') summary = '已通过';
    if (category === 'other') summary = steps.length + ' 项';
    return {
      id:category, hideTitle:true, isCanExpand:true,
      thinkTitle:titles[category] + ' · ' + summary,
      thinkContent:steps.map(step => [statusText(step) + '  ' + step.label, step.detail].filter(Boolean).join('\n')).join('\n\n'),
      status:state === '进行中' ? 'loading' : state === '未通过' ? 'error' : 'success',
      state
    };
  });
});
</script>
<template>
  <div class="process-chain" aria-label="执行步骤明细">
    <ThoughtChain :thinking-items="items" dot-size="small" max-width="100%">
      <template #icon="{item}"><span aria-hidden="true" class="process-dot" :class="item.status" :data-state="item.state"/></template>
    </ThoughtChain>
  </div>
</template>
<style scoped>
.process-chain {margin:6px 0 4px;padding:12px 12px 4px;background:#f7f9fc;border:1px solid #e1e7ef;border-radius:8px;min-width:0}
.process-chain :deep(.el-timeline) {padding-left:7px;margin:0}
.process-chain :deep(.el-timeline-item) {padding-bottom:7px}
.process-chain :deep(.el-timeline-item__wrapper) {padding-left:20px}
.process-dot {display:block;width:8px;height:8px;border-radius:50%;background:#618b79;margin:9px 0 0 2px}
.process-dot.loading {background:#3168da}
.process-dot.error {background:#ba543e}
.process-dot[data-state="已中断"] {background:#8491a5}
.process-chain :deep(.el-collapse) {border:0}
.process-chain :deep(.el-collapse-item__header) {min-height:28px;height:auto;background:transparent;text-align:left;color:#374a63;font-size:13px}
.process-chain :deep(.el-collapse-item__wrap) {background:transparent}
.process-chain :deep(.el-collapse-item__content) {padding:6px 0 8px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;color:#53657a}
</style>
<!-- end -->
