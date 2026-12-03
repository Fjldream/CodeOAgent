// modified by jinlong.feng at 2026-11-09 运维中心权限改造
import { defineStore } from 'pinia';
import { axiosRequest } from '@/api/request.js';

export const useUserStore = defineStore(
  'user',
  () => {
    const permissions = ref(null);
    const canAddProject = ref(false);
    const canManageSystemConfig = computed(() => permissions.value?.canManageSystemConfig === true);
    const canDeleteNode = computed(() => permissions.value?.canDeleteNode === true);
    const canManageLoadBalancer = computed(() => permissions.value?.canManageLoadBalancer === true);
    const canManageRedundancy = computed(() => permissions.value?.canManageRedundancy === true);
    const publicKey = ref('');
    const isRouteAdded = ref(false);
    const removeMainRouteFn = ref(null);
    const loginInfo = ref({
      access_token: '',
      expires_in: '',
      isFirstLogin: '',
      refresh_token: '',
      token_type: '',
      userId: '',
    });

    const accessToken = computed(() => loginInfo.value.access_token);
    const refreshToken = computed(() => loginInfo.value.refresh_token);

    // 设置用户的登录信息
    function setLoginInfo(info) {
      permissions.value = null;
      canAddProject.value = false;
      isRouteAdded.value = false;
      loginInfo.value = info;
    }

    // modified by jinlong.feng at 2026-11-10 运维登录列表初始化修复
    function updateLoginTokens(info, expectedAccessToken) {
      if (!expectedAccessToken || expectedAccessToken !== accessToken.value ||
          typeof info?.access_token !== 'string' || !info.access_token) return false;
      const updatedLoginInfo = { ...loginInfo.value };
      for (const field of ['access_token', 'refresh_token', 'expires_in', 'token_type']) {
        if (info[field] !== undefined) updatedLoginInfo[field] = info[field];
      }
      loginInfo.value = updatedLoginInfo;
      return true;
    }
    // end

    function setPublicKey(info) {
      publicKey.value = info;
    }
    // modified by jinlong.feng at 2026-11-09 运维中心权限改造
    let lastProjectRefresh = 0;
    async function refreshProjectAvailability() {
      if (!permissions.value || Date.now() - lastProjectRefresh < 10000) return;
      lastProjectRefresh = Date.now();
      const token = accessToken.value;
      const response = await axiosRequest.get('/api/v1/fileResourceData');
      if (token !== accessToken.value) return;
      const containsAllowed = value => Array.isArray(value) ? value.some(containsAllowed) : value && typeof value === 'object' && (value.canOperate === true || Object.values(value).some(containsAllowed));
      canAddProject.value = permissions.value?.canOperateAllProjects === true || (response?.code === 0 && !!containsAllowed(response.data));
    }
    // end
    async function setRoles() {
      const token = accessToken.value;
      const result = await axiosRequest.get('/api/v1/auth/permissions');
      if (token !== accessToken.value || result?.code !== 0) throw new Error('权限初始化失败');
      permissions.value = result.data;
      const projects = await axiosRequest.get('/api/v1/fileResourceData');
      if (token !== accessToken.value) throw new Error('登录身份已变化');
      const containsAllowed = value => Array.isArray(value) ? value.some(containsAllowed) : value && typeof value === 'object' && (value.canOperate === true || Object.values(value).some(containsAllowed));
      canAddProject.value = result.data.canOperateAllProjects || (projects?.code === 0 && !!containsAllowed(projects.data));
      isRouteAdded.value = true;
    }
    const reset = () => {
      permissions.value = null;
      lastProjectRefresh = 0;
      canAddProject.value = false;
      publicKey.value = '';
      isRouteAdded.value = false;
      loginInfo.value = {
        access_token: '',
        expires_in: '',
        isFirstLogin: '',
        refresh_token: '',
        token_type: '',
        userId: '',
      };
      if (removeMainRouteFn.value) {
        removeMainRouteFn.value();
        removeMainRouteFn.value = null;
      }
    };
    return {
      refreshProjectAvailability, permissions, canAddProject, canManageSystemConfig, canDeleteNode, canManageLoadBalancer, canManageRedundancy,
      isRouteAdded,
      loginInfo,
      publicKey,
      accessToken,
      refreshToken,
      setLoginInfo,
      // modified by jinlong.feng at 2026-11-10 运维登录列表初始化修复
      updateLoginTokens,
      // end
      setPublicKey,
      reset,
      setRoles,
    };
  },
  {
    persist: {
      enabled: true,
      storage: sessionStorage, // 使用 sessionStorage
      key: 'userStore',
      pick: ['publicKey', 'loginInfo'],
    },
  },
);

// end
