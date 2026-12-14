// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ClientError } from './project-store.mjs';

const worker = fileURLToPath(new URL('./project-conversation.py', import.meta.url));
const idPattern = /^\d{13}-[a-f0-9]{32}$/;
const validId = value => typeof value === 'string' && idPattern.test(value);
function check(condition) {
  if (!condition) throw new ClientError(400, '对话记录格式无效。');
}
const string = (value, max) => typeof value === 'string' && value.length <= max;
const list = (value, max, validate) => Array.isArray(value) && value.length <= max && value.every(validate);

function validate(record) {
  check(validId(record.id));
  if (record.kind === 'topic') {
    check(record.topicId === record.id);
    return;
  }
  // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  if (record.reference !== undefined) {
    const image = record.reference;
    check(image && typeof image.id === 'string' && /^[a-f0-9]{64}$/.test(image.id) &&
      string(image.name,150) && image.name.trim() &&
      [image.width,image.height].every(size => Number.isInteger(size) && size > 0 && size <= 4096) &&
      string(image.thumbnail,100000) && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image.thumbnail) &&
      Object.keys(image).every(key => ['id','name','width','height','thumbnail'].includes(key)));
  }
  // end
  const answer = record.answer;
  check(record.kind === 'round' && (record.topicId === 'initial' || validId(record.topicId)) &&
    string(record.question, 100000) && record.question.trim() && answer?.role === 'assistant' &&
    // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
    ['active','waiting','completed','failed','interrupted'].includes(answer.status) &&
    // end
    string(answer.text, 2000000) && typeof answer.created === 'string' && Number.isFinite(Date.parse(answer.created)) &&
    (answer.status === 'active' || Number.isFinite(answer.completedAt)) &&
    (!answer.file || string(answer.file, 500)) &&
    (!answer.blocks || list(answer.blocks, 128, block => string(block?.code, 2000000) && string(block.file, 500))) &&
    list(answer.steps, 512, step => step && string(step.label, 2000) && string(step.detail, 16000) && Number.isFinite(step.startedAt)) &&
    (!answer.changedFiles || list(answer.changedFiles, 128, file => string(file, 500))) &&
    (!answer.summary || (string(answer.summary.goal, 1000) &&
      (!answer.summary.constraints || list(answer.summary.constraints, 4, item => string(item, 250))) && list(answer.summary.notes, 8, note => string(note, 4000)))));
}

export function projectConversation(directory, userId) {
  if (typeof userId !== 'string' || !userId) throw new ClientError(401, '缺少用户身份。');
  const account = createHash('sha256').update(userId).digest('hex');
  async function query(request) {
    const child = spawn(process.platform === 'win32' ? 'python' : 'python3', ['-I', '-X', 'utf8', worker, directory],
      {stdio:['pipe', 'pipe', 'pipe'], windowsHide:true});
    const chunks = [];
    child.stdout.on('data', chunk => chunks.push(chunk));
    child.stderr.resume();
    const result = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.stdin.once('error', reject);
      child.once('close', code => {
        if (code !== 0) return reject(new ClientError(503, '工程对话库暂时无法访问，请重试。'));
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch (error) { reject(error); }
      });
    });
    child.stdin.end(JSON.stringify({...request, account}));
    const response = await result;
    if (response.conflict) throw new ClientError(409, '对话记录已存在。');
    return response;
  }
  return {
    put(record) {
      validate(record);
      return query({operation:'put', record});
    },
    page(before) {
      if (before) check(validId(before));
      return query({operation:'page', before});
    },
  };
}
// end
