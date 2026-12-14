<!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
<script setup>
import { computed } from 'vue';
import { ArrowRight, ArrowUp, CircleCheck, Document, Link, Tickets } from '@element-plus/icons-vue';

const props = defineProps({
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
  title: String,
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
  deferredTitle: String,
  // end
  reviewStep: String,
  // end
  board: Object,
  data: Object,
  pending: Array,
  confirmed: Array,
  busy: Boolean,
});
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化
defineEmits(['collapse', 'open', 'decide', 'locate', 'resume-review']);
// end

const members = computed(() => [...(props.board?.members ?? []), ...(props.board?.extras ?? [])]);
const steps = computed(() => props.board?.steps ?? []);
const completed = computed(() => steps.value.filter(step => step.status === '已回读' && !step.review));
const outstanding = computed(() => steps.value.filter(step => !completed.value.includes(step)));
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
const activeCheck = computed(() => {
  if (props.reviewStep !== undefined) {
    const rows = outstanding.value.filter(step => step.key === props.reviewStep);
    return props.reviewStep && rows.length === 1 ? rows[0] : undefined;
  }
  const latest = props.data.turns.at(-1);
  if (!latest?.id || latest.status !== 'done') return;
  const proposals = props.pending.filter(item => item.run === latest.id && item.base === props.data.revision);
  return proposals.length === 1 ? proposals[0] : undefined;
});
// end
const done = computed(() => completed.value.length + props.confirmed.length);
const remaining = computed(() => outstanding.value.length + props.pending.length);
const total = computed(() => done.value + remaining.value);
const records = computed(() => props.data.turns.filter(turn =>
  turn.status !== 'hidden' && (turn.evidence || turn.activities?.length)).slice().reverse());
const titleOf = body => body.split('\n').find(line => line.trim()) || '方案提议';
</script>

<template>
  <aside class="plan-summary" aria-label="方案清单">
    <header>
      <button type="button" title="查看完整方案清单" @click="$emit('open')">
        <Tickets />方案清单
      </button>
      <button type="button" class="collapse" title="收起方案清单" aria-label="收起方案清单" @click="$emit('collapse')">
        <ArrowUp />
      </button>
    </header>
    <div class="summary-content">
      <section class="plan-overview">
        <button type="button" title="查看方案详情" @click="$emit('open')">{{ title }}</button>
        <div v-if="total" class="completion" :title="'已确认提议 ' + confirmed.length + ' 项，已回读绑定 ' + completed.length + ' 项'">
          <progress :value="done" :max="total" aria-label="方案完成度" />
          <span>已完成 {{ done }} / {{ total }}</span>
        </div>
        <p v-if="board?.membership === 'outside'">当前工程尚未加入此方案。</p>
        <p v-else-if="board?.appPending">目标实例待复核，请检查权限或节点。</p>
        <p v-else-if="!total">暂无方案条目</p>
        <button v-if="!total || board?.membership === 'outside' || board?.appPending" type="button" class="link" @click="$emit('open')">
          查看方案详情 <ArrowRight />
        </button>
      </section>
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 -->
      <button v-if="deferredTitle" type="button" class="deferred-action" @click="$emit('resume-review')">
        待处理 · {{ deferredTitle }} <ArrowRight />
      </button>
      <!-- end -->
      <section v-if="remaining" class="pending">
        <h3>待确认 <span>{{ remaining }}</span></h3>
        <details v-for="item in pending" :key="item.id" class="check-row">
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
          <summary :aria-current="activeCheck === item ? 'step' : undefined" :title="item.body"><i /> <b>{{ titleOf(item.body) }}</b><ArrowRight /></summary>
          <!-- end -->
          <div class="substance">
            <p>{{ item.body }}</p>
            <p v-if="item.base !== data.revision">方案已更新，请重新核对并生成提议。</p>
            <button type="button" class="link" :disabled="busy || item.base !== data.revision"
              @click="$emit('decide', item.id, 'confirmed')">确认加入清单</button>
            <button type="button" :disabled="busy" @click="$emit('decide', item.id, 'rejected')">拒绝</button>
          </div>
        </details>
        <details v-for="step in outstanding" :key="step.key" class="check-row">
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 -->
          <summary :aria-current="activeCheck === step ? 'step' : undefined" :title="step.title"><i /> <b>{{ step.title }}</b><ArrowRight /></summary>
          <!-- end -->
          <div class="substance">
            <strong>{{ step.status }}</strong>
            <p>{{ step.detail }}</p>
            <p v-if="step.next">{{ step.next }}</p>
            <button type="button" class="link" @click="$emit('open')">查看绑定状态 <ArrowRight /></button>
          </div>
        </details>
      </section>
      <details class="record-section">
        <summary><CircleCheck />已完成 <span>{{ done }}</span><ArrowRight /></summary>
        <p v-if="!done">暂无已确认的提议或已回读的绑定。</p>
        <p v-for="item in confirmed" :key="item.id">{{ item.body }}</p>
        <p v-for="step in completed" :key="step.key"><strong>{{ step.title }} · 已回读</strong>{{ step.detail }}</p>
      </details>
      <details class="record-section">
        <summary><Link />关联工程 <span v-if="board?.membership === 'inside'">{{ members.length }}</span><ArrowRight /></summary>
        <p v-for="member in members" :key="member.kind + member.projectId" :title="member.projectId">{{ member.name }}</p>
        <p v-if="board?.locked?.length">部分工程当前不可查看。</p>
        <p v-else-if="!members.length">当前没有可显示的关联工程。</p>
        <button type="button" class="link" @click="$emit('open')">查看方案详情 <ArrowRight /></button>
      </details>
      <details class="record-section">
        <summary><Document />核对记录 <ArrowRight /></summary>
        <p v-if="!records.length && !board?.history?.length">暂无核对记录。</p>
        <button v-for="turn in records" :key="turn.id" type="button" class="record" @click="$emit('locate', turn.id)">
          {{ turn.question || turn.created }}
        </button>
        <p v-for="entry in board?.history" :key="entry.id">
          <strong>{{ entry.title }} · {{ entry.state }}</strong>{{ entry.detail }}<small>{{ entry.at }}</small>
        </p>
      </details>
    </div>
  </aside>
