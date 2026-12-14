// modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ClientError} from './project-store.mjs';

const processing = new Set();
const conflict = text => new ClientError(409, text);

export function makeStudioQuestion({kind, question, choices = [], operation}) {
  if (!['choice', 'confirm', 'permission'].includes(kind) || (kind === 'permission' && operation !== 'edit_draft') || typeof question !== 'string' ||
      !question.trim() || question.length > 2000 || !Array.isArray(choices) || choices.length > 6 ||
      choices.some(label => typeof label !== 'string' || !label.trim() || label.length > 240)) {
    throw new ClientError(400, '请给出一个明确的问题和最多六个选项。');
  }
  const options = kind !== 'choice' ? [] : [...new Set(choices.map(value => value.trim()))]
    .map(value => ({label:value, value}));
  return {message:question.trim(), clarification:{kind:'choice', key:question.trim(), options, mode:kind, fromDialogue:true, ...(kind === 'permission' && {operation})}};
}

// The question belongs to one authorized project/user/topic. Its checkpoint never goes to the browser.
export async function runQuestionTurn(directory, input, files, run) {
  if (processing.has(directory)) throw conflict('当前话题正在处理答复。');
  processing.add(directory);
  const path = join(directory, 'pending-question.json');
  async function store(value) {
    await mkdir(directory, {recursive:true, mode:0o700});
    const temporary = path + '.' + randomUUID();
    await writeFile(temporary, JSON.stringify(value), {mode:0o600});
    await rename(temporary, path);
  }
  try {
    let state;
    try { state = JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const response = input.conversation.response;
    const scope = () => createHash('sha256').update(JSON.stringify([
      input.revision, input.file, input.selection, input.range, Object.entries(files).sort(([a],[b])=>a.localeCompare(b))
    ])).digest('hex');
    if (response) {
      if (!state?.question || state.question.id !== response.id) throw conflict('这个问题已处理，请查看最新对话。');
      if (response.action === 'stop' || (response.action === 'deny' && state.question.mode === 'permission')) {
        await store({});
        return {message:response.action === 'deny' ? '已拒绝，本次操作已取消。' : '已停止本次任务。', dialogueReply:true};
      }
      if (state.scope !== scope()) throw conflict('草稿或选区已变化，请停止旧任务后按当前页面重新提出要求。');
      if ((state.question.mode === 'permission' ? response.action !== 'allow' : !['answer','start'].includes(response.action)) || (response.action === 'start' && state.question.mode !== 'confirm'))
        throw new ClientError(400,'答复与当前问题不匹配。');
    } else if (state?.question) {
      return {message:state.message, clarification:state.question, dialogueReply:true};
    }
    const result = await run(response && state);
    if (result.clarification) {
      const {continuation, ...reply} = result;
      const clarification = {...reply.clarification, id:randomUUID(), title:reply.message,
        mode:reply.clarification.mode || 'choice'};
      await store({question:clarification, message:reply.message, scope:scope(), continuation});
      return {...reply, clarification};
    }
    if (response) await store({});
    return result;
  } finally {
    processing.delete(directory);
  }
}
// end
