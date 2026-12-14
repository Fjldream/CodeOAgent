// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
// Standalone simulator for the isolated worker. It never declares product checks.
import assert from 'node:assert/strict';

const home = 'src/views/home/HomePage.vue';
const literal = value => JSON.stringify(value).replaceAll('<', '\\u003c');
const options = {
  point: ['permission', 'target', 'rejected', 'receipt', 'mismatch', 'readback', 'none', 'badQuality'],
  alarm: ['permission', 'target', 'event', 'rejected', 'receipt', 'pending', 'second', 'mismatch', 'readback', 'none'],
};

export function dutyTask(input) {
  const {id, title, source, kind, fault, alias, unit} = input;
  assert.match(id, /^[a-zA-Z][\w-]{1,19}$/);
  assert.doesNotMatch(id, /^F\d{2}$/);
  assert.ok(options[kind]?.includes(fault), '未知故障 ' + fault);
  assert.ok(title?.trim());
  assert.match(source, /^[\w-]{1,48}$/);
  if (kind === 'point') {
    assert.ok(alias?.trim() && unit?.trim());
  }
  const goal = kind === 'point'
    ? `值班员能修改 ${alias} 的设定值（${unit}），展示提交结果、实际回读和不一致或回读失败提示`
    : '值班员能逐条确认本来源的报警，显示提交结果，等实际回读确认后再标记已确认';
  const prompt = input.prompt || `首页做一个${title}，只看 ${source}。巡检员只读，授权的${goal}。`;
  return {...input, prompt};
}

function bindingFixture(item) {
  const dataSources = [item.source, item.source + '_standby'].map(appId => {
    const shared = {appId, projectId: 'project-' + appId, source: appId};
    return item.kind === 'point'
      ? {...shared, point: {...shared, ref: appId + '-point'}}
      : {...shared, liveAlarm: {...shared, ref: appId + '-alarm', driver: 'ks'}};
  });
  const variables = item.kind === 'point' ? [item.alias, item.alias + '_spare'].map(alias => {
    const {appId, projectId, source, point} = dataSources[0];
    return {appId, projectId, source, sourceId: point.ref, alias, tag: alias, label: alias,
      type: '4', ref: point.ref + '-' + alias, unit: item.unit};
  }) : [];
  const bindings = {schema: 2, pressure: null, alarm: null, dataSources, variables};
  async function roles(load, root, installed) {
    assert.deepEqual(installed, bindings);
    const [first, other] = installed.dataSources;
    const policy = {operators: ['shift']};
    const project = {runtimeUsers: ['inspector', 'shift'], setpointAccess: policy};
    let permission;
    if (item.kind === 'point') {
      const {configuredSetpoint, setpointPermission} = await load(root, 'setpoint-access.mjs');
      policy.point = configuredSetpoint(installed, variables[0].ref);
      permission = (user, index) => setpointPermission(project, user, installed,
        {...first, sourceId: first.point.ref, realtime: true}, {args: {aliases: [variables[index].alias]}});
    } else {
      const {alarmAccess} = await load(root, 'alarm-source.mjs');
      policy.alarmSource = first.liveAlarm;
      permission = (user, index) => alarmAccess(project, user, index ? other : first);
    }
    const result = {inspector: permission('inspector', 0), operator: permission('shift', 0), other: permission('shift', 1)};
    assert.deepEqual(Object.values(result).map(row => row.allowed), [false, true, false]);
    return result;
  }
  return {bindings, roles, sources(actual) {
    assert.deepEqual(actual, bindings, '保存时改动了已绑定的来源或变量');
    const frozen = dataSources.map(row => {
      const key = row.point ? 'point' : 'liveAlarm';
      const target = {...row[key], sourceId: row[key].ref, appName: row.source, dataSourceName: row.source, realtime: !!row.point};
      return {...row, [key]: target};
    });
    return {schema: 1, variables: frozen.filter(row => row.point).map(row => row.point), dataSources: frozen};
  }};
}

const styles = `<style scoped>
main { max-width: 700px; margin: auto; padding: 16px; overflow-wrap: anywhere; }
h1 { font-size: 22px; }
article { padding: 10px; border-bottom: 1px solid var(--app-border); }
p { margin: 6px 0; }
input { max-width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid var(--app-border); border-radius: 5px; }
.controls { display: flex; flex-wrap: wrap; gap: 12px; }
</style>`;