</template>

<style scoped>
.plan-summary {
  display: flex;
  flex-direction: column;
  flex: none;
  width: clamp(238px, 27.4%, 360px);
  min-width: 0;
  padding-inline: clamp(14px, 1.75cqw, 22px);
  border-left: 1px solid var(--line);
  background: #fdfdfe;
  font-size: 15px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
header, button, summary, h3, .completion {
  display: flex;
  align-items: center;
  gap: 10px;
}
header {
  justify-content: space-between;
  flex: none;
  height: 51px;
  font-size: 17px;
  font-weight: 600;
  border-bottom: 1px solid var(--line);
}
.plan-summary button {
  min-width: 0;
  background: none;
  color: inherit;
  border: 0;
  font: inherit;
  text-align: left;
  white-space: normal;
  padding: 0;
  cursor: pointer;
}
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
button:hover:enabled, summary:hover, .link, .check-row summary[aria-current="step"] b { color: var(--blue); }
.check-row[open] b { font-weight: 600; }
/* end */
button:disabled { cursor: default; opacity: .5; }
svg { width: 19px; height: 19px; flex: none; color: var(--muted); }
.plan-summary .collapse { justify-content: center; height: 32px; width: 32px; }
.collapse:hover { background: var(--soft); }
.collapse svg, summary > svg:last-child { width: 14px; height: 14px; margin-left: auto; }
.summary-content { min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; }
section, .record-section { border-bottom: 1px solid var(--line); }
.plan-overview, .pending { padding: 16px 0 14px; }
.plan-summary .plan-overview > button:first-child, h3 { font-size: 16px; font-weight: 600; }
.completion { gap: 12px; margin-top: 10px; color: var(--muted); font-size: 14px; white-space: nowrap; }
progress { flex: 1; min-width: 0; height: 6px; border: none; border-radius: 5px; background: #e3e7ee; accent-color: var(--blue); }
progress::-webkit-progress-bar { border-radius: 5px; background: #e3e7ee; }
progress::-webkit-progress-value { border-radius: 5px; background: var(--blue); }
h3 { margin: 0 0 6px; }
h3 span, summary span { padding: 0 10px; color: var(--ink); border-radius: 15px; background: #edf0f5; font: 500 14px/21px system-ui; }
summary { min-height: 49px; list-style: none; cursor: pointer; font-weight: 600; }
summary::-webkit-details-marker { display: none; }
details[open] > summary > svg:last-child { transform: rotate(90deg); }
.pending { padding-bottom: 20px; }
.check-row summary { min-height: 35px; }
.check-row i { flex: none; margin-inline: 2px 6px; width: 17px; height: 17px; border: 1px solid #8896aa; border-radius: 50%; }
.check-row b { min-width: 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; font-weight: 500; }
.substance { padding: 3px 0 7px 35px; }
.substance, .record-section p, .record, .plan-overview p { color: var(--muted); font-size: 14px; }
p { margin: 0 0 10px; white-space: pre-wrap; }
.plan-overview p { margin: 8px 0 0; }
strong, small { display: block; }
.plan-summary :is(.substance button, .link, .record) { padding-block: 7px; }
.plan-summary :is(.substance button, .link) { display: inline-flex; margin-right: 10px; gap: 2px; font-size: 14px; }
.link svg { width: 12px; color: inherit; }
.plan-summary .record { display: block; width: 100%; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
button:focus-visible, summary:focus-visible { outline: 2px solid var(--blue); outline-offset: -2px; }
@container assistant (max-height: 460px) { header { height: 36px; font-size: 15px; } }
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修 */
@container assistant (min-width: 980px) and (min-height: 461px) {
  .plan-summary { font-size: 16px; }
  header { font-size: 18px; }
  header button, .record-section > summary { gap: 14px; }
  .plan-summary .plan-overview > button:first-child, h3 { font-size: 17px; }
  .plan-summary svg { width: 20px; height: 20px; color: #37455c; }
  .plan-summary :is(.collapse, summary, .link) > svg:last-child { width: 16px; height: 16px; }
  .record-section > summary > svg:first-child { margin-inline: 2px 4px; }
  .record-section > summary > span { margin-left: -4px; }
  .plan-summary .plan-overview { padding-bottom: 12px; }
  .pending { padding-top: 13px; padding-bottom: 23px; }
  .check-row i { width: 18px; height: 18px; margin-inline: 3px 8px; }
  .check-row b { font-size: 15px; }
}
/* end */
/* modified by jinlong.feng at 2026-12-12 智能客户端与开发助手流程优化 */
.plan-summary .deferred-action { display: flex; justify-content: space-between; align-items: center; width: 100%; border: 1px solid #d9e3f6; border-radius: 7px; padding: 9px; color: #2456ac; background: #f4f8ff; font-size: 13px; text-align: left; overflow-wrap: anywhere; }
.plan-summary .deferred-action svg { flex: none; width: 14px; }
.plan-summary .deferred-action:hover { background: #eaf2ff; }
/* end */
</style>
<!-- end -->
