// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {newId} from './run-store.mjs';
import {createProviderRuns} from './run-providers.mjs';
import {isolatedEvents} from './run-process.mjs';

const entry = fileURLToPath(new URL('./run-sim-worker.mjs',import.meta.url));

// Only service-side tests can pause at a checkpoint or observe the child.
// HTTP input never selects an entry, a profile, an environment or a command.
export function createSimulatedRuns({preview,limits,onStep = ({signal}) => delay(1550,null,{signal}),onSpawn}) {
  async function* simulate(engine,cwd,prompt,session,signal,lifecycle,maxOutputBytes) {
    const sessionId = session || (engine === 'opencode' ? 'ses_' : '')+newId();
    const input = {engine,prompt,sessionId,resumed:!!session};
    const events = isolatedEvents({cwd,entry,input,signal,lifecycle,maxOutputBytes,onSpawn});
    for await (const event of events) {
      yield event;
      if (event.type === 'tool_use' || event.type === 'user') {
        signal.throwIfAborted();
        await onStep({...input,cwd,signal});
      }
    }
  }
  const openCode = {transport:{
    async run({cwd,prompt,sessionId,signal,onEvent,lifecycle,maxOutputBytes}) {
      for await (const event of simulate('opencode',cwd,prompt,sessionId,signal,lifecycle,maxOutputBytes))
        await onEvent(event);
      return {code:0};
    },
  }};
  const workBuddy = {transport:{
    query({prompt,options,lifecycle,maxOutputBytes}) {
      const {cwd,resume,abortController} = options;
      return simulate('workbuddy',cwd,prompt,resume,abortController.signal,lifecycle,maxOutputBytes);
    },
  }};
  return createProviderRuns({openCode,workBuddy,preview,limits},true);
}
// end
