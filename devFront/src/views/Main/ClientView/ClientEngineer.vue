<script setup>
import { useI18n } from 'vue-i18n';
import { ElMessage, genFileId } from 'element-plus';
// modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
import { useClientProjectConfirmation } from '@/composables/useClientProjectConfirmation.js';
// end
import { batchZIPDownloadHandle } from '@/utils/importExportUtils.js';
import router from '@/router/index.js';
import { debounce } from '@/utils/commonUtils.js';
import { useMainLeftMenusStore } from '@/stores/mainLeftMenusStore.js';
import { useUserListStore } from '@/stores/userListStore.js';
import { useClientMenuStore } from '@/stores/clientMenuStore.js';
import { useScriptEditorStore } from '@/stores/scriptEditorStore.js';
import { useProjectOperate } from '@/composables/useProjectOperate.js';
import {
  createProjectServer,
  deleteProjectServer,
  deleteShareAllUserServer,
  deleteShareUserServer,
  exportProjectServer,
  exportAppProjectServer,
  getPagesServer,
  getProjectFileServer,
  getProjectInfoServer,
  importProjectServer,
  modifyProjectServer,
  saveProjectDataServer,
  shareUserServer,
} from '@/api/allRequest/clientAPI.js';

import CustomStyleTable from '@/components/CustomStyleTable/CustomStyleTable.vue';
import LoadingComponent from '@/components/CustomLoading/LoadingComponent.vue';
import CustomIcon from '@/components/CustomIcon/CustomIcon.vue';
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
import ClientProjectActions from '@/components/ClientProjectActions.vue';
import ClientProjectInfoDialog from '@/components/ClientProjectInfoDialog.vue';
import { canDeleteProject, projectListActions } from '@/components/project-list-policy.js';
// end
import AppOfflineReleaseDialog from '@/views/Main/ClientView/ClientDialogView/AppOfflineReleaseDialog.vue';
import SetProjectDialog from '@/views/Main/ClientView/ClientDialogView/SetProjectDialog.vue';
import ShareEngineerDialog from '@/views/Main/MainDialogView/ShareEngineerDialog.vue';

const { t } = useI18n();
// modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口
const aiClientEnabled = import.meta.env.VITE_KF_AI_CLIENT_ENABLED === 'true';
// end
// modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
const confirmProjectAction = useClientProjectConfirmation('client');
// end
const mainLeftMenusStore = useMainLeftMenusStore();
const clientMenuStore = useClientMenuStore();
const userListStore = useUserListStore();
const scriptEditorStore = useScriptEditorStore();

const { setCurrentClientEngineer, resetClientMenu } = clientMenuStore;
const { getUserList } = userListStore;
const { resetScriptEditorList } = scriptEditorStore;

const {
  isLoading,
  loadingText,
  publishProject,
  unPublishProject,
  updateProject,
  getTagType,
  hasPermission,
  isCreator,
  isDisableProjectName,
} = useProjectOperate({ t, mainLeftMenusStore });

const tableData = ref([]);
const uploadRef = useTemplateRef('uploadRef');
// 响应式列表及选中行
const dialogVisible = ref(false);
const disableProjectName = ref(false);
const dialogType = ref('');
const title = ref('');
const activeDialogComponent = shallowRef(null); // 当前要显示的弹窗组件
// 搜索数据
const searchKeyword = ref('');
// 复选框选中行
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const checkedRows = ref([]);
const selectRows = computed(() => {
  const ids = new Set(checkedRows.value.map(row => row.guid));
  return filterData.value.filter(row => ids.has(row.guid));
});
const permissions = {
  open: hasPermission,
  edit: hasPermission,
  share: isCreator,
  remove: isCreator,
  hasRelease: () => true, // The native list reports publication through status.
};
const actions = computed(() => projectListActions(selectRows.value, permissions));
const saving = ref(false);
const refreshing = ref(false);
const busy = computed(() => saving.value || refreshing.value || isLoading.value);
let listRequest = 0;
// end
// 编辑数据
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const editRows = ref({});
// end
const tableRow = ref({});

