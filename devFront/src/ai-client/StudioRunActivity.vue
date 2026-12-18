<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<script setup>
import {computed,nextTick,ref,watch} from 'vue';
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
import {activityAge,activityForTurn,activitySummary,compileFeedback,describeActivity} from './studio-run-activity.js';

const props = defineProps({receipt:{type:Object,required:true},answer:String,live:Boolean,disconnected:Boolean});
// end
const clock = new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const now = ref(Date.now());
const expanded = ref(false);
const log = ref();
// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
const rows = computed(()=>activityForTurn(props.receipt));
const partial = computed(()=>rows.value.some((row,index)=>row.id!==index+1));
const summary = computed(()=>activitySummary(rows.value,props.live));
const normalized = text=>(text || '').replace(/\s+/gu,' ').trim();
const answer = computed(()=>normalized(props.answer));
function historyMessage(row) {
  if (row.kind!=='progress' || !expanded.value) return '';
  const text = normalized(row.text);
  const excerpt = text.length>=239 && text.endsWith('…') ? text.slice(0,-1) : text;
  if (answer.value.includes(excerpt) || (summary.value.source==='WorkBuddy' && normalized(summary.value.text)===text))
    return '';
  return row.text;
}
// end
const latest = computed(()=>rows.value.at(-1));
const visible = computed(()=>expanded.value ? rows.value : props.live ? rows.value.slice(-3) : []);
const age = computed(()=>Math.max(0,now.value - (latest.value?.at || now.value) + (props.receipt.clockOffset || 0)));
const silent = computed(()=>props.live && !props.disconnected && age.value>=60000);
watch(()=>props.live,(live,_,cleanup)=>{
  if (!live) return;
  now.value = Date.now();
  const timer = setInterval(()=>{ now.value=Date.now(); },1000);
  cleanup(()=>clearInterval(timer));
},{immediate:true});

// Keep following only while the reader is at the end of the expanded log.
watch([expanded,()=>latest.value?.id],async ([open],[wasOpen])=>{
  const node = log.value;
  if (!open || (wasOpen && node && node.scrollHeight-node.scrollTop-node.clientHeight>12)) return;
  await nextTick();
  if (log.value) log.value.scrollTop=log.value.scrollHeight;
});
</script>

<template>
  <section v-if="latest" class="activity" aria-label="执行过程">
    <!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
    <div v-if="summary.text" class="progress-text" role="status" aria-label="开发进度" aria-atomic="true">
      <span class="source">{{ summary.source }}<time v-if="summary.sentAt!=null"> · {{ clock.format(summary.sentAt) }}</time></span>
      <div>{{ summary.text }}</div>
    </div>
    <div v-if="summary.problem" class="progress-text problem" role="status" aria-label="编译反馈">
      <span class="source">KF 编译反馈</span>
      <div>{{ compileFeedback(summary.problem) }}</div>
    </div>
    <!-- end -->
    <div class="activity-head">
      <button type="button" :aria-expanded="expanded" :aria-label="expanded ? '收起执行过程' : '展开执行过程'"
        @click="expanded=!expanded">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>
        {{ expanded ? '收起过程' : '执行过程' }} <span>{{ rows.length }} 条</span>
      </button>
      <span v-if="live" :class="{delayed:silent || disconnected}">最近活动 · {{ activityAge(age) }}</span>
    </div>
    <ol v-if="visible.length" ref="log" :class="{expanded}">
      <!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
      <li v-if="expanded && partial" class="cutoff">本轮部分记录已省略，保留 {{ rows.length }} 条。</li>
      <!-- end -->
      <li v-for="row in visible" :key="row.id" :class="{problem:row.kind.endsWith('-error'),
        latest:live && !disconnected && !silent && row===latest}">
        <time>{{ clock.format(row.at) }}</time>
        <!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
        <span v-if="historyMessage(row)" class="progress-line"><span class="source">WorkBuddy</span>{{ row.text }}</span>
        <span v-else-if="expanded && row.kind==='compile-error' && row.id!==summary.problem?.id">{{ compileFeedback(row) }}</span>
        <span v-else>{{ describeActivity(row) }}<strong v-if="row.file" :title="row.file">
          {{ expanded ? row.file : row.file.split('/').at(-1) }}</strong></span>
        <!-- end -->
      </li>
    </ol>
    <p v-if="disconnected" class="delayed" role="status">连接中断，正在重新获取进度。不会重复发送。</p>
    <p v-else-if="silent" class="delayed" role="status">超过 1 分钟没有新操作，仍在查询任务状态。</p>
  </section>
</template>

<style scoped>
.activity { margin:4px 0 9px; min-width:0; font-size:13px; line-height:1.55; }
.activity-head { display:flex; align-items:center; flex-wrap:wrap; gap:3px 10px; justify-content:space-between; }
.activity-head span,time,.cutoff { font-size:12px; font-weight:400; color:var(--muted); font-variant-numeric:tabular-nums; }
.activity-head button { display:inline-flex; align-items:center; gap:5px; padding:3px 0; background:none;
  color:inherit; cursor:pointer; font:inherit; font-weight:500; border:none; }
.activity-head button:hover,.latest { color:var(--blue); }
.activity-head svg { width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:1.5; }
button[aria-expanded=true] svg { transform:rotate(90deg); }
.activity ol { list-style:none; margin:4px 0 0 5px; padding:0 3px 0 11px; border-left:2px solid var(--line); }
.activity ol.expanded { max-height:226px; overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin; }
.activity li { display:flex; align-items:baseline; gap:10px; padding:2px 0; }
.activity li span { min-width:0; overflow-wrap:anywhere; white-space:normal; }
.activity time { flex:none; }
.activity strong { font-weight:500; margin-inline-start:.35em; }
.activity .delayed,.activity .problem { color:var(--el-color-warning-dark-2,#935700); }
.activity p { margin:5px 0 0; }
/* modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 */
.progress-text { margin:4px 0 10px; font-size:15px; line-height:1.65; color:var(--el-text-color-primary,#17283e); }
.progress-text,.progress-line { white-space:pre-wrap; overflow-wrap:anywhere; }
.activity .source { display:block; font-size:12px; line-height:1.6; color:var(--muted); font-weight:500; }
.activity .problem .source { color:inherit; }
.activity li .progress-line { white-space:pre-wrap; }
/* end */
</style>
<!-- end -->
