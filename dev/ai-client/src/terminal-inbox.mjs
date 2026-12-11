// modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {atomicJson,ClientError,readJson,resourceKey} from './project-store.mjs';

export function terminalMailbox(root, project, actor, query) {
  const memberId = resourceKey(String(actor.userId));
  const members = new Set((project.runtimeUsers || []).map(String));
  if (!members.has(memberId)) throw new ClientError(403,'此账号未加入工程运行人员。');
  const send = query.operation === 'terminalSend';
  const recipientId = send ? resourceKey(query.args?.recipientId) : memberId;
  if (!members.has(recipientId)) throw new ClientError(403,'收件人未加入工程运行人员。');
  const directory = join(root,'terminal-inboxes');
  const path = join(directory,recipientId+'.json');
  let messages;
  try { messages = readJson(path); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    messages = [];
  }
  if (!send) return messages;
  const text = query.args?.text;
  if (typeof text !== 'string' || !text.trim() || text.length>1000)
    throw new ClientError(400,'消息须为 1 至 1000 个字符。');
  const message = {id:randomUUID(),senderId:memberId,senderName:actor.userName || memberId,
    recipientId,text:text.trim(),sentAt:new Date().toISOString()};
  mkdirSync(directory,{recursive:true});
  atomicJson(path,[message,...messages.slice(0,99)]);
  return {id:message.id,sentAt:message.sentAt,recipientId};
}
// end
