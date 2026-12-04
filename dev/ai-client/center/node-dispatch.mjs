// modified by jinlong.feng at 2026-12-02 智能客户端运维调度
import { request } from 'node:http';
// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
import { ClientError, resourceKey, revisionKey, latestPublishedId, publishedRelease } from '../src/project-store.mjs';
// end

export function executeOnNode(settings, store, node, command) {
  const { action, tenant, projectId, expected, nodeId, operatorId, expectedCommand } = command;
  [tenant, projectId, nodeId, operatorId].forEach(resourceKey);
  if (nodeId !== settings.nodeId) throw new ClientError(409, '命令的目标节点与此运行宿主不一致。');
  if (expected !== null) revisionKey(expected);
  if (expectedCommand != null) resourceKey(expectedCommand);
  // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
  if (action === 'deploy') {
    const id = latestPublishedId(store, tenant, projectId, command.releaseId);
    return node.deploy(tenant, projectId, projectId, publishedRelease(store, tenant, projectId, id), expected, command);
  }
  // end
  if (action === 'start' || action === 'stop') return node.setRunning(tenant, projectId, projectId, expected, command);
  throw new ClientError(400, '不支持此节点操作。');
}

export function sendToNode(socketPath, command) {
  return new Promise((resolve, reject) => {
    const req = request({socketPath, path:'/command', method:'POST', headers:{'Content-Type':'application/json'}}, res => {
      let result = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { result += chunk; });
      res.on('error', reject);
      res.on('end', () => {
        try {
          const data = JSON.parse(result);
          if (res.statusCode !== 200) throw new ClientError(res.statusCode, data.error);
          if (data.nodeId !== command.nodeId || data.projectId !== command.projectId || !data.commandId) {
            throw new ClientError(502, '节点执行回执与命令不匹配。');
          }
          resolve(data);
        } catch (error) { reject(error); }
      });
    });
    req.setTimeout(12000, () => req.destroy());
    req.on('error', () => reject(new ClientError(503, '节点连接中断，请刷新实际状态。')));
    req.end(JSON.stringify(command));
  });
}

export async function resolveTarget(call, settings, actor, selected) {
  const resources = await call(actor.token,'/opscenter/api/v1/opsResourceData');
  const nodes = resources.nodeResource?.filter(n => n.nodeId === settings.nodeId && n.address === settings.nodeAddress);
  if (selected !== settings.nodeId || nodes?.length !== 1) throw new ClientError(404, '所选节点未安装此智能客户端运行宿主。');
  if (nodes[0].nodeStatus !== 'running') throw new ClientError(409, 'KF 运行节点当前未在线。');
  return nodes[0].nodeId;
}
// end
