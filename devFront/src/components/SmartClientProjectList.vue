<!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
// modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { getFormatDate } from '@/utils/dayjsUtil.js';
import { getUserListServer } from '@/api/allRequest/userManagerApi.js';
// modified by jinlong.feng at 2026-12-11 智能客户端工程列表恢复统一版
import CustomIcon from './CustomIcon/CustomIcon.vue';
// end
// end
import { ElMessage } from 'element-plus';
// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
import { aiClientProjectPath, publishClientProject } from '@/ai-client/client-api.js';
import { useLoginUserStore } from '@/stores/loginUserStore.js';
// end
// modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
import { useClientProjectConfirmation } from '@/composables/useClientProjectConfirmation.js';
// end
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
import ClientProjectActions from '@/components/ClientProjectActions.vue';
import ClientProjectInfoDialog from '@/components/ClientProjectInfoDialog.vue';
// modified by jinlong.feng at 2026-12-11 智能客户端工程列表恢复统一版
import { canDeleteProject, projectListActions } from '@/components/project-list-policy.js';
// end
// end
import CustomOverview from './CustomOverview/CustomOverview.vue';
import CustomStyleTable from './CustomStyleTable/CustomStyleTable.vue';
import MainLable from './Main/MainLable.vue';
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import ShareEngineerDialog from '@/views/Main/MainDialogView/ShareEngineerDialog.vue';
// end

// modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
const confirmProjectAction = useClientProjectConfirmation('smart');
// end
const props = defineProps({
  groupLabel: { type: String, required: true },
  groupId: { type: String, required: true },
  request: { type: Function, required: true },
  rows: { type: Array, required: true },
  pending: Boolean,
  error: String,
});
const search = defineModel('search', { type: String, required: true });
// modified by jinlong.feng at 2026-12-02 移除供水站示例入口
const emit = defineEmits(['open-project', 'refresh', 'deleted']);
// end
const table = ref();
const selected = ref([]);
const createVisible = ref(false);
const working = ref(false);
const disabled = computed(() => working.value || props.pending);
const lifecycle = new AbortController();
// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
const login = useLoginUserStore();
// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const permissions = {
  open: row => row.hasProjectPermission === true,
  edit: row => row.canEditInfo === true,
  share: row => row.canManage === true,
  remove: row => row.canDelete === true,
  hasRelease: row => !!row.publishedReleaseId,
};
const actions = computed(() => projectListActions(selected.value, permissions));
// end
async function changePublication(action) {
  // modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
  if (disabled.value || !actions.value[action]) return;
  const project = selected.value[0];
  // end
  working.value = true;
  let submitted = false;
  try {
    // modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
    if (action !== 'publish' && !await confirmProjectAction(action, [project])) return;
    // end
    if (lifecycle.signal.aborted) return;
    submitted = true;
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
    let updateMessage;
    // end
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    if (action === 'publish' && (project.publishToCenter || project.lifecycle === 'native')) {
    // end
      await publishClientProject(login.accessToken, project.projectId, project.revision, lifecycle.signal);
    } else {
      const receipt = await props.request(aiClientProjectPath(project.projectId) + '/' + action, {
        method: 'POST', signal: lifecycle.signal,
        data: {revision: project.revision, expectedReleaseId: project.publishedReleaseId, ...(action === 'update' && {redeploy: true})},
      });
      if (receipt.projectId !== project.projectId || receipt.revision !== project.revision ||
          (action === 'unpublish' ? receipt.withdrawnReleaseId !== project.publishedReleaseId : !receipt.releaseId))
        throw Error('服务未确认当前工程的操作，请刷新后核对。');
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
      if (action === 'update') {
        if (!Array.isArray(receipt.deployments)) throw Error('未收到部署回执，请核对运维中心。');
        const failures = receipt.deployments.filter(item => item.error);
        const count = receipt.deployments.length - failures.length;
        if (failures.length) throw Error('新版已发布，已更新 ' + count + ' 个 App。' + failures.map(item => item.error).join('；'));
        updateMessage = count ? count + ' 个 App 已完成新版部署' : '已部署的 App 均已使用最新版';
      }
    // end
    }
    if (!lifecycle.signal.aborted) ElMessage.success({publish: '发布成功', update: updateMessage, unpublish: '已撤销发布'}[action]);
  } catch (error) {
    if (!lifecycle.signal.aborted && error !== 'cancel' && error !== 'close') ElMessage.error(error.message);
  } finally {
    working.value = false;
    if (submitted && !lifecycle.signal.aborted) emit('refresh');
  }
}
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const sharing = ref(null);
const editing = ref(null);
async function saveInformation(form) {
  if (!editing.value || disabled.value) return;
  working.value = true;
  const {projectId,revision} = editing.value;
  try {
    await props.request(aiClientProjectPath(projectId) + '/information',{
      method:'PUT',signal:lifecycle.signal,data:{revision,name:form.name.trim(),description:form.description.trim()},
    });
    if (!lifecycle.signal.aborted) {
      editing.value = null;
      // modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
      ElMessage.success(t('editSuccess'));
      // end
      emit('refresh');
    }
  } catch (cause) {
    if (!lifecycle.signal.aborted) ElMessage.error(cause.message);
  } finally { working.value = false; }
}
async function openSharing(row) {
  if (disabled.value) return;
  working.value = true;
  try {
    const details = await props.request(aiClientProjectPath(row.projectId) + '/sharing',{signal:lifecycle.signal});
    if (!lifecycle.signal.aborted) sharing.value = {...details,projectId:row.projectId};
  } catch (error) {
    if (!lifecycle.signal.aborted) ElMessage.error(error.message);
  } finally { working.value = false; }
}
async function saveSharing(userIds) {
  if (disabled.value || !sharing.value) return;
  working.value = true;
  const {projectId,shareUserIds} = sharing.value;
  try {
    await props.request(aiClientProjectPath(projectId) + '/sharing',{method:'PUT',signal:lifecycle.signal,data:{userIds,expected:shareUserIds}});
    if (!lifecycle.signal.aborted) { sharing.value = null; ElMessage.success('工程共享已更新'); }
  } catch (error) {
    if (!lifecycle.signal.aborted) { ElMessage.error(error.message); sharing.value = null; }
  } finally { working.value = false; }
}
// end
onBeforeUnmount(() => lifecycle.abort());

