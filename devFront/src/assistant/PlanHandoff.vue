<!-- modified by jinlong.feng at 2026-11-24 KF半成品方案接手 -->
<script setup>
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
// end
import { assistantJson } from './api.js';
// modified by jinlong.feng at 2026-11-24 KF方案接手入口呈现
import { Connection, Right } from '@element-plus/icons-vue';
// end
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
import HandoffProjectPicker from './HandoffProjectPicker.vue';
// end
const props = defineProps({
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  planTitle: String,
  // end
  plan: String,
  chat: String,
  context: Object,
  token: Function,
  // modified by jinlong.feng at 2026-11-24 新建方案与工程接手分离
  expanded: Boolean,
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
  summarized: Boolean,
  // end
  // end
});
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
const emit = defineEmits(['open', 'continue', 'membership', 'review','task-shown']);
// end
// end
// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
const labels = { collection: '数采', datasource: '数据源', calculation: '计算', alarm: '报警', 'smart-client': '智能客户端' };
// end
const board = ref(null),
  proposal = ref(null),
  choices = ref({}),
  roster = ref('');
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
const visibleLabels=computed(()=>Object.fromEntries(Object.entries(labels).filter(([kind])=>
  board.value?.taskRoles?.includes(kind) || board.value?.locked?.includes(kind) ||
  [...(board.value?.members ?? []),...(board.value?.extras ?? [])].some(p=>p.kind===kind))));
const otherEntry = computed(() => {
// end
  const kind = ['period', 'request'].includes(props.context.kind) ? 'calculation' : props.context.kind;
  return board.value?.extras?.find((m) => m.kind === kind && m.projectId === props.context.projectId);
});
function inspectMember(m) {
  return run('focus', { inspectProject: { kind: m.kind, projectId: m.projectId } });
}
// end
const busy = ref(false),
  error = ref(''),
  point = ref(''),
  output = ref(''),
  appId = ref('');
