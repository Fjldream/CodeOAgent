<!-- modified by jinlong.feng at 2026-12-01 KF AI客户端一期 -->
<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { readClientSnapshot } from './client-data.js';

const password = ref('');
const snapshot = ref(null);
const busy = ref(false);
const failure = ref('');
const point = computed(() => snapshot.value?.point);
const events = computed(() => snapshot.value?.events ?? []);
const formatTime = (value) => value ? new Date(value).toLocaleString() : '—';
let timer;
let request;
let session = '';

async function read() {
  const controller = new AbortController();
  request = controller;
  busy.value = true;
  try {
    snapshot.value = await readClientSnapshot(session, controller.signal);
    failure.value = '';
  } catch (error) {
    if (controller.signal.aborted) return;
    snapshot.value = null;
    failure.value = error.message;
  } finally {
    if (!controller.signal.aborted) {
      busy.value = false;
      if (snapshot.value) timer = setTimeout(read, 1100);
    }
  }
}

function connect() {
  stop();
  session = password.value.trim();
  password.value = '';
  if (session) read();
}

function stop() {
  clearTimeout(timer);
  request?.abort();
  session = '';
}

// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
if (window.__KF_STUDIO_PREVIEW__) read();
// end
onBeforeUnmount(stop);
</script>

<template>
  <main>
    <header>
      <div>
        <p>KF 客户端</p>
        <h1>{{ snapshot?.name ?? '运行 App' }}</h1>
      </div>
      <span v-if="snapshot" class="badge">{{ snapshot.mode === 'fixture' ? '本机模拟' : 'KF 数据' }}</span>
    </header>

    <form v-if="!snapshot" @submit.prevent="connect">
      <label for="run-token">运行账号令牌</label>
      <input id="run-token" v-model="password" type="password" autocomplete="off" required />
      <button :disabled="busy">{{ busy ? '连接中' : '连接' }}</button>
      <p v-if="failure" role="alert">{{ failure }}</p>
    </form>

    <template v-else>
      <section class="point" data-kf-edit-id="outlet-pressure">
        <h2>{{ point?.label ?? '出口压力' }}</h2>
        <strong>{{ point?.value ?? '—' }} <small>{{ point?.unit }}</small></strong>
        <p v-if="point">质量 {{ point.quality ?? '—' }} · 源时间 {{ formatTime(point.sourceTime) }}</p>
        <p v-else role="status">{{ snapshot.pointError ?? '等待点值' }}</p>
      </section>

      <section data-kf-edit-id="alarm-list">
        <h2>压力报警</h2>
        <p v-if="snapshot.alarmError" role="status">{{ snapshot.alarmError }}</p>
        <table v-else>
          <thead><tr><th>点位</th><th>状态</th><th>发生</th><th>恢复</th></tr></thead>
          <tbody>
            <tr v-for="event in events" :key="event.id">
              <td>{{ event.point }}</td>
              <td>{{ event.recovery ? '已恢复' : '报警发生' }}</td>
              <td>{{ formatTime(event.onset) }}</td>
              <td>{{ formatTime(event.recovery) }}</td>
            </tr>
            <tr v-if="!events.length"><td colspan="4">本次查询未发现报警记录</td></tr>
          </tbody>
        </table>
      </section>
      <footer>实例 {{ snapshot.appId }} · 发布版本 {{ snapshot.releaseId }}</footer>
    </template>
  </main>
</template>

<style scoped>
main { max-width: 980px; margin: 40px auto; padding: 0 20px; color: #142f40; font: 16px/1.5 system-ui, sans-serif; }
header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #cad9e0; padding-bottom: 16px; }
header p, footer { color: #476374; }
h1, h2, header p { margin: 0; }
section, form { margin: 24px 0; border: 1px solid #cad9e0; border-radius: 8px; padding: 20px; }
.point { background: #f2f9fa; }
.point strong { font-size: 40px; }
.point small { font-size: 16px; }
.badge { background: #e0f1f2; color: #185763; padding: 4px 12px; border-radius: 8px; }
label, input, button { display: inline-block; margin: 4px 8px 4px 0; font: inherit; }
table { width: 100%; border-collapse: collapse; margin-top: 12px; text-align: left; }
th, td { padding: 7px; border-bottom: 1px solid #dde8ec; }
</style>
<!-- end -->
