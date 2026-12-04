// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
export const AI_CLIENT_ROUTE = 'client-ai-workbench';
export const AI_CLIENT_GROUP = 'default';
export const aiClientEnabled = import.meta.env.VITE_KF_AI_CLIENT_ENABLED === 'true';

export const aiClientGroup = (project) => project.groupId || AI_CLIENT_GROUP;
export const aiClientProjectPath = (projectId) => 'projects/' + encodeURIComponent(projectId);

export async function aiClientRequest(token, path, { method = 'GET', data, signal } = {}) {
  if (!token) throw new Error('请先登录 KF 开发中心。');
  const response = await fetch('/api/ai-client/' + path, {
    method,
    signal,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Authorization: 'Bearer ' + token,
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
  }).catch(error => {
    signal?.throwIfAborted();
    throw Object.assign(error, {networkFailure:true});
  });
  const result = await response.json().catch(error => {
    signal?.throwIfAborted();
    if (error instanceof TypeError && response.ok) throw Object.assign(error, {networkFailure:true});
    return null;
  });
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  signal?.throwIfAborted();
  // end
  if (response.status === 404 && path === 'projects') {
    throw new Error('当前 KF 网关未提供智能客户端工程接口（HTTP 404）。');
  }
  if (!response.ok || !result || (result.errorCode !== undefined && result.errorCode !== 0)) {
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    throw Object.assign(new Error(result?.error || result?.message || '智能客户端请求失败（HTTP ' + response.status + '）。'), {status:response.status});
    // end
  }
  return result.errorCode === 0 ? result.data : result;
}
// end

// modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
export async function publishClientProject(token, projectId, revision, signal) {
  const response = await fetch('/api/ops/publish', {
    method: 'POST', signal,
    headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
    body: JSON.stringify({projectType: 7, guid: projectId, revision}),
  });
  const result = await response.json();
  if (!response.ok || result?.errorCode !== 0 || result.data?.revision !== revision ||
      result.data?.projectId !== projectId) throw Error(result?.message || '未取得当前草稿的发布回执。');
  return result.data;
}
// end