async function createProject(form) {
  if (disabled.value || !createVisible.value) return;
  working.value = true;
  try {
    const created = await props.request('projects', {
      method: 'POST', signal: lifecycle.signal,
      data: {name: form.name.trim(), description: form.description.trim(), groupId: props.groupId, template: 'blank'},
    });
    if (lifecycle.signal.aborted) return;
    if (created.template !== 2 || !created.projectId) throw Error('工程服务未返回所建空工程，请刷新列表核对。');
    createVisible.value = false;
    // modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
    ElMessage.success(t('createSuccess'));
    emit('refresh');
    // end
  } catch (cause) {
    if (!lifecycle.signal.aborted) ElMessage.error(cause.message);
  } finally {
    working.value = false;
  }
}

async function deleteProjects(rows) {
  // modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
  if (disabled.value || !projectListActions(rows, permissions).remove) return;
  // end
  const targets = rows.map(({projectId, revision, name}) => ({projectId, revision, name}));
  working.value = true;
  try {
    // modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
    if (!await confirmProjectAction('delete', targets)) return;
    // end
    const failures = [];
    const removed = [];
    for (const row of targets) {
      if (lifecycle.signal.aborted) return;
      try {
        const result = await props.request(aiClientProjectPath(row.projectId), {
          method: 'DELETE', signal: lifecycle.signal, data: {confirm: true, groupId: props.groupId, revision: row.revision},
        });
        if (result.projectId !== row.projectId || !result.deleted) throw Error('服务未确认删除');
        removed.push(row.projectId);
      } catch (cause) {
        failures.push(row.name + '：' + cause.message);
      }
    }
    if (lifecycle.signal.aborted) return;
    emit('deleted', removed);
    if (failures.length) ElMessage.error('已删除 ' + removed.length + ' 个工程。' + failures.join('；'));
    else ElMessage.success('已删除 ' + removed.length + ' 个工程');
  } catch (cause) {
    if (cause !== 'cancel' && cause !== 'close' && !lifecycle.signal.aborted) ElMessage.error(String(cause));
  } finally {
    working.value = false;
  }
}
const features = ['AI 对话开发', 'Vue 源码编辑', '运行预览'];
const preferenceKey = 'kf.smartClient.projectGuide.collapsed';
// modified by jinlong.feng at 2026-12-11 智能客户端工程列表恢复统一版
const collapsed = ref(false);
try {
  collapsed.value = localStorage.getItem(preferenceKey) === 'true';
} catch {
  // Storage can be unavailable in an embedded browser.
}
// end
const steps = [
  { label: '创建工程', iconName: 'describe1', detail: '点击「新建工程」，输入名称，在当前工程组中创建空工程。' },
  { label: '描述页面需求', iconName: 'describe2', detail: '在「AI 开发」中描述页面要展示的内容。需要精确调整时，可切换到「代码编辑」修改 Vue 源码。' },
  { label: '绑定工程数据', iconName: 'describe3', detail: '打开「数据绑定」，核对工程使用的数据源、点位和报警来源，然后确认绑定。' },
  { label: '构建预览', iconName: 'describe4', detail: '点击「构建预览」检查当前草稿。构建报错时，可从问题列表定位到对应文件。' },
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  { label: '发布工程', iconName: 'describe5', detail: '保存并预览后点击「发布」，再到运维中心部署工程。' },
  // end
];

