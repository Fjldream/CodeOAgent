// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
export async function readClientSnapshot(token, signal) {
  // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
  if (window.__KF_STUDIO_PREVIEW__) return window.__KF_STUDIO_PREVIEW__.snapshot;
  // end
  const response = await fetch('./api/snapshot', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal,
  });
  if (response.status === 401 || response.status === 403) throw Error('运行账号没有访问此 App 的权限。');
  if (!response.ok) throw Error('无法读取当前 App。');
  return response.json();
}
// end
