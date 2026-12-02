<!-- modified by jinlong.feng at 2026-12-02 智能客户端运维调度 -->
<script setup>
import { ref, watch } from 'vue';
import { useUserStore } from '@/stores/userStore.js';

const props = defineProps({ nodeId:String });
const visible = ref(false);
const apps = ref([]);
const message = ref('');
const busy = ref(false);
const versions = ref({});
let generation = 0;
const user = useUserStore();
const base = () => '/api/ai-client/ops/nodes/' + encodeURIComponent(props.nodeId) + '/apps';
async function query(url, payload) {
  const response = await fetch(url, {
    method:payload ? 'POST' : 'GET', cache:'no-store', redirect:'error',
    headers:{Authorization:'Bearer ' + user.accessToken, 'Content-Type':'application/json'},
    body:payload && JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || '无法读取节点。');
  return data;
}
async function refresh(ticket) {
  const data = await query(base());
  if (ticket !== generation || data.nodeId !== props.nodeId) return;
  apps.value = data.apps;
  versions.value = Object.fromEntries(data.apps.map(app => [app.projectId, app.releases[0]?.releaseId]));
}
watch([visible, () => props.nodeId], async () => {
  const ticket = ++generation;
  apps.value = []; message.value = ''; busy.value = false;
  if (!visible.value || !props.nodeId) return;
  busy.value = true;
  try { await refresh(ticket); }
  catch (error) { if (ticket === generation) message.value = error.message; }
  finally { if (ticket === generation) busy.value = false; }
});
async function operate(app, action) {
  if (busy.value) return;
  const ticket = generation;
  busy.value = true; message.value = '';
  try {
    const receipt = await query(base() + '/' + encodeURIComponent(app.projectId) + '/' + action, {
      expected:app.deployment?.releaseId ?? null, expectedCommand:app.deployment?.commandId ?? null,
      releaseId:versions.value[app.projectId],
    });
    if (ticket === generation) message.value = '节点已执行 · ' + receipt.commandId;
  } catch (error) { if (ticket === generation) message.value = error.message; }
  finally {
    if (ticket === generation) {
      try { await refresh(ticket); } catch (error) { if (ticket === generation) message.value = error.message; }
      if (ticket === generation) busy.value = false;
    }
  }
}
</script>
<template>
  <el-button :disabled="!nodeId" @click="visible = true">智能客户端 App</el-button>
  <el-dialog v-model="visible" title="智能客户端 App" width="min(1050px, 94vw)" append-to-body>
    <p v-if="message" role="status">{{ message }}</p>
    <el-table v-loading="busy" :data="apps" empty-text="当前节点没有可管理的智能客户端发布版本">
      <el-table-column label="工程" prop="name" min-width="180" />
      <el-table-column label="运行状态" width="100">
        <template #default="{ row }">{{ !row.deployment ? '待部署' : row.deployment.status === 'stopped' ? '已停止' : '运行中' }}</template>
      </el-table-column>
      <el-table-column label="运行版本" width="115">
        <template #default="{ row }">{{ row.deployment?.releaseId.slice(0, 10) || '—' }}</template>
      </el-table-column>
      <el-table-column label="待部署版本" min-width="145">
        <template #default="{ row }">
          <el-select v-model="versions[row.projectId]" aria-label="待部署版本" :disabled="busy">
            <el-option v-for="v in row.releases" :key="v.releaseId" :label="v.releaseId.slice(0, 10)" :value="v.releaseId" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="操作" min-width="220">
        <template #default="{ row }">
          <el-button link type="primary" :disabled="busy || !versions[row.projectId] || versions[row.projectId] === row.deployment?.releaseId" @click="operate(row, 'deploy')">部署</el-button>
          <el-button link type="primary" :disabled="busy || !row.deployment?.previous" @click="operate(row, 'rollback')">回退</el-button>
          <el-button v-if="row.deployment" link type="primary" :disabled="busy" @click="operate(row, row.deployment.status === 'stopped' ? 'start' : 'stop')">{{ row.deployment.status === 'stopped' ? '启动' : '停止' }}</el-button>
          <a v-if="row.url && row.deployment?.status !== 'stopped'" :href="row.url" target="_blank" rel="noopener">打开</a>
        </template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>
<!-- end -->
