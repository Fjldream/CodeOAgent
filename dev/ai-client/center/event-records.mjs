// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { atomicJson, readJson } from '../src/project-store.mjs';

export function recentEvents(directory, binding, observed) {
  const signature = [binding.serverId, binding.tagId, binding.tag];
  const name = createHash('sha256').update(JSON.stringify(signature)).digest('hex') + '.json';
  const root = join(directory, 'observed-events');
  const path = join(root, name);
  const previous = existsSync(path) ? readJson(path) : [];
  const merged = new Map(previous.map(event => [event.id,event]));
  for (const event of observed) {
    const known = merged.get(event.id);
    if (!known || event.recovery && (!known.recovery || event.recovery > known.recovery)) merged.set(event.id,event);
  }
  const events = [...merged.values()].sort((a,b) => b.onset.localeCompare(a.onset)).slice(0,30);
  if (JSON.stringify(events) !== JSON.stringify(previous)) {
    mkdirSync(root,{recursive:true,mode:0o700});
    atomicJson(path,events);
  }
  return events;
}
// end