nextTick(() => {
  getUserList();
  resetScriptEditorList();
  resetClientMenu();
});

// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
watch(() => [mainLeftMenusStore.leftRowSelect.path, mainLeftMenusStore.leftRowSelect.guid], ([path]) => {
  if (path === 'client') {
    checkedRows.value = [];
    tableData.value = [];
    getTableData();
  }
}, { immediate: true });
// end
const tableColumns = computed(() => {
  return [
    {
      label: t('description'),
      props: 'description',
      minWidth: '15%',
    },
    {
      label: 'ID',
      props: 'guid',
      minWidth: '15%',
    },
  ];
});

//检索
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const filterData = computed(() =>
  tableData.value.filter((item) => item.name.toLowerCase().includes(searchKeyword.value.trim().toLowerCase())),
);
// end
const maxHeight = computed(() => {
  return !mainLeftMenusStore.expand ? 'calc(100vh - 420px)' : 'calc(100vh - 200px)';
});

//创建
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const createDialog = async () => {
  dialogType.value = 'create';
  editRows.value = {};
  activeDialogComponent.value = ClientProjectInfoDialog;
  dialogVisible.value = true;
  disableProjectName.value = isDisableProjectName(false);
};
// end

//编辑
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const editDialog = async (row) => {
  if (!hasPermission(row)) {
    return;
  }
  dialogType.value = 'edit';
  editRows.value = row;
  activeDialogComponent.value = ClientProjectInfoDialog;
  dialogVisible.value = true;
  disableProjectName.value = isDisableProjectName(true, row.status);
};
// end

// 确认及取消
const handleConfirm = async (data) => {
  const { guid: projectGroupId } = mainLeftMenusStore.leftRowSelect;
  let restful = null;
  switch (dialogType.value) {
    // modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
    case 'create':
    case 'edit': {
      if (saving.value) return;
      saving.value = true;
      const creating = dialogType.value === 'create';
      try {
        restful = creating
          ? await createProjectServer({ ...data, projectGroupId, projectData: {} })
          : await modifyProjectServer(data);
        if (restful?.errorCode === 0) {
          dialogVisible.value = false;
          ElMessage.success(t(creating ? 'createSuccess' : 'editSuccess'));
          await getTableData();
        }
      } finally {
        saving.value = false;
      }
      return;
    }
    // end
    case 'set':
      const paramData = {
        config: {
          title: data.title,
          logoff: data.logoff,
          login: data.login,
          redirection: data.redirection,
        },
      };
      const type = 7;
      const name = 'loginConfig';
      const { guid: projectId } = selectRows.value[0];
      restful = await saveProjectDataServer({ name, paramData, projectId, type });
      if (restful?.errorCode === 0) {
        ElMessage.success(t('setSuccess'));
      }
      break;
    case 'appRelease':
      isLoading.value = true;
      loadingText.value = t('projectPublishing');
      restful = await exportAppProjectServer(selectRows.value);
      isLoading.value = false;
      loadingText.value = '';
      if (restful.errorCode === 0) {
        ElMessage.success(t('publishSuccess'));
      }
      break;
    default:
      break;
  }
  dialogVisible.value = false;
};

// 复选框选中的行的数据改变
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const handleSelectionChange = (val) => {
  checkedRows.value = val;
};
// end
//删除
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const deleteClient = async (toDeleteRows) => {
  // modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
  if (!projectListActions(toDeleteRows, permissions).remove) {
    ElMessage.warning(t('noPermise'));
    return;
  }
  const targets = toDeleteRows.map(({ guid, name }) => ({ guid, name }));
  if (!await confirmProjectAction('delete', targets)) return;
  const result = await deleteProjectServer({ guid: targets.map(row => row.guid) });
  if (result?.errorCode === 0) {
    ElMessage.success(t('deleteSuccess'));
    await getTableData();
  }
  // end
};
// end
//发布
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const publisClient = async () => {
  if (!actions.value.publish) return;
  const { guid } = selectRows.value[0];
  try {
    // 判断是否存在首页
    const restful = await getPagesServer({ projectId: guid });
    if (restful?.errorCode !== 0) {
      ElMessage.error(t('noHomePage'));
      return;
    }
    const { message } = restful.data;
    const isFirstPage = message.Pages.some((item) => item.name === message.default);
    if (!isFirstPage) {
      ElMessage.error(t('noHomePage'));
      return;
    }
    await publishProject({ guid });
  } finally {
    await getTableData();
  }
};
// end

