<!-- modified by jinlong.feng at 2026-12-01 KF AI客户端一期 -->
<script setup>
import { ref } from 'vue';

// modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口
defineProps({ embedded: Boolean });
// end
const token = ref('');
const connected = ref(false);
const projects = ref([]);
const project = ref(null);
const newName = ref('供水站');
const name = ref('');
const release = ref(null);
const runtimeUrl = ref('');
const pressure = ref(540);
const pending = ref(false);
const status = ref('');
const failure = ref('');

async function request(path, method = 'GET', payload) {
  const response = await fetch(`/api/ai-client/${path}`, {
    method, headers: { Authorization: `Bearer ${token.value}`, ...(payload && { 'Content-Type': 'application/json' }) },
    body: payload && JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error ?? '请求失败。');
  return result;
}

async function perform(action, message) {
  if (pending.value) return;
  pending.value = true;
  status.value = '';
  failure.value = '';
  try {
    await action();
    status.value = message;
  } catch (error) {
    failure.value = error.message;
  } finally {
    pending.value = false;
  }
}

const path = () => `projects/${project.value.projectId}`;
async function load(id) {
  project.value = await request(`projects/${id}`);
  name.value = project.value.name;
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  release.value = project.value.releases[0] ?? null;
  // end
  runtimeUrl.value = project.value.runtimeUrl ?? '';
}

function connect() {
  return perform(async () => {
    projects.value = await request('projects');
    connected.value = true;
  }, '已连接本机开发服务。');
}

function create() {
  return perform(async () => {
    const item = await request('projects', 'POST', { name: newName.value });
    projects.value = [...projects.value, item];
    await load(item.projectId);
  }, '已创建供水站模板工程。');
}

function save() {
  return perform(async () => {
    const saved = await request(path(), 'PUT', { revision: project.value.revision, name: name.value });
    const index = projects.value.findIndex((item) => item.projectId === saved.projectId);
    if (index >= 0) projects.value[index] = saved;
    await load(saved.projectId);
  }, '草稿已保存。');
}

function publish() {
  return perform(async () => {
    release.value = await request(`${path()}/publish`, 'POST', { revision: project.value.revision });
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  }, '工程已发布。');
  // end
}

// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
function deploy() {
  return perform(async () => {
    const result = await request(path() + '/deploy', 'POST', { expected: project.value.deployment?.releaseId ?? null });
    project.value.deployment = result;
    runtimeUrl.value = result.url;
  }, '工程已部署。');
}
// end

function updatePressure() {
  return perform(() => request('fixture', 'POST', { value: pressure.value }), '已更新本机模拟输入。');
}
</script>

<template>
  <main>
    <!-- modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口 -->
    <header>
      <h1>KF AI 客户端开发台</h1>
      <RouterLink v-if="embedded" :to="{ name: 'client' }">返回客户端管理</RouterLink>
      <span v-else>本机供水站试验</span>
    </header>
    <!-- end -->
    <form v-if="!connected" @submit.prevent="connect">
      <label for="dev-token">开发令牌</label>
      <input id="dev-token" v-model="token" type="password" required autocomplete="off" />
      <button :disabled="pending">打开</button>
    </form>

    <div v-else class="workspace">
      <aside>
        <h2>工程</h2>
        <ul>
          <li v-for="entry in projects" :key="entry.projectId">
            <button :disabled="pending" :aria-current="project?.projectId === entry.projectId ? 'page' : undefined"
              @click="perform(() => load(entry.projectId), '已重开工程。')">{{ entry.name }}</button>
          </li>
        </ul>
        <form @submit.prevent="create">
          <label for="new-name">工程名称</label>
          <input id="new-name" v-model="newName" maxlength="80" required />
          <button :disabled="pending">新建工程</button>
        </form>
      </aside>

      <section v-if="project" aria-label="工程详情">
        <form class="row" @submit.prevent="save">
          <label for="name">运行页标题</label>
          <input id="name" v-model="name" maxlength="80" required />
          <button :disabled="pending || project.name === name.trim()">保存草稿</button>
        </form>
        <dl>
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
          <!-- end -->
          <dt>压力绑定</dt><dd>{{ project.bindings.pressure.source }} / {{ project.bindings.pressure.tag }}</dd>
          <dt>报警绑定</dt><dd>{{ project.bindings.alarm.serverId }} / {{ project.bindings.alarm.tag }}</dd>
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
          <dt>发布状态</dt><dd>{{ release ? '已发布' : '尚未发布' }}</dd>
          <dt>部署状态</dt><dd>{{ project.deployment ? '已部署' : '未部署' }}</dd>
          <!-- end -->
        </dl>
        <div class="row">
          <button :disabled="pending || project.name !== name.trim()" @click="publish">构建并发布</button>
          <!-- modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容 -->
          <button :disabled="pending || !release" @click="deploy">{{ project.deployment ? '重新部署' : '部署' }}</button>
          <!-- end -->
          <a v-if="runtimeUrl" :href="runtimeUrl" target="_blank" rel="noopener">打开运行 App</a>
        </div>
        <form class="row" @submit.prevent="updatePressure">
          <label for="fixture">模拟输入（kPa）</label>
          <input id="fixture" v-model.number="pressure" type="number" min="0" max="1000" required />
          <button :disabled="pending">送入模拟点</button>
        </form>
        <!-- modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口 -->
        <iframe v-if="embedded && runtimeUrl" :key="project.deployment?.releaseId" :src="runtimeUrl"
          title="供水站运行预览" sandbox="allow-scripts allow-same-origin"></iframe>
        <!-- end -->
      </section>
    </div>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <p v-else role="status">{{ pending ? '处理中…' : status }}</p>
  </main>
</template>

<style scoped>
main { max-width: 1080px; margin: 36px auto; padding: 0 24px; color: #173545; font: 16px/1.5 system-ui, sans-serif; }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; border-bottom: 1px solid #d3e1e3; margin-bottom: 22px; }
header span { color: #2b6870; }
.workspace { display: grid; grid-template-columns: minmax(190px, 1fr) minmax(280px, 3fr); gap: 22px; }
aside, section { border: 1px solid #d3e1e3; border-radius: 10px; padding: 18px; }
aside ul { list-style: none; padding: 0; }
aside label { display: block; }
aside input { width: min(100%, 160px); }
h1, h2 { margin-top: 0; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 8px 0; }
input, button { font: inherit; padding: 6px 10px; margin: 4px; }
button[aria-current] { background: #d7eef0; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; margin: 16px 0; }
dd { margin: 0; overflow-wrap: anywhere; }
/* modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口 */
iframe { display: block; width: 100%; height: 560px; border: 1px solid #d3e1e3; border-radius: 8px; }
/* end */
[role='alert'] { color: #963326; }
@media (max-width: 600px) { .workspace { grid-template-columns: 1fr; } }
</style>
<!-- end -->
