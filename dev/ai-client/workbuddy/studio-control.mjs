// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
import {createHash} from 'node:crypto';
import {accountModels} from './protocol.mjs';

// The worker supplies a trusted, isolated transport. There is no default import
// or fallback to the installed CLI. Never iterate a Query or submit user data.
export function createStudioIdentityCheck(openClient, network) {
  if (typeof openClient !== 'function') throw TypeError('缺少隔离的 WorkBuddy 控制通道。');
  return async function inspect(signal) {
    const abortController = new AbortController();
    let cancel;
    const cancelled = new Promise(resolve => { cancel = resolve; });
    const stop = () => {
      abortController.abort();
      cancel();
    };
    async function read(pending) {
      const value = await Promise.race([pending, cancelled]);
      signal.throwIfAborted();
      return value;
    }
    signal.throwIfAborted();
    signal.addEventListener('abort', stop, {once:true});
    let channel, egress;
    try {
      if (network) {
        const {startWorkBuddyEgress} = await import('./egress.mjs');
        egress = await startWorkBuddyEgress({...network, signal});
      }
      signal.throwIfAborted();
      channel = await openClient({
        options:{abortController, tools:[], allowedTools:[], settingSources:[], mcpServers:{},
          ...(egress && {env:egress.env}),
          strictMcpConfig:true, permissionMode:'dontAsk', persistSession:false, stderr:() => {}},
      });
      const {client, close} = channel;
      if (typeof close !== 'function') throw Error('failed');
      signal.throwIfAborted();
      await read(client.connect());
      const {userId} = await read(client.accountInfo());
      if (!(typeof userId === 'string' && userId.trim()) && !(Number.isSafeInteger(userId) && userId > 0))
        throw Error('login');
      const models = accountModels(await read(client.supportedModels()));
      return {subject:createHash('sha256').update(String(userId)).digest('hex'), models};
    } finally {
      // SDK 0.3.313 return() only sends interrupt. The isolated transport must
      // confirm that the child is gone before the slot can be reused.
      try {
        await egress?.close();
        await Promise.race([channel?.client?.return(), cancelled]);
      } finally {
        signal.removeEventListener('abort', stop);
        if (channel) {
          let confirmed = false;
          try { confirmed = await channel.close() === true; }
          catch { /* A lost acknowledgement must keep the worker reserved. */ }
          if (!confirmed) throw Error('cleanup');
        }
      }
    }
  };
}
// end
