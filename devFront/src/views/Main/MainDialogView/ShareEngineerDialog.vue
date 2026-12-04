<script setup>
import { useI18n } from 'vue-i18n';
import { useRolesStore } from '@/stores/rolesStore.js';
import { getRoleUserListServer, getUserListServer } from '@/api/allRequest/userManagerApi.js';
import { useMainLeftMenusStore } from '@/stores/mainLeftMenusStore.js';
import { useLoginUserStore } from '@/stores/loginUserStore.js';
import { useUserListStore } from '@/stores/userListStore.js';

import CustomDialog from '@/components/CustomDialog/CustomDialog.vue';
import CustomStyleTable from '@/components/CustomStyleTable/CustomStyleTable.vue';

import { Search } from '@element-plus/icons-vue';
import { debounce } from '@/utils/commonUtils.js';

const { t } = useI18n();
const props = defineProps({
  dialogVisible: Boolean,
  title: String,
  projectInfo: Object,
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  candidates: Array,
  // end
});

const rolesStore = useRolesStore();
const mainLeftMenusStore = useMainLeftMenusStore();
const userStore = useLoginUserStore();
const userListStore = useUserListStore();
const { getRoleList } = rolesStore;
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const emit = defineEmits(['update:dialogVisible', 'shareConfirm', 'confirm', 'replaceMembers']);
// modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
const suppliedUsers = computed(() => {
  if (!props.candidates) return null;
  const users = [...props.candidates];
  const available = new Set(users.map(user => user.userId));
  for (const userId of props.projectInfo.shareUserIds) {
    if (!available.has(userId)) users.push({userId, userName: '用户 ' + userId, description: '已不在可选范围'});
  }
  return users;
});
const membersReady = ref(false);
const tableRef = ref();
// end
// end

const tableData = ref([]);
const filterTableData = ref([]);
const selectRow = ref([]);
const defaultSelect = ref([]);
const searchKeyword = ref('');

const tableColumns = computed(() => {
  return [
    {
      label: t('userName'),
      props: 'userName',
    },
    {
      label: t('role'),
      props: 'roles',
      formatter: (row) => {
        if (!row.roles) {
          return '';
        }
        // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
        let roleIds;
        try { roleIds = Array.isArray(row.roles) ? row.roles : JSON.parse(row.roles); }
        catch { return ''; }
        if (!Array.isArray(roleIds)) return '';
        // end
        const roleData = roleIds.map((item) => {
          // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
          const roles = rolesStore.roleList?.find((data) => String(data.roleId) === String(item));
          // end
          return roles?.roleName || '';
        });

        return roleData.join(',');
      },
    },
    {
      label: t('description'),
      props: 'description',
    },
  ];
});

watch(
  searchKeyword,
  debounce((newKey) => {
    // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
    tableRef.value?.handleCurrentPage(1);
    // end
    filterTableData.value = newKey
      ? tableData.value.filter((item) => item.userName.indexOf(newKey) !== -1)
      : tableData.value;
  }, 300),
);

nextTick(async () => {
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
  if (suppliedUsers.value) {
    tableData.value = suppliedUsers.value;
    filterTableData.value = tableData.value;
    defaultSelect.value = props.projectInfo.shareUserIds;
    membersReady.value = true;
    await getRoleList();
    return;
  }
  // end
  // end
  await getRoleList();
  if (mainLeftMenusStore.defaultIds.includes(mainLeftMenusStore.leftRowSelect.id)) {
    const { data } = await getUserListServer();
    tableData.value = data.filter((value) => {
      return value.userId !== userStore.loginInfo.userId;
    });
  } else {
    const { data } = await getRoleUserListServer({ roleIds: mainLeftMenusStore.leftRowSelect.roleIds });
    const isAdminUsers = userListStore.userList.filter((item) => item.userType === '02');
    data.unshift(...isAdminUsers);
    tableData.value = data.filter((value) => {
      return value.userId !== userStore.loginInfo.userId;
    });
  }
  filterTableData.value = tableData.value;
  defaultSelect.value = props.projectInfo.shareUserIds;
  // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
  membersReady.value = true;
  // end
});

const selectHandle = (row) => {
  selectRow.value = row;
};

const confirmHandle = async () => {
  // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
  // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
  if (!membersReady.value) return;
  if (props.candidates) {
    const userIds = selectRow.value.map(row => row.userId);
    const original = new Set(props.projectInfo.shareUserIds);
    if (original.size === userIds.length && userIds.every(id => original.has(id))) return emit('update:dialogVisible', false);
    return emit('replaceMembers', userIds);
  }
  // end
  // end
  if (selectRow.value.length === 0) {
    return emit('shareConfirm', { operate: 'deleteShareAllUser', data: { guid: props.projectInfo.guid } });
  }
  const selectRowIds = selectRow.value.map((row) => row.userId);
  const { shareUserIds } = props.projectInfo;
  const addUsersIds = selectRowIds.filter((item) => !shareUserIds.includes(item));
  if (addUsersIds.length) {
    emit('shareConfirm', {
      operate: 'addShareUser',
      data: {
        userIds: addUsersIds,
        guid: props.projectInfo.guid,
      },
    });
  }
  const deleteUserIds = shareUserIds.filter((item) => !selectRowIds.includes(item));
  if (deleteUserIds.length) {
    emit('shareConfirm', {
      operate: 'deleteShareUser',
      data: {
        userIds: deleteUserIds,
        guid: props.projectInfo.guid,
      },
    });
  }
  if (!addUsersIds.length && !deleteUserIds.length) {
    emit('update:dialogVisible', false);
  }
};
</script>

<template>
  <!-- modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一 -->
  <CustomDialog
    :dialog-visible="dialogVisible"
    :title="title || t('sharedProject')"
    :width="1200"
    :define-disable="!membersReady"
    @confirm="confirmHandle"
    @update:dialog-visible="emit('update:dialogVisible', $event)"
  >
    <template #header>
      <div class="shareEngineer-dialog-header">
        <span class="el-dialog__title">{{ props.title || t('sharedProject') }}</span>
        <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
        <!-- modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一 -->
        <el-input
          v-model="searchKeyword"
          :placeholder="t('plsInputKeywordSearch')"
          :suffix-icon="Search"
          class="search-input"
          clearable
          size="default"
        />
        <!-- end -->
        <!-- end -->
      </div>
    </template>
    <!-- modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入 -->
    <!-- modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一 -->
    <CustomStyleTable
      ref="tableRef"
      :table-data="filterTableData"
      :selection-data="tableData"
      max-height="40vh"
      rowKey="userId"
      :default-select="defaultSelect"
      @selectionChange="selectHandle"
    >
      <el-table-column align="center" type="selection" width="55" />
      <el-table-column
        v-for="row of tableColumns"
        :formatter="row.formatter"
        :label="row.label"
        :min-width="row.minWidth"
        :prop="row.props"
        align="center"
        show-overflow-tooltip
      />
    </CustomStyleTable>
    <!-- end -->
    <!-- end -->
  </CustomDialog>
  <!-- end -->
</template>

<style lang="scss" scoped>
.shareEngineer-dialog-header {
  display: flex;
  gap: 20px;
  align-items: center;
  .search-input {
    width: 260px;
  }
}
</style>
