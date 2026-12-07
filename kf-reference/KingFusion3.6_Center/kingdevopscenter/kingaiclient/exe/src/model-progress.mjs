// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
import { writeFile } from 'node:fs/promises';

// Both OpenCode entry points use the same event types. Only the editing process needs text deltas.
export async function writeModelProgressPlugin(plugin, textDeltas) {
  await writeFile(plugin, `
    export const stream = async () => {
      const textParts = new Set();
      const reasoningParts = new Set();
      return { event: async ({event}) => {
        const p = event.properties;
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