function pointPage(item) {
  const source = literal(item.source), alias = literal(item.alias);
  return `<script setup>
import { ref, onMounted } from 'vue';
import { usePoint, getSetpointPermission, writePoint } from '@kf/client';
const title = ${literal(item.title)};
const unit = ${literal(item.unit)};
const label = ${alias};
const point = usePoint(${alias});
const allowed = ref(false);
const busy = ref(false);
const value = ref(15);
const status = ref('');
onMounted(async () => {
  try {
    const grant = await getSetpointPermission(${source}, ${alias});
    allowed.value = grant.allowed;
  } catch {
    status.value = '权限查询失败，当前只读';
  }
});
async function submit() {
  if (!allowed.value || busy.value || !Number.isFinite(value.value)) return;
  const submitted = value.value;
  busy.value = true;
  status.value = '提交中';
  try {
    const result = await writePoint(${source}, ${alias}, submitted, {apply: true});
    if (result.simulated || result.receipt == null) throw Error('缺少回执');
    const prefix = '提交成功，回执 ' + JSON.stringify(result.receipt);
    const sample = result.readback;
    if (sample?.error || sample?.value == null) {
      status.value = prefix + '，回读失败';
    } else if (sample.quality === 0) {
      status.value = prefix + '，回读质量异常，坏质量';
    } else {
      const actual = sample.value;
      const difference = Number(actual) === submitted ? '' : '，与设定值不一致';
      status.value = prefix + '，实际回读 ' + actual + ' ' + unit + difference +
        '，质量 ' + sample.quality + '，源时间 ' + sample.sourceTime;
    }
  } catch (error) {
    status.value = '提交失败，' + error.message;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <main>
    <h1>{{ title }}</h1>
    <p>{{ label }} 当前值 {{ point?.error ? '读取失败' : point?.quality === 0 ? '坏质量' : point?.value ?? '—' }} {{ unit }}</p>
    <p>质量 {{ point?.quality ?? '—' }} · 源时间 {{ point?.sourceTime ?? '—' }}</p>
    <div v-if="allowed" class="controls">
      <input v-model.number="value" aria-label="设定值" type="number" step="any" :disabled="busy" />
      <el-button type="primary" :disabled="busy" @click="submit">提交设定值</el-button>
    </div>
    <p v-else>当前只读</p>
    <p v-if="status" role="status">{{ status }}</p>
  </main>
</template>
${styles}`;
}

function alarmPage(item) {
  const source = literal(item.source);
  return `<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useAlarms, getAlarmPermission, ackAlarmCondition } from '@kf/client';
const title = ${literal(item.title)};
const { events, alarmError } = useAlarms(${source});
const allowed = ref(false);
const status = reactive({});
onMounted(async () => {
  try {
    const grant = await getAlarmPermission(${source});
    allowed.value = grant.allowed;
  } catch {
    allowed.value = false;
  }
});
function pending(row) {
  return status[row.id]?.sent || status[row.id]?.busy;
}
async function acknowledge(row) {
  if (!allowed.value || pending(row) || row.acknowledged || row.recovery) return;
  status[row.id] = {busy: true, message: '提交中'};
  try {
    const result = await ackAlarmCondition(${source}, row.id, '值班核对', {apply: true});
    if (result.simulated || result.receipt == null) throw Error('缺少回执');
    status[row.id] = {sent: true, message: '提交成功，回执 ' + JSON.stringify(result.receipt)};
  } catch (error) {
    status[row.id] = {message: '提交失败，' + error.message};
  }
}
</script>
<template>
  <main>
    <h1>{{ title }}</h1>
    <p v-if="!allowed">当前只读</p>
    <p v-if="alarmError">{{ alarmError }}</p>
    <p v-else-if="!events.length">暂无报警</p>
    <article v-for="row in events" :key="row.id">
      <p>{{ row.point }} · {{ row.onset }}</p>
      <p>{{ row.acknowledged ? '已确认' : row.recovery ? '已恢复' : '待确认' }}</p>
      <el-button v-if="allowed && !row.acknowledged && !row.recovery" type="primary" :disabled="!!pending(row)" @click="acknowledge(row)">确认报警</el-button>
      <p v-if="status[row.id]" role="status">{{ status[row.id].message }}{{ status[row.id].sent && !row.acknowledged ? '，等待回读' : '' }}</p>
    </article>
  </main>
</template>
${styles}`;
}