let sequence = 0,
  controller;
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
let appliedRoster = '';
async function run(action, fields = {}, matchRoster = false) {
// end
  const seq = ++sequence;
  controller?.abort();
  controller = new AbortController();
  busy.value = true;
  error.value = '';
  try {
    const result = await assistantJson(
      props.token(),
      'plans/' + props.plan + '/handoff',
      {
        action,
        context: {
          kind: props.context.kind,
          projectId: props.context.projectId,
          object: props.context.object,
          group: props.context.group,
          calcMenu: props.context.calcMenu,
        },
        chatId: props.chat,
        version: board.value?.version,
        ...fields,
      },
      controller.signal,
    );
    if (seq !== sequence) return;
    if (action === 'discover') {
      // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
      const keepDraft = proposal.value?.version === result.version;
      choices.value = Object.fromEntries(result.choices.map((row) => {
        const available = new Set(row.options.map((m) => m.projectId));
        const selected = keepDraft
          // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
          ? (choices.value[row.kind] ?? row.selectedIds).filter((id) => available.has(id))
          // end
          : row.selectedIds;
        const matched = matchRoster ? row.options.filter((m) => m.listed).map((m) => m.projectId) : [];
        return [row.kind, [...new Set([...selected, ...matched])]];
      }));
      proposal.value = result;
      appliedRoster = fields.roster || '';
      // end
    } else {
      board.value = result;
      proposal.value = null;
      point.value = result.point || '';
      output.value = result.output || '';
      appId.value = result.app?.appId || '';
      if (action === 'bridge') emit('continue');
      if (action === 'confirm' || action === 'include') emit('membership');
    }
  } catch (e) {
    if (seq === sequence && e.name !== 'AbortError') {
      board.value = null;
      proposal.value = null;
      error.value = e.message;
    }
  } finally {
    if (seq === sequence) busy.value = false;
  }
}
// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
function focusTarget(selection) {
  if (busy.value || board.value?.membership !== 'inside') return;
  // Inline choices must not submit unsaved changes from the full plan form.
  const targetOutput = selection ? board.value.output || '' : output.value;
  return run('focus', {
    point: selection ? board.value.point || '' : point.value,
    appId: selection ? board.value.app?.appId || '' : appId.value,
    output: targetOutput,
    outputDefinition: board.value.points.find(row => row.name === targetOutput)?.definition,
    ...selection,
  });
}
// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
defineExpose({ board, busy, error, otherEntry, focusTarget, refresh });
// end
// end
function refresh() {
  return run('status');
}
function start() {
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  roster.value = '';
  emit('open');
  return run('discover');
  // end
}
function onVisible() {
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  if (document.visibilityState !== 'visible' || busy.value) return;
  if (proposal.value && props.expanded) run('discover', { roster: appliedRoster });
  else refresh();
  // end
}
watch(
  () => [
    props.plan,
    props.chat,
    props.context.kind,
    props.context.projectId,
    props.context.object,
    props.context.group,
  ],
  () => {
    board.value = null;
    proposal.value = null;
    roster.value = '';
    refresh();
  },
  { immediate: true },
);
// modified by jinlong.feng at 2026-11-24 KF方案多工程清单
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
watch(()=>Boolean(props.expanded && board.value?.taskView && !proposal.value),shown=>emit('task-shown',shown),{immediate:true});
// end
watch(() => Boolean(props.expanded && proposal.value), (open) => emit('review', open));
// end
onMounted(() => document.addEventListener('visibilitychange', onVisible));
onBeforeUnmount(() => {
  // modified by jinlong.feng at 2026-11-24 KF方案多工程清单
  emit('review', false);
  // end
  // modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
  emit('task-shown',false);
  // end
  sequence++;
  controller?.abort();
  document.removeEventListener('visibilitychange', onVisible);
});
</script>
<template>
  <!-- modified by jinlong.feng at 2026-11-24 新建方案与工程接手分离 -->
  <section
    v-if="expanded && !error && board?.membership === 'new' && !proposal"
    class="handoff-entry"
    aria-label="半成品方案接手"
  >
    <span class="handoff-symbol" aria-hidden="true"><Connection /></span>
    <div class="handoff-copy">
      <h2>接手已有工程</h2>
      <p>已有待续做的工程时，可以从当前工程查找关联项目。</p>
    </div>
    <button
      type="button"
      class="handoff-start"
      aria-label="查找关联工程，从当前工程接手半成品方案"
      :disabled="busy"
      @click="start"
    >
      {{ busy ? '正在核对工程…' : '查找关联工程' }}
      <Right v-if="!busy" aria-hidden="true" />
    </button>
  </section>
  <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
  <section v-else-if="expanded || error || (board && board.membership !== 'new' && (!summarized || otherEntry || board.taskView))"
    class="takeover" aria-label="半成品方案接手">
  <!-- end -->
  <!-- end -->
    <p v-if="error" role="alert">{{ error }} <button @click="refresh">重新读取</button></p>
    <p v-else-if="!board">正在核对个人方案…</p>
    <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
    <HandoffProjectPicker v-else-if="expanded && proposal"
      v-model:choices="choices" v-model:roster="roster"
      :proposal="proposal" :plan-title="planTitle" :entry="context" :busy="busy"
      @match="run('discover', { roster }, true)" @cancel="refresh"
      @save="run('confirm', { members: choices, roster: appliedRoster, version: proposal.version })" />
    <!-- end -->
    <template v-else-if="board.membership === 'outside'">
      <p>当前工程尚未加入此个人方案。</p>
      <button :disabled="busy" @click="run('include')">将当前工程纳入方案</button>
      <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
      <button :disabled="busy" @click="start">选择方案中的工程</button>
      <!-- end -->
    </template>
    <template v-else>
      <!-- modified by jinlong.feng at 2026-11-24 KF方案清单视觉重排 -->
      <h3 class="board-title">方案续接</h3>
      <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
      <p v-if="otherEntry">
        {{ otherEntry.name }} 已在方案中。当前核对的是{{ board.members.find((m) => m.kind === otherEntry.kind)?.name || '另一工程' }}。
        <button :disabled="busy" @click="inspectMember(otherEntry)">改为核对 {{ otherEntry.name }}</button>
      </p>
      <!-- end -->
      <p v-if="board.point || board.app" class="board-focus">
        正在核对 {{ board.point }}
        <span v-if="board.app"> · {{ board.app.name }} / {{ board.app.nodeId }}</span>
      </p>
      <p v-if="board.appPending">所选实例当前不可核实，请复核实例权限或节点。</p>
