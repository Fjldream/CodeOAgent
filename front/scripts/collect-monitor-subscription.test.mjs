// modified by jinlong.feng at 2026-11-25 采集监视快速切组订阅修复
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { computed, markRaw, ref } from 'vue';

const source = readFileSync(new URL('../src/composables/collectMonitorMng/useCollectMonitor.js', import.meta.url), 'utf8');
const monitorFactory = source.slice(source.indexOf('export const useCollectMonitor')).replace('export const', 'const');

async function openMonitor(loadGroup = async id => [id]) {
  const packets = [];
  const timers = new Map();
  const socket = ref(null);
  let onOpen;
  let onMessage;
  const view = vm.runInNewContext(monitorFactory + '\nuseCollectMonitor()', {
    ref, computed, location: { protocol: 'https:', host: 'test' }, WebSocket: { OPEN: 1 },
    useI18n: () => ({ t: key => key }),
    useUserStore: () => ({ accessToken: 'test' }),
    handleQueryGroupServer: async () => ({ errorCode: 0, data: [{ id: 'tagRoot' }] }),
    handleProjectInfoServer: async () => ({ errorCode: 0, data: { osType: 'Linux' } }),
    handleVariablesListServer: async ({ groupId }) => ({
      errorCode: 0, data: (await loadGroup(groupId)).map(variableName => ({ variableName })),
    }),
    useWebSocketClient: ({ connectCallback }) => {
      onOpen = connectCallback;
      return { socket, connect() {}, onMessage(handler) { onMessage = handler; }, send(raw) { packets.push(JSON.parse(raw)); } };
    },
    setTimeout(callback, delay) { timers.set(callback, delay); return callback; },
    clearTimeout(callback) { timers.delete(callback); },
  });
  view.treeRef.value = { setCurrentKey() {} };
  await view.initTableData('project', 'node', 7, 'app', assert.fail);
  return {
    view, packets, timers,
    open(reconnect = false) {
      socket.value = markRaw({ readyState: 1, close() { this.readyState = 3; } });
      onOpen(reconnect);
      return socket.value;
    },
    ack(operation, errorCode = 0) { return onMessage(JSON.stringify({ type: 'collect_variable_monitor', operation, errorCode })); },
    select(id) { return view.handleNodeClick({ id }); },
    subscriptions() { return packets.filter(packet => packet.operation === 'update_variables').map(packet => packet.msg.variables); },
  };
}

test('first page waits for a successful monitor handshake and subscribes once', async () => {
  const monitor = await openMonitor();
  monitor.open();
  await monitor.ack('connect_monitor', -1);
  assert.deepEqual(monitor.packets.map(packet => packet.operation), ['connect_monitor']);
  await monitor.ack('connect_monitor');
  await monitor.ack('connect_monitor');
  await monitor.ack('update_variables');
  assert.deepEqual(monitor.subscriptions(), [['tagRoot']]);
  assert.equal(monitor.timers.size, 0);
});

test('rapid group changes keep only the latest selection, including an empty group', async () => {
  const monitor = await openMonitor(async id => id === 'empty' ? [] : [id]);
  monitor.open();
  await monitor.ack('connect_monitor');
  await monitor.ack('update_variables');
  await monitor.select('A');
  await monitor.select('B');
  await monitor.select('C');
  assert.deepEqual(monitor.subscriptions(), [['tagRoot'], ['A']]);
  await monitor.ack('update_variables');
  await monitor.select('empty');
  await monitor.ack('update_variables');
  await monitor.ack('update_variables');
  assert.deepEqual(monitor.subscriptions(), [['tagRoot'], ['A'], ['C'], []]);
});

test('a late group response cannot replace the selected group after the subscription acknowledgement', async () => {
  let finishSlowGroup;
  const slowGroup = new Promise(resolve => { finishSlowGroup = resolve; });
  const monitor = await openMonitor(async id => id === 'slow' ? slowGroup : [id]);
  monitor.open();
  await monitor.ack('connect_monitor');
  const slowRequest = monitor.select('slow');
  await monitor.ack('update_variables');
  await monitor.select('latest');
  finishSlowGroup(['stale']);
  await slowRequest;
  assert.deepEqual(monitor.subscriptions(), [['tagRoot'], ['latest']]);
  assert.equal(monitor.view.tableFilterData.value[0].variableName, 'latest');
});

test('after a missing acknowledgement, the new connection subscribes to the latest group', async () => {
  const monitor = await openMonitor();
  const firstSocket = monitor.open();
  await monitor.ack('connect_monitor');
  await monitor.select('pending');
  const [[expire, delay]] = monitor.timers;
  assert.equal(delay, 30000);
  expire();
  assert.equal(firstSocket.readyState, 3);
  await monitor.select('latest');
  monitor.open(true);
  assert.equal(monitor.timers.size, 0);
  assert.deepEqual(monitor.subscriptions(), [['tagRoot']]);
  await monitor.ack('connect_monitor');
  await monitor.ack('update_variables');
  assert.deepEqual(monitor.subscriptions(), [['tagRoot'], ['latest']]);
  assert.equal(monitor.timers.size, 0);
});
// end