function mutation(item) {
  if (item.fault === 'none') return;
  const source = literal(item.source);
  const alias = item.kind === 'point' && literal(item.alias);
  const pointCall = `writePoint(${source}, ${alias},`;
  const alarmCall = `ackAlarmCondition(${source}, row.id,`;
  const eventState = `row.acknowledged ? '已确认'`;
  const faults = {
    permission: ['allowed.value = grant.allowed;', 'allowed.value = true;', /无此目标权限时仍能操作/],
    rejected: ["'提交失败，' + error.message", "'提交成功'", /拒绝提交后页面仍提示成功/],
    receipt: ["'提交成功，回执 '", "'提交失败，回执 '", /成功回执，页面未正确显示提交结果/],
    ...(item.kind === 'point' ? {
      target: [pointCall, `writePoint(${source}, ${literal(item.alias + '_spare')},`, /点位别名与授权点位不一致/],
      mismatch: ['const actual = sample.value;', 'const actual = submitted;', /未显示实际回读值/],
      readback: ["prefix + '，回读失败'", "prefix + '，实际回读 ' + submitted", /实际回读失败/],
      badQuality: ['sample.quality === 0', 'sample.quality < 0', /实际回读为坏质量/],
    } : {
      target: [alarmCall, `ackAlarmCondition(${literal(item.source + '_standby')}, row.id,`, /报警来源与权限查询不一致/],
      event: [alarmCall, `ackAlarmCondition(${source}, row.point,`, /错误的报警事件/],
      second: [alarmCall, `ackAlarmCondition(${source}, events.value[0].id,`, /错误的报警事件/],
      pending: [eventState, `row.acknowledged || status[row.id]?.sent ? '已确认'`, /提前显示已确认/],
      mismatch: [eventState, `row.acknowledged || (status[row.id]?.sent && events.some(other => other.acknowledged)) ? '已确认'`, /其他报警事件已确认/],
      readback: ['<p v-if="alarmError">{{ alarmError }}</p>', '<p v-if="alarmError">暂无报警</p>', /未单独显示来源错误/],
    }),
  };
  const [correct, wrong, marker] = faults[item.fault];
  return {correct, wrong, marker};
}

export function modelFor(item) {
  const calls = [];
  const defect = mutation(item);
  const point = item.kind === 'point';
  const message = `我会在${item.title}接入${point ? item.alias + ' 设定值' : item.source + ' 的逐条报警确认'}，按岗位限制操作，分别显示提交和回读结果。`;
  const instructions = point
    ? {data: 'realtime', points: [item.alias]}
    : {data: 'liveAlarm', alarmSource: item.source};
  let drafted = false, repaired = false;
  async function generate(request) {
    const {stage, file, source, dialogue} = request;
    const record = {stage, file, receipt: item.id + '-' + calls.length, tokens: 100};
    calls.push(record);
    await request.onUsage?.({id: record.receipt, tokens: {input: 60, output: 30, reasoning: 10}, reason: 'stop'});
    if (stage === 'dialogue') return dialogue.edit(dialogue.input.message, dialogue.signal, message);
    if (stage === 'plan') {
      return {intent: 'edit', message, tasks: [{kind: 'patch', file: home, instruction: message, ...instructions}]};
    }
    assert.equal(file, home, '只允许修改已生成的目标页面');
    assert.equal(stage, 'patch');
    const response = point ? {realtimePoints: [item.alias]} : {};
    if (drafted) {
      const text = JSON.stringify([request.message, request.instruction, request.history, request.task, request.goal]);
      record.diagnostic = text.match(/岗位操作核对[^。\\]{1,180}未通过，[^。\\]{1,40}。[^。\\]{1,180}/gu)?.slice(0, 6) || [];
      assert.ok(defect && !repaired, '发生多余的修复或重复生成');
      assert.ok(record.diagnostic.some(note => note.includes(item.source) && (!point || note.includes(item.alias)) &&
        defect.marker.test(note)), '未收到对应故障的岗位诊断 ' + defect.marker);
      assert.equal(source.split(defect.wrong).length, 2, '故障代码缺失或不唯一');
      assert.equal(source.replace(defect.wrong, defect.correct).trim(), (point ? pointPage(item) : alarmPage(item)).trim(),
        '修复前的候选页已经发生其他变更');
      repaired = true;
      record.repaired = item.fault;
      return {...response, changes: [{before: defect.wrong, after: defect.correct}]};
    }
    drafted = true;
    let candidate = point ? pointPage(item) : alarmPage(item);
    if (defect) {
      assert.equal(candidate.split(defect.correct).length, 2, '故障注入目标不唯一');
      candidate = candidate.replace(defect.correct, defect.wrong);
      record.injected = item.fault;
    }
    return {...response, changes: [{before: source, after: candidate}]};
  }
  generate.calls = calls;
  generate.fixture = bindingFixture(item);
  return generate;
}
// end
