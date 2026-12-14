export async function readClientSnapshot(token, signal) {
  if (window.__KF_STUDIO_PREVIEW__) return window.__KF_STUDIO_PREVIEW__.snapshot;
  const response = await fetch('./api/snapshot', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal,
  });
  if (response.status === 401 || response.status === 403) throw Error('运行账号没有访问此 App 的权限。');
  if (!response.ok) throw Error('无法读取当前 App。');
  return response.json();
}