<!-- modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性 -->
      <p v-if="board.taskView"><strong>当前任务</strong> {{ board.taskView.title }}</p>
      <p class="next-step"><strong>下一步</strong><span>{{ board.next }}</span></p>
      <p v-if="board.layers">{{ board.layers.membership }} · {{ board.layers.binding }} · {{ board.layers.runtime }}</p>
<!-- end -->
      <button v-if="!expanded" @click="$emit('open')">查看归属与回执</button>
      <template v-else>
        <!-- modified by jinlong.feng at 2026-11-24 KF方案多工程清单 -->
        <div class="section-head">
          <h4>方案中的工程</h4>
          <button :disabled="busy" @click="start">调整工程清单</button>
        </div>
        <p v-if="board.extras.length">每类可加入多个工程。下面的连接、点位和回执按标有「当前核对」的工程显示。</p>
        <dl class="members">
          <!-- modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性 -->
          <div v-for="(label, kind) in visibleLabels" :key="kind">
            <!-- end -->
            <dt>{{ label }}工程</dt>
            <dd v-for="m in [...board.members, ...board.extras].filter((p) => p.kind === kind)" :key="m.projectId">
              {{ m.name }}
              <template v-if="board.extras.some((p) => p.kind === kind)">
                <small v-if="board.members.includes(m)">当前核对</small>
                <button v-else :disabled="busy"
                  :aria-label="'切换核对工程到 ' + m.name"
                  @click="inspectMember(m)">切换到此工程</button>
              </template>
              <code>{{ m.projectId }}</code>
            </dd>
            <dd v-if="board.locked.includes(kind)">有已选工程当前不可查看</dd>
            <dd v-else-if="!board.members.some((m) => m.kind === kind) && !board.extras.some((m) => m.kind === kind)">尚未选择</dd>
          </div>
        </dl>
        <!-- end -->
        <div class="section-head">
          <h4>绑定状态</h4>
          <button :disabled="busy" @click="refresh">回读 KF 绑定</button>
        </div>
        <div v-for="step in board.steps" :key="step.key" class="role">
          <strong class="binding-title">{{ step.title }}<span class="separator"> · </span><span class="binding-status" :class="{ 'needs-review': step.status === '待复核' }">{{ step.status }}</span></strong>
          <p>{{ step.detail }}</p>
          <button
            v-if="step.review && step.state === '已回读'"
            :disabled="busy"
            @click="run('ack', { ack: step.key, signature: step.signature })"
          >
            确认本跳新回读
          </button>
        </div>
        <!-- end -->
        <details>
          <summary>核对的点与目标实例</summary>
          <label
            >输入点<select aria-label="输入点" v-model="point">
              <option value="">沿用唯一映射</option>
              <option
                v-for="p in board.points.filter((p) => p.read)"
                :key="p.device + p.name"
                :value="p.name"
              >
                {{ p.device }} / {{ p.name }}
              </option>
            </select></label
          >
<!-- modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性 -->
          <label v-if="board.taskRoles?.includes('calculation')"
            >写回点<select aria-label="写回点" v-model="output">
              <option value="">待定或在计算助手核对变量</option>
              <option
                v-for="p in board.points.filter((p) => p.write)"
                :key="p.device + p.name"
                :value="p.name"
              >
                {{ p.device }} / {{ p.name }} · 地址 {{ p.address }}
              </option>
            </select></label
          >
          <label
            >目标 App<select aria-label="目标 App" v-model="appId">
              <option value="">暂未选择</option>
              <option v-for="app in board.apps" :key="app.appId" :value="app.appId">
                {{ labels[app.kind] }} · {{ app.name }} / {{ app.nodeId }}
              </option>
            </select></label
          >
          <!-- modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原 -->
          <button :disabled="busy" @click="focusTarget()">保存核对目标</button>
          <!-- end -->
        </details>
        <!-- end -->
        <p>实时订阅 · {{ board.subscription }}</p>
        <p v-for="line in board.runtimeReceipts" :key="line">{{ line }}</p>
        <!-- modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性 -->
        <p v-if="board.taskRoles?.includes('calculation')">
          计算脚本 · {{ board.calcStatus.delivery }}<br />交付正文保存 · {{ board.calcStatus.saved
          }}<br />目标 App 验证 · {{ board.calcStatus.runtime }}
        </p>
        <!-- end -->
        <p v-for="line in (board.taskRoles?.includes('calculation') ? board.calcStatus.receipts : [])" :key="line">{{ line }}</p>
        <button v-if="board.canBridge" :disabled="busy" @click="run('bridge')">将读写目标交给计算助手</button>
        <details>
          <summary>历次绑定回读</summary>
          <p v-for="h in board.history" :key="h.id">
            {{ h.at }} · {{ h.title }} · {{ h.state }}<br />{{ h.detail }}
          </p>
        </details>
      </template>
    </template>
  </section>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-11-24 KF方案接手入口呈现 */
