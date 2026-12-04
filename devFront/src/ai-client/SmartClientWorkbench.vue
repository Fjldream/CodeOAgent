<!-- modified by jinlong.feng at 2026-12-01 KF智能客户端开发态 -->
<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { useMainLeftMenusStore } from '@/stores/mainLeftMenusStore.js';
import { AI_CLIENT_GROUP, AI_CLIENT_ROUTE, aiClientGroup, aiClientRequest, aiClientProjectPath } from './client-api.js';
import ClientProjectStudio from './ClientProjectStudio.vue';

const route = useRoute(), router = useRouter(), login = useLoginUserStore(), menus = useMainLeftMenusStore();
const group = computed(() => String(route.query.group || AI_CLIENT_GROUP));
const rows = ref([]), project = ref(null), pending = ref(false), error = ref(''), search = ref('');
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const visible = computed(() => rows.value.filter(row => aiClientGroup(row) === group.value &&
  row.name.toLowerCase().includes(search.value.trim().toLowerCase())));
// end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const groupLabel = computed(() => menus.getLeftMenuByProjectType(7)?.children.find(row => row.groupId === group.value)?.name ||
  (group.value === AI_CLIENT_GROUP ? '默认工程组' : rows.value.find((item) => aiClientGroup(item) === group.value)?.groupName || group.value));
// end
let request;
const api = (path, options) => aiClientRequest(login.accessToken, path, options);
function navigate(query) {
  return router.push({ name: AI_CLIENT_ROUTE, query: { group: group.value, ...query } });
}
async function load() {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  // modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
  project.value = null; rows.value = []; error.value = ''; pending.value = true;
  // end
  try {
    // modified by jinlong.feng at 2026-12-02 移除供水站示例入口
    const results = await api('projects', { signal: controller.signal });
    if (!Array.isArray(results)) throw Error('工程服务返回了无法识别的列表。');
    if (controller.signal.aborted) return;
    rows.value = results;
    if (route.query.project) {
      const row = results.find((item) => item.projectId === route.query.project && aiClientGroup(item) === group.value);
      if (!row) throw Error('当前工程组中找不到该工程。');
      const detail = await api(aiClientProjectPath(row.projectId), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (detail.projectId !== row.projectId || !detail.files) throw Error('服务返回的工程内容与所选工程不匹配。');
      project.value = detail;
    }
    // end
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause.message;
  } finally {
    if (!controller.signal.aborted) {
      pending.value = false;
      // modified by jinlong.feng at 2026-12-03 智能客户端工程组导航
      menus.setAiClientLocation(rows.value, group.value);
      // end
    }
  }
}
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
watch(() => [login.tenantId, login.loginInfo.userId, group.value], () => { search.value = ''; });
// end
// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
watch(() => [route.fullPath, login.tenantId, login.loginInfo.userId], load, { immediate: true });
// end
onBeforeUnmount(() => request?.abort());
</script>
<template>
  <ClientProjectStudio v-if="project" :key="project.projectId" :initial="project" @back="navigate({})" />
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
  <template v-else>
    <!-- modified by jinlong.feng at 2026-12-03 智能客户端工程组导航 -->
    <SmartClientProjectList :key="JSON.stringify([login.tenantId, login.loginInfo.userId, group])" v-model:search="search" :group-id="group" :group-label="groupLabel"
      :request="api" :rows="visible" :pending="pending" :error="error"
      @deleted="ids => { rows = rows.filter(row => !ids.includes(row.projectId)); menus.setAiClientLocation(rows, group) }"
      @open-project="id => navigate({ project: id })" @refresh="load" />
    <!-- end -->
  </template>
  <!-- end -->
</template>
<!-- end -->
