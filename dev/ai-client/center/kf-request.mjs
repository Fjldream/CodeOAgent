// modified by jinlong.feng at 2026-12-03 智能客户端点表错误分类
import { ClientError } from '../src/project-store.mjs';

// KF gateway enum_userCode, enum_projectGroupCode, enum_dataSourceCode,
// enum_calculationCode and enum_clientCode define these authorization failures.
const loginCodes = new Set([-103, -118, -301, 401]);
const permissionCodes = new Set([-124, -207, -307, -425, -510, 403]);

export function publicKfReason(value, token) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  // Only native user-facing messages belong in the client. Raw headers,
  // credentials, connection strings, response documents and stacks do not.
  if ((token && text.includes(token)) || text.length > 320 || /[\x00-\x1f<>{}]|:\/\/|\b(?:Bearer\s+|Basic\s+|eyJ[\w-]*\.)|(?:authorization|cookie|token|password|passwd|secret|api.?key|密码|口令|密钥)["'\s]*[:=]/iu.test(text)) return '';
  return text;
}

export function createKfReader(settings, request = fetch) {
  return async function call(token, path, payload) {
    const ops = path.startsWith('/opscenter/');
    const url = new URL(ops ? path.slice('/opscenter'.length) : path, ops ? settings.opsOrigin : settings.gatewayOrigin);
    const signal = AbortSignal.timeout(6000);
    let response, result;
    try {
      response = await request(url, {
        method: payload ? 'POST' : 'GET', redirect: 'error', signal,
        headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
        body: payload && JSON.stringify(payload),
      });
      if (response.status === 401) throw new ClientError(401, 'KF 登录失效。');
      result = await response.json();
    } catch (error) {
      if (error instanceof ClientError) throw error;
      if (response?.status === 403) throw new ClientError(403, 'KF 未授权本次读取。');
      if (signal.aborted || error?.name === 'TimeoutError') throw new ClientError(504, 'KF 读取超时。');
      if (!response) throw new ClientError(502, '无法连接 KF 服务。');
      if (response.ok) throw new ClientError(502, 'KF 返回了无法解析的读取结果。');
      throw new ClientError(response.status === 504 ? 504 : 502, 'KF 接口返回 HTTP ' + response.status + '。');
    }
    const rawCode = result?.errorCode ?? result?.code;
    const code = typeof rawCode === 'string' && /^-?\d+$/.test(rawCode) ? Number(rawCode) : rawCode;
    if (loginCodes.has(code)) throw new ClientError(401, 'KF 登录失效。');
    if (response.status === 403 || permissionCodes.has(code)) throw new ClientError(403, 'KF 未授权本次读取。');
    if (!response.ok || code !== 0) {
      const reason = publicKfReason(result?.message,token) || publicKfReason(result?.msg,token) || publicKfReason(result?.errorMsg,token);
      const diagnostic = Number.isSafeInteger(code) ? 'KF ' + code : 'HTTP ' + response.status;
      // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
      throw Object.assign(new ClientError(response.status === 504 ? 504 : 502, reason || 'KF 读取失败（' + diagnostic + '）。'), {kfCode: code});
      // end
    }
    return result.data;
  };
}
// end