//更新
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const updateClient = async () => {
  if (!actions.value.update) return;
  // modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
  const project = selectRows.value[0];
  if (!await confirmProjectAction('update', [project])) return;
  // end
  try {
    await updateProject({ guid: project.guid });
  } finally {
    await getTableData();
  }
};
// end

//撤销发布
// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
const unPublisDataSource = async () => {
  if (!actions.value.unpublish) return;
  // modified by jinlong.feng at 2026-12-04 客户端工程操作确认统一
  const project = selectRows.value[0];
  if (!await confirmProjectAction('unpublish', [project])) return;
  // end
  try {
    await unPublishProject({ guid: project.guid });
  } finally {
    await getTableData();
  }
};
// end

//导出
const exportHandle = async () => {
  if (!hasPermission(selectRows.value[0])) {
    ElMessage.warning(t('noPermise'));
    return;
  }
  isLoading.value = true;
  loadingText.value = t('projectExportLoading');
  const res = await exportProjectServer(selectRows.value);
  isLoading.value = false;
  loadingText.value = '';
  if (res.errorCode === 0) {
    const { data } = res;
    const downlandFiles = data.map((item, index) => {
      return {
        url: item,
        fileName: item.split('/')[item.split('/').length - 1],
      };
    });
    await batchZIPDownloadHandle(downlandFiles);
    ElMessage.success(t('projectExportSuccess'));
  }
};

//app离线发布
const appOfflineRelease = async () => {
  if (!hasPermission(selectRows.value[0])) {
    ElMessage.warning(t('noPermise'));
    return;
  }
  title.value = t('appOfflineRelease');
  dialogType.value = 'appRelease';
  activeDialogComponent.value = AppOfflineReleaseDialog;
  dialogVisible.value = true;
};

const exceedHandle = (files) => {
  uploadRef.value?.clearFiles();
  const file = files[0];
  file.uuid = genFileId();

  uploadRef.value?.handleStart(file);
};

// 文件上传
const fileChange = async (file) => {
  try {
    isLoading.value = true;
    loadingText.value = t('projectImportLoading');
    const res = await importProjectServer({ currentName: file.name, file: file.raw });

    if (res?.errorCode === 0) {
      ElMessage.success(t('projectImportSuccess'));
    }
    await getTableData();
  } finally {
    isLoading.value = false;
    loadingText.value = '';
  }
};

// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
async function getTableData() {
  const { guid: projectGroupId } = mainLeftMenusStore.leftRowSelect;
  const sequence = ++listRequest;
  refreshing.value = true;
  try {
    const result = await getProjectInfoServer({ projectGroupId });
    if (result?.errorCode === 0 && sequence === listRequest && projectGroupId === mainLeftMenusStore.leftRowSelect.guid) {
      tableData.value = result.data;
    }
  } finally {
    if (sequence === listRequest) refreshing.value = false;
  }
}
// end
const setClient = async (row) => {
  if (!hasPermission(row[0])) {
    ElMessage.warning(t('noPermise'));
    return;
  }
  dialogType.value = 'set';
  const { guid } = row[0];
  const name = 'loginConfig';
  const type = 7;
  const restful = await getProjectFileServer({ name, type, guid });
  if (restful?.errorCode === 0) {
    editRows.value = { ...restful.data.config, guid };
    activeDialogComponent.value = SetProjectDialog;
    dialogVisible.value = true;
  }
};
const tableRowDBClick = async (row) => {
  if (!hasPermission(row)) {
    ElMessage.warning(t('noPermise'));
    return;
  }
  setCurrentClientEngineer(row);
  await router.push({ name: 'client-engineer-config' });
};