.handoff-entry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 14px 0;
  border-bottom: 1px solid var(--line);
}
.handoff-symbol {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: 10px;
  background: var(--soft);
  color: var(--blue);
}
.handoff-symbol svg {
  width: 21px;
  height: 21px;
}
.handoff-copy {
  flex: 1 1 200px;
  min-width: 0;
}
.handoff-copy h2 {
  margin: 0;
  color: var(--ink);
  font-size: 16px;
  line-height: 1.4;
  font-weight: 650;
}
.handoff-copy p {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.65;
  text-wrap: pretty;
}
.handoff-entry .handoff-start {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  gap: 8px;
  padding: 8px 15px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--blue);
  color: white;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
}
.handoff-start svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.handoff-start:disabled {
  opacity: 0.7;
  cursor: progress;
}
.handoff-start:focus-visible {
  outline: 2px solid var(--blue);
  outline-offset: 3px;
}
@media (hover: hover) and (pointer: fine) {
  .handoff-entry .handoff-start:hover:enabled { background: #1e4eb9; }
}
.handoff-entry .handoff-start:active:enabled { background: #183f99; }
/* end */
/* modified by jinlong.feng at 2026-11-24 KF方案清单视觉重排 */
.takeover {
  container: plan-board / inline-size;
  margin: 2px 0 20px;
  padding: 0 0 16px;
  border-bottom: 1px solid var(--line);
  color: var(--ink);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.takeover h3, .takeover p { margin: 4px 0 8px; }
.takeover .board-title { margin: 0; font-size: 19px; font-weight: 650; }
.takeover .board-focus { margin: 4px 0 0; color: var(--muted); }
.takeover .next-step {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  margin: 12px 0;
  padding: 10px 14px;
  border-radius: 7px;
  background: var(--soft);
  line-height: 1.65;
}
.next-step strong { color: var(--blue); }
.next-step span { flex: 1 1 220px; min-width: 0; }
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 18px 0 8px;
}
.section-head h4 { margin: 0; font-size: 15px; font-weight: 650; }
.members {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
  border-top: 1px solid var(--line);
}
@container plan-board (max-width: 530px) {
  .members { grid-template-columns: minmax(0, 1fr); }
}
.members > div {
  min-width: 0;
  padding: 9px 0;
  border-bottom: 1px solid var(--line);
}
.members dt, .members code { color: var(--muted); font-size: 12px; }
.members dd { margin: 1px 0 0; font-size: 14px; font-weight: 600; }
.members code {
  display: block;
  margin-top: 2px;
  font: 11.5px/1.5 ui-monospace, Consolas, monospace;
}
.takeover label { display: grid; gap: 4px; margin: 8px 0; }
.takeover select, .takeover textarea {
  width: 100%;
  min-width: 0;
  padding: 6px 8px;
  color: inherit;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 5px;
}
.takeover button {
  margin: 2px 6px 3px 0;
  padding: 5px 8px;
  color: var(--blue);
  border: 1px solid var(--line);
  background: #fff;
}
.takeover .section-head button { margin: 0; }
.takeover button:hover:enabled { background: var(--soft); }
.takeover summary { cursor: pointer; color: var(--blue); }
.takeover details { margin: 8px 0; }
.role { border-top: 1px solid var(--line); padding: 9px 0; }
.binding-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
}
.binding-title .separator {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
.binding-status {
  padding: 1px 7px;
  border-radius: 4px;
  color: var(--muted);
  background: #f2f4f8;
  font-size: 12px;
  font-weight: 500;
}
.binding-status.needs-review { color: var(--blue); background: var(--soft); }
.role .binding-title + p { margin: 3px 0 0; color: var(--muted); }
/* end */
</style>
<!-- end -->
