// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
// The editor shares compileProblem with Center and the isolated worker.
// end
import {validSourcePath} from './project-assets.mjs';

// The only free text admitted to the activity channel is a short public
// assistant utterance. Reject the whole block before truncation if unsure.
const sensitive = /(?:\b(?:bearer|basic)\s+\S+|(?:authorization|cookie|password|passwd|api[-_ ]?key|access[-_ ]?key|token|secret|凭据|令牌|密钥|密码)["'\s]*[:=：]|(?:sk-|gh[pousr]_|github_pat_|AKIA|eyJ)[\w.-]{10,}|[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})/i;
const internal = /(?:[a-z]+:\/\/|(?:^|[^\w.])(?:\/(?:home|root|tmp|private|run|var|Users|etc|opt|proc|usr|mnt|srv|dev)\/|[a-z]:[\\/]|~\/)|\.codebuddy|\.workbuddy|kf-studio\/|\$HOME\b|BEGIN [\w ]*PRIVATE KEY)/i;
const protocol = /[<>]|(?:\x60{3}|~{3})|(?:^|\n)\s*(?:[\[{"']|import\s|export\s|const\s|function\s|return\s)|(?:tool_(?:use|input|result|calls?)|function_call|kf_action|DSML|thinking_delta|input_json_delta)\b/i;

export function progressText(value) {
  if (typeof value!=='string' || value.length>4096) return '';
  const text = value.replace(/\r\n?/g,'\n').trim();
  if (!text || /[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(text) ||
      sensitive.test(text) || internal.test(text) || protocol.test(text)) return '';
  const plain = text.replace(/\s+/g,' ');
  return plain.length<=240 ? plain : plain.slice(0,239).replace(/[\ud800-\udbff]$/,'')+'…';
}

// CodeBuddy can split the text and tool call into two assistant envelopes.
// A following tool distinguishes a progress message from the final answer.
// Neither the SDK envelope nor unverified text enters the activity log.
export function createNativeProgress({model,getSession,clean,emit}) {
  let done = false;
  const waiting = [],seen = new Set();
  function flush() {
    if (done) return;
    for (const text of waiting.splice(0)) {
      try { emit({kind:'progress',text}); } catch { /* Optional text cannot cancel a tool. */ }
    }
  }
  function read(row) {
    try {
      if (done || !row || row.isReplay || row.isSynthetic || row.parent_tool_use_id!=null) return;
      const message = row.message;
      if (row.type==='result' || row.type==='error' || row.error || row.is_error ||
          (row.type==='assistant' && message?.model && message.model!==model)) {
        waiting.length=0;
        done=true;
        return;
      }
      if (!row.session_id || row.session_id!==getSession() || row.type!=='assistant' ||
          !message || message.role && message.role!=='assistant' || message.isSynthetic) return;
      if (row.uuid && seen.has(row.uuid)) return;
      if (typeof row.uuid==='string' && row.uuid.length<=128) {
        seen.add(row.uuid);
        if (seen.size>128) seen.delete(seen.values().next().value);
      }
      const content = message.content;
      const blocks = Array.isArray(content) ? content : [];
      const plain = typeof content==='string' ? content :
        blocks.filter(p=>p?.type==='text' && typeof p.text==='string').map(p=>p.text).join('\n');
      if (plain) {
        // Apply the account-specific scrubber to the entire original text
        // before shortening it. Never publish a fragment of a rejected line.
        const text = progressText(plain);
        if (text && clean(plain)===plain.trim() && !waiting.includes(text)) {
          waiting.push(text);
          if (waiting.length>3) waiting.shift();
        }
      }
      if (blocks.some(p=>p?.type==='tool_use') || message.stop_reason==='tool_use') flush();
    } catch { /* Optional messages have no effect on generation. */ }
  }
  return {read,flush};
}

// Diagnostics may contain source excerpts, paths and arbitrary user text.
// Use a finite vocabulary and validated import names in both display and
// tool hints. The explicit inspector retains its existing detailed report.
function reference(message) {
  const name = /^无法解析(?:工程引用|模块)\s+(\S{1,100})$/.exec(message)?.[1];
  if (!name || sensitive.test(name)) return;
  if (/^(?:(?:\.\.?\/){1,8}|@\/|\/src\/)(?:[\p{L}\d_-]+\/){0,6}[\p{L}\d_-]+(?:\.[a-z0-9]+)?$/u.test(name) ||
      /^(?:@[\w.-]+\/)?[\w-]+(?:[./][\w-]+)*$/.test(name)) return name;
}

function summarize(row) {
  const raw = typeof row?.message==='string' ? row.message.slice(0,480).split(/[\r\n]/,1)[0].trim() : '';
  const name = reference(raw);
  if (name) return {name,message:'无法解析工程引用 '+name};
  if (/withDefaults can only be used with type-based defineProps/i.test(raw))
    return {message:'withDefaults 仅适用于类型声明，运行时 defineProps 可直接给属性设置 default。'};
  if (/Element is missing end tag/i.test(raw)) return {message:'模板中缺少结束标签。'};
  if (/Invalid end tag/i.test(raw)) return {message:'模板中有不匹配的结束标签。'};
  if (/Unexpected token|Error parsing JavaScript expression|SyntaxError|Unexpected identifier/i.test(raw))
    return {message:'表达式或脚本语法错误，请检查标点、引号和括号。'};
  if (/already been declared|Duplicate (?:identifier|attribute|key)/i.test(raw))
    return {message:'存在重复的声明或属性。'};
  if (/Single file component can contain only one/i.test(raw))
    return {message:'组件存在重复的顶层区块。'};
  if (raw==='预览超时。' || raw==='预览执行失败。') return {message:raw};
  return {message:'编译未通过，可查看预览诊断。'};
}

export function compileProblem(row) {
  const {message} = summarize(row);
  return {line:Number.isSafeInteger(row?.line) && row.line>0 ? row.line : 0,message};
}

function suggestion(name,file,files) {
  if (!name) return '';
  if (name==='vue-router' || name.startsWith('vue-router/'))
    return '当前运行环境没有 vue-router，可沿用工程导航或用 Vue 响应式状态切换页面。';
  if (name.startsWith('echarts/')) return '内置图表入口为 echarts。';
  if (!/^(?:\.|@\/|\/src\/)/.test(name)) return '请核对运行环境内置模块。';
  if (!file) return '';
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  // Both source paths are validated, normalized project-relative names.
  const basename = name.split('/').at(-1);
  const candidates = Object.keys(files).filter(path=>validSourcePath(path) &&
    [basename,basename+'.js',basename+'.vue'].includes(path.split('/').at(-1)));
  if (candidates.length!==1) return '请核对文件位置或是否仍待创建。';
  const parent = file.split('/').slice(0,-1), target = candidates[0].split('/');
  let common = 0;
  while (common<parent.length && parent[common]===target[common]) common++;
  const relative = '../'.repeat(parent.length-common)+target.slice(common).join('/');
  // end
  return '同名文件的相对路径为 '+(relative.startsWith('.') ? relative : './'+relative)+'。';
}

// One observer per SDK invocation. The serial checkpoint queue already
// validates each receipt. Never reuse a failed preview on a later version.
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
export function createCompileFeedback({initialPrompt,initialFiles} = {}) {
  // end
  let current,lastSent;
  const reported = new Set();
  function observe(build) {
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    const first = !current;
    // end
    current = build;
    if (build.status==='compiled' || build.status==='idle') {
      reported.clear();
      lastSent=undefined;
    }
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    // Only the initial session ACK can match a hint already sent. If the
    // compiler finished later or the prompt was full, keep the hook active.
    if (first && initialPrompt && initialFiles) take(build.revision,initialFiles,initialPrompt);
    // end
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  function take(revision,files,offered) {
    // end
    if (current?.revision!==revision || revision===lastSent || current.status!=='failed' || !current.issues?.length)
      return '';
    const fresh = new Map(),present = new Set();
    for (const row of current.issues) {
      const file = typeof row?.file==='string' && validSourcePath(row.file) && Object.hasOwn(files,row.file) ? row.file : '';
      const {message,name} = summarize(row);
      const line = Number.isSafeInteger(row?.line) && row.line>0 ? row.line : 0;
      const hint = suggestion(name,file,files);
      const place = file && (file+(line ? ' 第 '+line+' 行' : ''));
      const key = name ? JSON.stringify([name,hint]) : JSON.stringify([file,line,message]);
      present.add(key);
      if (!reported.has(key) && !fresh.has(key) && fresh.size<3)
        fresh.set(key,(place ? place+'，' : '')+message+(hint ? ' '+hint : ''));
    }
    for (const key of reported) if (!present.has(key)) reported.delete(key);
    if (!fresh.size) return '';
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    const text = ['KF 编译反馈（工作稿 '+revision.slice(0,8)+'，仅供参考）',
      ...fresh.values(),'中间稿可能还有文件待创建。可按需修正，用 inspect_preview 查看最新结果。'].join('\n');
    if (offered && !offered.includes('\n\n'+text)) return '';
    lastSent=revision;
    for (const key of fresh.keys()) reported.add(key);
    return text;
    // end
  }
  return {observe,take};
}
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
// The caller's prompt and dispatch digest are immutable. Leave room in the
// Studio transport's existing 4 KiB envelope for binding and session fields.
export function studioDispatchPrompt({prompt,revision,sourceContext},build,files) {
  let extra = '';
  function append(text) {
    if (!text || typeof text!=='string') return;
    const next = extra+'\n\n'+text;
    if (Buffer.byteLength(prompt)+Buffer.byteLength(next)<=64000 &&
        Buffer.byteLength(JSON.stringify(next))<=2560) extra = next;
  }
  if (build?.status==='failed' && build.revision===revision && Array.isArray(build.issues)) {
    const feedback = createCompileFeedback();
    feedback.observe({...build,issues:build.issues.slice(0,12)});
    append(feedback.take(revision,files));
  }
  append(sourceContext);
  return prompt+extra;
}
// end
// end
