// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
import {compileProblem} from '../../../dev/ai-client/src/run-feedback.mjs';
import {validSourcePath} from '../../../dev/ai-client/src/project-assets.mjs';

// Browser errors can include arbitrary application output. Share only a
// category and a validated source location, never the stack or payload.
function describe(issue,files,startup) {
  const {line,message} = compileProblem(issue);
  const file = typeof issue?.file==='string' && validSourcePath(issue.file) &&
    (!files || Object.hasOwn(files,issue.file)) ? issue.file : '';
  const place = file ? file+(line ? ' 第 '+line+' 行' : '')+'，' : '';
  if (!startup) return place+message;
  const raw = typeof issue?.message==='string' ? issue.message.slice(0,400) : '';
  const category = /does not provide an export|requested module/i.test(raw) ? '模块导入与导出不一致' :
    /is not defined|before initialization|ReferenceError/i.test(raw) ? '引用未定义或尚未初始化' :
    /not a function/i.test(raw) ? '调用了非函数值' :
    /cannot read propert|TypeError/i.test(raw) ? '属性访问或类型错误' :
    /SyntaxError|Unexpected token/i.test(raw) ? '脚本语法错误' : '页面启动或运行异常';
  return place+category+'。';
}

export function createStudioBuildFeedback() {
  let editor;
  function record(files,bindings,issues,startup=false) {
    editor = undefined;
    if (!files || !issues?.length) return;
    const messages = new Set(issues.slice(0,3).map(issue=>describe(issue,files,startup)));
    editor = {files:{...files},bindings:JSON.stringify(bindings),
      text:[startup ? '编辑区预览启动反馈' : '编辑区预览构建反馈',...messages].join('\n')};
  }
  function context(files,bindings,revision,preview) {
    const result = [];
    if (editor && files && Object.keys(editor.files).length===Object.keys(files).length &&
        Object.keys(files).every(path=>files[path]===editor.files[path]) &&
        editor.bindings===JSON.stringify(bindings)) result.push(editor.text);
    if (revision && preview?.revision===revision && preview.startupFeedback)
      result.push('工作稿预览启动反馈\n'+preview.startupFeedback);
    return result.join('\n');
  }
  return {record,context,startup:issue=>describe(issue,null,true)};
}
// end
