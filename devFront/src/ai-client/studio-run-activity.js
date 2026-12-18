// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {validSourcePath} from '../../../dev/ai-client/src/project-assets.mjs';

const labels = {
  // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
  progress:'WorkBuddy 更新了进度',
  // end
  dispatch:'已提交开发请求',session:'已连接开发会话',search:'查找工程文件',
  read:'读取',edit:'开始编辑',write:'开始写入',create:'已新建',update:'已修改',delete:'已删除',
  build:'已提交编译',compiled:'编译通过',mounted:'预览启动成功',verified:'交互检查通过',
  'compile-error':'编译发现问题','runtime-error':'预览启动失败','verification-error':'交互检查未通过',
};
const tools = {
  read_project:'查阅 KF 接口说明',find_points:'查询授权点表',edit_draft:'核对变量绑定',
  ask_user:'提交待确认问题',inspect_preview:'查看预览检查结果',
};

export function describeActivity(row) {
  const label = row.tool ? tools[row.tool] : labels[row.kind];
  return label+(row.kind==='tool-error' ? '未成功' : '');
}

// modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
// Recheck stored records too. A progress message is plain display text,
// never Markdown, source code to execute, or part of the assistant reply.
function displayText(value,limit) {
  if (typeof value!=='string' || value.length>limit*2 || [...value].length>limit ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)) return '';
  return value.trim();
}

function diagnostic(row) {
  const feedback = {};
  if (Number.isSafeInteger(row.count) && row.count>0) feedback.count = row.count;
  const message = displayText(row.issue?.message,180);
  if (message && !/[\r\n\u2028\u2029]/u.test(message) &&
      Number.isSafeInteger(row.issue.line) && row.issue.line>=0)
    feedback.issue = {line:row.issue.line,message};
  return feedback;
}

export function compileFeedback(row) {
  const location = [row.file,row.issue?.line && '第 '+row.issue.line+' 行'].filter(Boolean).join(' ');
  const detail = [location,row.issue?.message].filter(Boolean).join('，');
  return '编译发现'+(row.count ? ' '+row.count+' 个' : '')+'问题。'+detail;
}

function operationSummary(row) {
  const name = row.file && '「'+row.file.split('/').at(-1)+'」';
  switch (row.kind) {
    case 'dispatch': return '开发请求已提交，等待 WorkBuddy 响应。';
    case 'session': return '已连接到 WorkBuddy 开发会话。';
    case 'search': return 'WorkBuddy 开始查找工程文件。';
    case 'read': return 'WorkBuddy 开始查看'+name+'。';
    case 'edit': return 'WorkBuddy 开始编辑'+name+'。';
    case 'write': return 'WorkBuddy 开始写入'+name+'。';
    case 'create': return '工作稿里已新增'+name+'。';
    case 'update': return name+'的修改已写入工作稿。';
    case 'delete': return '已从工作稿中删除'+name+'。';
    case 'build': return '工作稿已提交编译，等待结果。';
    case 'compiled': return '最新工作稿已通过编译。';
    case 'mounted': return '预览页面已启动。';
    case 'verified': return '交互检查已通过。';
    case 'tool': return 'WorkBuddy 已请求'+tools[row.tool]+'。';
    case 'runtime-error': return '预览启动失败，请查看检查结果。';
    case 'verification-error': return '交互检查未通过，请查看检查结果。';
    case 'tool-error': return tools[row.tool]+'时遇到了问题。';
    default: return '';
  }
}

// Keep the latest public message across file operations. An error is a
// separate observation from KF, superseded by the next compiler result.
export function activitySummary(rows,live) {
  const compile = rows.findLast(row=>row.kind==='compiled' || row.kind==='compile-error');
  const problem = compile?.kind==='compile-error' ? compile : null;
  const message = live && rows.findLast(row=>row.kind==='progress');
  const latest = rows.at(-1);
  return {problem,source:message ? 'WorkBuddy' : 'KF 进度',sentAt:message ? message.at : null,
    text:message ? message.text : live && latest ? operationSummary(latest) : ''};
}
// end

// Keep a compact, display-only record on the owning turn. Do not put tool
// parameters, file contents or raw diagnostics into conversation history.
export function activityForTurn(run) {
  if (!Array.isArray(run.activity)) return [];
  const rows = [];
  for (const row of run.activity.slice(-128)) {
    if (!Number.isSafeInteger(row?.id) || row.id<1 || !Number.isSafeInteger(row.at) ||
        row.at<0 || row.at>8640000000000000 || row.id<=(rows.at(-1)?.id || 0)) continue;
    const {id,at,kind,tool,file} = row;
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    if (kind==='progress') {
      const text = displayText(row.text,240);
      if (text) rows.push({id,at,kind,text});
      continue;
    }
    // end
    if (kind==='tool' || kind==='tool-error') {
      if (typeof tool==='string' && Object.hasOwn(tools,tool)) rows.push({id,at,kind,tool});
    } else if (typeof kind==='string' && Object.hasOwn(labels,kind)) {
      const named = typeof file==='string' && file.length<=180 && validSourcePath(file);
      if (!named && ['read','write','edit','create','update','delete'].includes(kind)) continue;
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      rows.push({id,at,kind,...(named && {file}),...(kind==='compile-error' && diagnostic(row))});
      // end
    }
  }
  return rows;
}

export function activityAge(milliseconds) {
  const seconds = Math.max(0,Math.floor(milliseconds/1000));
  if (seconds<2) return '刚刚';
  if (seconds<60) return seconds+' 秒前';
  return Math.floor(seconds/60)+' 分 '+seconds%60+' 秒前';
}
// end
