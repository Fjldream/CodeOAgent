// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
import { writeFile } from 'node:fs/promises';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
import { ClientError } from './project-store.mjs';

function retrySeconds(value) {
  if (!['string','number'].includes(typeof value) || value==='') return;
  if (/^\d+(?:\.\d+)?$/.test(String(value))) {
    const seconds = Math.ceil(Number(value));
    return Number.isSafeInteger(seconds) ? Math.max(1,seconds) : undefined;
  }
  const time = Date.parse(value);
  if (Number.isFinite(time)) return Math.max(1,Math.ceil((time-Date.now())/1000));
}

// A CLI retry can be reported before a terminal error. Keep provider payloads and credentials out of receipts.
export function modelPause(event) {
  const retry = event.type==='session.status' ? event.properties?.status :
    event.type==='retry' ? event : undefined;
  if (event.type!=='error' && retry?.type!=='retry') return;
  const error = event.error?.data || event.error || retry;
  const message = String(error?.message || '');
  const status = Number(error?.statusCode ?? error?.status);
  const limited = status===429 || /\b429\b|rate[_ -]?limit|too many requests|限流/i.test(message);
  if (!limited && !retry) return;
  const headers = error?.responseHeaders || error?.headers;
  const delay = retrySeconds(error?.retryAfterSeconds ?? headers?.['retry-after'] ?? headers?.['Retry-After']) ??
    (headers?.['retry-after-ms']!=null ? retrySeconds(Number(headers['retry-after-ms']) / 1000) : undefined) ??
    retrySeconds(message.match(/\bRetry-After\s*[:=]?\s*(\d+)/i)?.[1]) ??
    (Number.isFinite(retry?.next) && retry.next>Date.now() ? Math.ceil((retry.next-Date.now())/1000) : 30);
  const reason = limited ? '模型服务限流（HTTP 429）' : '模型服务暂时不可用';
  return Object.assign(new ClientError(limited ? 429 : 503,reason+'，请在 '+delay+' 秒后继续。'),
    {taskPause:'rate-limit',retryAfterSeconds:delay});
}
// end

// Both OpenCode entry points use the same event types. Only the editing process needs text deltas.
export async function writeModelProgressPlugin(plugin, textDeltas) {
  await writeFile(plugin, `
    export const stream = async () => {
      const textParts = new Set();
      const reasoningParts = new Set();
      return { event: async ({event}) => {
        const p = event.properties;
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        // OpenCode may schedule a retry without emitting a CLI error or a step receipt.
        if (event.type === 'session.status' && p.status?.type === 'retry') {
          const {message='',next} = p.status;
          const limited = /\\b429\\b|rate[_ -]?limit|too many requests|限流/i.test(message);
          const retryAfterSeconds = String(message).match(/\\bRetry-After\\s*[:=]?\\s*(\\d+)/i)?.[1];
          process.stdout.write(JSON.stringify({type:'retry',statusCode:limited ? 429 : undefined,
            next,retryAfterSeconds}) + '\\n');
        }
        // end
        if (event.type === 'message.part.updated' && p.part.type === 'text' && !p.part.synthetic && !p.part.ignored) textParts.add(p.part.id);
        if (event.type === 'message.part.updated' && p.part.type === 'reasoning') reasoningParts.add(p.part.id);
        if (event.type === 'message.part.delta' && p.field === 'text' && p.delta?.length && reasoningParts.has(p.partID))
          process.stdout.write('{"type":"kf_reasoning_progress"}\\n');
        if (${textDeltas} && event.type === 'message.part.delta' && p.field === 'text' && textParts.has(p.partID))
          process.stdout.write(JSON.stringify({type:'kf_text_delta',delta:p.delta}) + '\\n');
      }};
    };
  `, {mode:0o600});
}
// end