function toggleGuide() {
  collapsed.value = !collapsed.value;
  try {
    localStorage.setItem(preferenceKey, String(collapsed.value));
  } catch {
    // The current page can still remember the choice in memory.
  }
}

const tableHeight = computed(() => collapsed.value ? 'calc(100vh - 200px)' : 'calc(100vh - 420px)');
const emptyText = computed(() => {
  if (props.error) return '工程列表未能读取';
  if (props.pending) return '正在读取工程…';
  return search.value.trim() ? '没有匹配的工程' : '此工程组暂无工程';
});
watch(search, () => table.value?.handleCurrentPage(1));

// modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
const { t } = useI18n();
const accountNames = ref(new Map());
onMounted(async () => {
  try {
    const result = await getUserListServer();
    if (!lifecycle.signal.aborted && Array.isArray(result?.data)) {
      accountNames.value = new Map(result.data.map(user => [String(user.userId), user.userName]));
    }
  } catch {
    // The project list can still display the recorded account IDs.
  }
});
function accountName(id) {
  if (id == null) return '—';
  return accountNames.value.get(String(id)) ||
    (String(id) === String(login.loginInfo.userId) && login.userInfo.userName) || String(id);
}
// modified by jinlong.feng at 2026-12-11 智能客户端工程列表恢复统一版
const personColumns = [
  { label: 'modifyInfo', time: 'modifiedTime', user: 'modifiedBy' },
  { label: 'createInfo', time: 'createTime', user: 'ownerId' },
];
// modified by jinlong.feng at 2026-12-12 智能客户端按创建时间排序
const defaultSort = { prop: 'createTime', order: 'descending' };
const sort = ref(defaultSort);
function timestamp(value) {
  if (value == null || value === '') return null;
  const numericTime = Number(value);
  const time = Number.isFinite(numericTime) ? numericTime : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}
const sortedRows = computed(() => {
  const { prop, order } = sort.value;
  return [...props.rows].sort((left, right) => {
    const a = timestamp(left[prop]);
    const b = timestamp(right[prop]);
    if (a == null || b == null) return Number(a == null) - Number(b == null);
    return order === 'ascending' ? a - b : b - a;
  });
});
function changeSort(value) {
  if (!value.order) {
    table.value?.setSort(defaultSort.prop, defaultSort.order);
    return;
  }
  sort.value = value;
  table.value?.handleCurrentPage(1);
}
// end
// end
function editProject(row) {
  if (!row?.canEditInfo || disabled.value) return;
  editing.value = {...row, description: row.description || ''};
}
// end
function openProject(row) {
  // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
  if (row.hasProjectPermission !== true) return ElMessage.warning(t('noPermise'));
  // end
  emit('open-project', row.projectId);
}
</script>

