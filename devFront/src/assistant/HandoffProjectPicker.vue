<!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
<script setup>
import { computed } from 'vue';

const props = defineProps({
  proposal: { type: Object, required: true },
  entry: { type: Object, required: true },
  planTitle: String,
  busy: Boolean,
});
const emit = defineEmits(['match', 'save', 'cancel']);
const choices = defineModel('choices', { type: Object, required: true });
const roster = defineModel('roster', { type: String, required: true });
const roles = {
  collection: ['数采', '采集设备点值'],
  datasource: ['数据源', '提供工程使用的数据'],
  calculation: ['计算', '处理数据、计算结果'],
  alarm: ['报警', '判断和记录报警'],
};
const entryKind = computed(() => ['request', 'period'].includes(props.entry.kind) ? 'calculation' : props.entry.kind);
const rows = computed(() => props.proposal.choices.map((row) => ({
  ...row,
  picked: row.options.filter((m) => choices.value[row.kind].includes(m.projectId)),
})));
const total = computed(() => rows.value.reduce((sum, row) => sum + row.picked.length, 0));
const isEntry = (kind, id) => kind === entryKind.value && id === props.entry.projectId;
</script>

<template>
  <form class="project-picker" @submit.prevent="emit('save')">
    <header>
      <h2>{{ planTitle ? '「' + planTitle + '」用到哪些工程？' : '这个方案用到哪些工程？' }}</h2>
      <p>展开工程类型，勾选这次要一起调试的工程。同一类可以选多个，也可以暂时留空。</p>
      <p>保存后，从清单中的工程打开助手，都能接着核对连接。</p>
    </header>
    <details v-for="row in rows" :key="row.kind" class="role-group"
      :open="row.ambiguous && !row.selectedIds.length">
      <summary>
        <span class="role-name">{{ roles[row.kind][0] }}工程<small>{{ roles[row.kind][1] }}</small></span>
        <span class="picked-names">{{ row.picked.map((m) => m.name).join('、') ||
          (proposal.locked.includes(row.kind) ? '有已选工程当前不可查看' : row.ambiguous ? '请选择，可多选' : '暂未选择') }}</span>
        <span class="caret" aria-hidden="true">›</span>
      </summary>
      <div class="role-options">
        <p v-if="row.ambiguous && !row.picked.length" class="decision">有几个工程都可能用到，请勾选这次要调试的。</p>
        <p v-if="proposal.locked.includes(row.kind)">此类有已保存的工程当前不可查看，原记录会保留。</p>
        <p v-if="!row.options.length">没有找到当前可选的工程。可以先保存其他类型，之后再补。</p>
        <label v-for="candidate in row.options" :key="candidate.projectId" class="candidate">
          <input type="checkbox" v-model="choices[row.kind]" :value="candidate.projectId"
            :disabled="busy || isEntry(row.kind, candidate.projectId)" />
          <span><strong>{{ candidate.name }}</strong>
            <code v-if="row.options.some((m) => m !== candidate && m.name === candidate.name)">{{ candidate.projectId }}</code>
            <small>{{ isEntry(row.kind, candidate.projectId) ? '当前打开的工程，已加入本次选择' : candidate.reasons.at(-1) }}</small>
          </span>
        </label>
        <details v-if="row.options.length" class="evidence">
          <summary>查看工程标识和全部推荐依据</summary>
          <p v-for="m in row.options" :key="m.projectId"><strong>{{ m.name }}</strong> · <code>{{ m.projectId }}</code><br />{{ m.reasons.join(' · ') }}</p>
        </details>
      </div>
    </details>
    <details class="roster">
      <summary>我有工程名单，按名称查找</summary>
      <label>工程名称或“类型：工程标识”
        <textarea v-model="roster" rows="2" placeholder="每行一个，也可以用逗号分隔" />
      </label>
      <button type="button" :disabled="busy" @click="emit('match')">匹配名单</button>
    </details>
    <p v-if="proposal.unmatched.length" role="status">名单中尚未找到：{{ proposal.unmatched.join('、') }}</p>
    <p v-for="gap in proposal.gaps" :key="gap">{{ gap }}</p>
    <footer>
      <p v-if="proposal.locked.length">当前不可查看的已选工程会保留在清单里。</p>
      <small>仅保存到你的个人方案。工程连接仍需在 KF 中配置。</small>
      <div class="picker-actions">
        <button class="save" type="submit" :disabled="busy || !total">保存工程清单（{{ total }}）</button>
        <button type="button" :disabled="busy" @click="emit('cancel')">取消</button>
      </div>
    </footer>
  </form>
</template>

<style scoped>
.project-picker { color: var(--ink); font-size: 13px; overflow-wrap: anywhere; }
.project-picker header { margin-bottom: 16px; }
.project-picker h2 { margin: 0 0 7px; font-size: 19px; line-height: 1.4; }
.project-picker p, .project-picker small { color: var(--muted); line-height: 1.6; }
.project-picker p { margin: 3px 0; }
.role-group { margin: 0; border-top: 1px solid var(--line); }
.role-group > summary {
  display: grid; grid-template-columns: minmax(96px, 1fr) minmax(0, 2fr) 16px;
  align-items: center; gap: 10px; padding: 10px 2px; cursor: pointer; list-style: none;
}
.role-group > summary::-webkit-details-marker { display: none; }
.role-name { font-weight: 650; }
.role-name small, .candidate small, .candidate code { display: block; font-weight: 400; font-size: 12px; }
.picked-names { color: var(--ink); }
.caret { color: var(--muted); font-size: 19px; text-align: center; }
.role-group[open] > summary .caret { transform: rotate(90deg); }
.role-options { padding: 0 12px 9px; }
.role-options .decision { color: var(--blue); }
.candidate { display: flex; align-items: start; gap: 9px; padding: 6px 0; cursor: pointer; }
.candidate input { margin: 3px 0 0; width: 16px; height: 16px; flex: none; accent-color: var(--blue); }
.candidate strong { font-weight: 600; }
.evidence summary, .roster summary { color: var(--blue); cursor: pointer; padding: 5px 0; }
.evidence p { margin: 6px 0; }
.roster { padding: 8px 0; border-top: 1px solid var(--line); }
.roster label { display: grid; gap: 5px; margin: 5px 0 8px; }
.roster textarea { min-width: 0; padding: 8px; border: 1px solid var(--line); border-radius: 6px; font: inherit; }
.project-picker footer { padding: 10px 0 0; }
.picker-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 7px; }
.project-picker button {
  padding: 7px 12px; border-radius: 6px; border: 1px solid var(--line);
  font: inherit; color: var(--ink); background: white; cursor: pointer;
}
.project-picker .save { color: white; background: var(--blue); border-color: var(--blue); font-weight: 600; }
.project-picker .save:hover:enabled { background: #1e4eb9; }
.project-picker button:disabled { opacity: 0.55; cursor: default; }
.project-picker :is(button, summary, input, textarea):focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
</style>
<!-- end -->