const shareEngineerHamdle = async () => {
  if (!isCreator(selectRows.value[0])) {
    ElMessage.warning(t('noPermise'));
    return;
  }
  title.value = t('sharedProject');
  tableRow.value = selectRows.value[0];
  activeDialogComponent.value = ShareEngineerDialog;
  dialogVisible.value = true;
};
const shareConfirmDebounce = debounce((errorCode) => {
  if (errorCode === 0) {
    ElMessage.success(t('operateSuccess'));
  }
  dialogVisible.value = false;
  getTableData();
}, 1000);
const shareConfirm = async (editInfo) => {
  let errorCode = null;
  switch (editInfo.operate) {
    case 'deleteShareAllUser':
      errorCode = await deleteShareAllUserServer(editInfo.data);
      break;
    case 'addShareUser':
      errorCode = await shareUserServer(editInfo.data);
      break;
    case 'deleteShareUser':
      errorCode = await deleteShareUserServer(editInfo.data);
      break;
    default:
      break;
  }
  //添加防抖
  shareConfirmDebounce(errorCode);
};
</script>

<template>
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
  <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
  <ProjectListToolbar v-model="searchKeyword" :loading="refreshing" @refresh="!busy && getTableData()">
    <ClientProjectActions :actions="actions" :busy="busy" @create="createDialog" @edit="editDialog(selectRows[0])"
      @remove="deleteClient(selectRows)" @share="shareEngineerHamdle" @publish="publisClient"
      @update="updateClient" @unpublish="unPublisDataSource">
      <template #tools>
        <el-upload
          ref="uploadRef"
          :disabled="busy"
          :auto-upload="false"
          :limit="1"
          :on-change="fileChange"
          :on-exceed="exceedHandle"
          :show-file-list="false"
          accept=".gz"
          class="ml-10"
        >
          <el-button :disabled="busy">
            <el-icon class="mr-5">
              <IEpDownload />
            </el-icon>
            {{ t('import') }}
          </el-button>
        </el-upload>
        <el-button :disabled="busy || !actions.open" @click="exportHandle">
          <el-icon class="mr-5">
            <IEpUpload />
          </el-icon>
          {{ t('export') }}
        </el-button>
        <el-button :disabled="busy || !actions.open" @click="setClient(selectRows)">
          <el-icon class="mr-5">
            <IEpSetUp />
          </el-icon>
          {{ t('set') }}
        </el-button>
      </template>
      <template #offline>
        <el-button :disabled="busy || !actions.open" @click="appOfflineRelease">
          <el-icon class="mr-5">
            <IEpPosition />
          </el-icon>
          {{ t('appOfflineRelease') }}
        </el-button>
      </template>
    </ClientProjectActions>
    <el-button v-if="aiClientEnabled && router.hasRoute('client-ai-workbench')"
      @click="router.push({ name: 'client-ai-workbench' })">AI 客户端</el-button>
  </ProjectListToolbar>
  <!-- end -->
  <!-- end -->
  <!-- modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表 -->
  <CustomStyleTable
    :max-height="maxHeight"
    :tableData="filterData"
    class="layout-card table-custom project-list-table"
    @selectionChange="handleSelectionChange"
    @tableRowDBClick="tableRowDBClick"
  >
    <el-table-column align="center" type="selection" width="55" />
    <el-table-column :label="t('projectName')" align="left" min-width="15%" prop="name" show-overflow-tooltip>
      <template #default="{ row }">
        <el-link type="primary" @click="tableRowDBClick(row)">
          {{ row.name }}
        </el-link>
      </template>
    </el-table-column>
    <el-table-column :label="t('status')" align="center" min-width="12%" show-overflow-tooltip>
      <template #default="{ row }">
        <el-tag :type="getTagType(row)" round>
          {{ t(row.status) }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column
      v-for="row of tableColumns"
      :key="row.label"
      :label="row.label"
      :min-width="row.minWidth"
      :prop="row.props"
      align="left"
      show-overflow-tooltip
    />
    <el-table-column :label="t('modifyInfo')" align="left" min-width="15%" show-overflow-tooltip sortable>
      <template #default="{ row }">
        <el-row :gutter="16" align="middle">
          <el-col :span="5">
            <CustomIcon name="userPerson" svgClass="userPerson-icon" />
          </el-col>
          <el-col :span="19">
            <span class="name-class">
              {{ row.modifiedByName }}
            </span>
            <br />
            <span class="time-class">{{ row.modifiedTime }}</span>
          </el-col>
        </el-row>
      </template>
    </el-table-column>
    <el-table-column :label="t('createInfo')" align="left" min-width="15%" show-overflow-tooltip sortable>
      <template #default="{ row }">
        <el-row :gutter="16" align="middle">
          <el-col :span="5">
            <CustomIcon name="userPerson" svgClass="userPerson-icon" />
          </el-col>
          <el-col :span="19">
            <span class="name-class">
              {{ row.createByName }}
            </span>
            <br />
            <span class="time-class">{{ row.createTime }}</span>
          </el-col>
        </el-row>
      </template>
    </el-table-column>
    <el-table-column
      :label="t('visitPermission')"
      align="center"
      width="160"
      prop="hasProjectPermission"
      show-overflow-tooltip
    >
      <template #default="{ row }">
        <el-icon
          :size="20"
          :style="{ verticalAlign: 'middle', color: row.hasProjectPermission === true ? '#67C23A' : '#F56C6C' }"
        >
          <IEpCircleCheckFilled v-if="row.hasProjectPermission === true" style="width: 100%; height: 100%" />
          <IEpCircleCloseFilled v-else style="width: 100%; height: 100%" />
        </el-icon>
      </template>
    </el-table-column>
    <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
    <el-table-column :label="t('operate')" align="center" width="160">
      <template #default="{ row }">
        <div class="df justify-every">
          <el-link type="primary" :disabled="busy || !hasPermission(row)" @click.stop="editDialog(row)">
            <el-icon class="mr-5">
              <IEpEditPen />
            </el-icon>
            {{ t('edit') }}
          </el-link>
          <el-link type="danger" :disabled="busy || !canDeleteProject(row, permissions.remove)" @click.stop="deleteClient([row])">
            <el-icon class="mr-5">
              <IEpDelete />
            </el-icon>
            {{ t('delete') }}
          </el-link>
        </div>
      </template>
    </el-table-column>
    <!-- end -->
  </CustomStyleTable>
  <!-- end -->
  <!-- modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一 -->
  <component
    :is="activeDialogComponent"
    v-if="dialogVisible"
    v-model:dialogVisible="dialogVisible"
    :projectInfo="{ ...tableRow }"
    :rowData="{ ...editRows, dialogType }"
    v-bind="activeDialogComponent === ClientProjectInfoDialog ? { editing: dialogType === 'edit', pending: saving } : { title }"
    :disableProjectName="disableProjectName"
    @confirm="handleConfirm"
    @shareConfirm="shareConfirm"
  />
  <!-- end -->
  <LoadingComponent v-if="isLoading" :loading="isLoading" :loadingText="loadingText" />
</template>

<style lang="scss" scoped>
.userPerson-icon {
  width: 2em;
  height: 2em;
}

.operate-button {
  .el-button {
    width: 48px;
    height: 21px;
    padding: 0; // 去掉内边距以保持设定高度
    font-size: 14px;
    line-height: 48px; // 垂直居中
    text-align: center;
    white-space: nowrap; // 防止文字换行
    overflow: hidden;
    text-overflow: ellipsis; // 超出隐藏（可选）
  }
}

</style>