<template>
  <section class="smart-project-list">
    <CustomOverview title-name="智能客户端" title-icon="clientEngineer" aria-label="智能客户端使用引导"
      :sub-title-value="features" :steps="steps" :expand="!collapsed" @toggle="toggleGuide" />
    <MainLable :path-items="['智能客户端', groupLabel]" aria-label="当前工程组" :expand="collapsed" @toggle="toggleGuide" />
    <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
    <ProjectListToolbar v-model="search" search-label="搜索工程" refresh-label="刷新" :loading="pending" @refresh="!disabled && $emit('refresh')">
      <ClientProjectActions :actions="actions" :busy="disabled" :create-disabled="!!error"
        @create="createVisible = true" @edit="editProject(selected[0])" @remove="deleteProjects(selected)"
        @share="openSharing(selected[0])" @publish="changePublication('publish')"
        @update="changePublication('update')" @unpublish="changePublication('unpublish')" />
    </ProjectListToolbar>
    <!-- end -->
    <el-alert v-if="error" :title="error" type="warning" :closable="false" show-icon />
    <!-- modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一 -->
    <!-- modified by jinlong.feng at 2026-12-12 智能客户端按创建时间排序 -->
    <CustomStyleTable ref="table" class="layout-card table-custom project-list-table" row-key="projectId"
      :table-data="sortedRows" :loading="pending" :max-height="tableHeight" :empty-text="emptyText" :default-sort="defaultSort"
      @sort-change="changeSort" @selectionChange="selected = $event" @tableRowDBClick="openProject">
      <!-- end -->
      <el-table-column align="center" type="selection" width="55" />
      <!-- modified by jinlong.feng at 2026-12-11 智能客户端工程列表恢复统一版 -->
      <el-table-column prop="name" :label="t('projectName')" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">
          <el-link class="project-name-link" type="primary" @click.stop="openProject(row)">{{ row.name }}</el-link>
        </template>
      </el-table-column>
      <el-table-column :label="t('status')" align="center" min-width="130">
        <template #default="{ row }">
          <el-tag v-if="row.status" :type="row.status === 'unUpdated' ? 'warning' : row.status === 'unPublished' ? 'info' : 'success'" round>
            {{ t(row.status) }}
          </el-tag>
          <el-tag v-else-if="row.nameLocked === false" type="info" round>{{ t('unPublished') }}</el-tag>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column prop="description" :label="t('description')" min-width="145" show-overflow-tooltip />
      <el-table-column prop="projectId" label="ID" min-width="160" show-overflow-tooltip />
      <el-table-column v-for="column in personColumns" :key="column.time" :prop="column.time"
        :label="t(column.label)" min-width="170" sortable="custom" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="project-person">
            <CustomIcon name="userPerson" svg-class="project-avatar" />
            <div class="project-person-text">
              <span class="name-class">{{ accountName(row[column.user]) }}</span>
              <span class="time-class">{{ row[column.time] != null ? getFormatDate(row[column.time]) : '—' }}</span>
            </div>
          </div>
        </template>
      </el-table-column>
      <!-- modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一 -->
      <el-table-column :label="t('visitPermission')" prop="hasProjectPermission" align="center" width="160" show-overflow-tooltip>
        <template #default="{ row }">
          <el-icon :size="20" style="vertical-align: middle" :color="row.hasProjectPermission === true ? '#67C23A' : '#F56C6C'"
            :aria-label="row.hasProjectPermission === true ? '可访问' : '无访问权限'">
            <IEpCircleCheckFilled v-if="row.hasProjectPermission === true" style="width: 100%; height: 100%" />
            <IEpCircleCloseFilled v-else style="width: 100%; height: 100%" />
          </el-icon>
        </template>
      </el-table-column>
      <!-- end -->
      <el-table-column :label="t('operate')" align="center" width="160">
        <template #default="{ row }">
          <div class="df justify-every">
            <el-link type="primary" :disabled="disabled || !row.canEditInfo" @click.stop="editProject(row)">
              <el-icon class="mr-5"><IEpEditPen /></el-icon>{{ t('edit') }}
            </el-link>
            <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
            <el-link type="danger" :disabled="disabled || !canDeleteProject(row, permissions.remove)" @click.stop="deleteProjects([row])">
              <el-icon class="mr-5"><IEpDelete /></el-icon>{{ t('delete') }}
            </el-link>
            <!-- end -->
          </div>
        </template>
      </el-table-column>
      <!-- end -->
    </CustomStyleTable>
    <!-- end -->
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
    <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
    <ClientProjectInfoDialog v-if="createVisible" v-model:dialog-visible="createVisible"
      :pending="working" @confirm="createProject" />
    <ClientProjectInfoDialog v-if="editing" :dialog-visible="true" :row-data="editing" editing
      :pending="working" :disable-project-name="editing.nameLocked"
      @update:dialog-visible="show => { if (!show) editing = null }" @confirm="saveInformation" />
    <!-- end -->
    <ShareEngineerDialog v-if="sharing" :dialog-visible="true" :project-info="sharing" :candidates="sharing.users"
      @update:dialog-visible="show => { if (!show) sharing = null }" @replace-members="saveSharing" />
    <!-- end -->
  </section>
</template>
<!-- end -->

<style scoped>
/* modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一 */
.project-name-link {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
/* modified by jinlong.feng at 2026-12-11 智能客户端工程列表恢复统一版 */
.project-person { display: flex; align-items: center; gap: 12px; }
.project-person :deep(.project-avatar) { width: 2em; height: 2em; flex: none; }
.project-person-text { display: grid; min-width: 0; }
.project-person-text span { overflow: hidden; text-overflow: ellipsis; }
/* end */
/* end */
</style>
