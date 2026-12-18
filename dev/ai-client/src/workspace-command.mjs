// modified by jinlong.feng at 2026-12-17 智能客户端Agent执行架构重构
export const copyReadFields={
  diagnostics:{type:'boolean',description:'true 查询当前工作版诊断，offset、limit 分页。limit 默认 4，最多 32。首项含可编辑的连续原文区块。'}
};
export const copyEditFields={
// modified by jinlong.feng at 2026-12-17 智能客户端修复上下文与断点续修
  rangeId:{type:'string',description:'当前诊断 target 或 read_project 返回的连续原文区块编号。与 file、newText 一起提交，替换整个区块，保留无需改动的内容。'},
// end
  rewrite:{type:'boolean',description:'明确重写未完整读取的文件时为 true，必须同时提供当前 version。'},
  undoOperationId:{type:'string',description:'单独提交上一次尚未登记的工作稿操作编号进行撤销。'}
};
export const copyPrompt=[
// modified by jinlong.feng at 2026-12-17 智能客户端修复上下文与断点续修
// modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
  '优先用最新 target 的 rangeId 和 source，缺少原文或编号过期才定向读取。写入只使改动文件的旧编号失效。撤销、绑定变更或恢复会话后重新取号。files 可按文件各提交一个区块，冲突时整批不写。',
// end
// end
  '用 edit_draft 提交 file、rangeId、newText 替换一个区块。无需复制旧文。冲突时核对 target 的原文，替换整个区块，勿重复原请求。',
  'applied 表示工作稿已写入，no_change 表示无变化，incomplete 仅保存了未收齐的片段。存在暂存时按 nextPart 续传，或先用 discardPartial 明确放弃。',
// modified by jinlong.feng at 2026-12-17 智能客户端修复上下文与断点续修
  '语法、依赖可分步修复。按最新回执继续，缺少诊断时才调用 read_project 的 diagnostics:true。静态检查通过后再提交试跑。'
// end
].join('\n');

// The KF Node 18 host does not expose String.prototype.isWellFormed.
// In Unicode mode a valid pair is a single non-surrogate code point.
const text=value=>typeof value==='string' && !/[\uD800-\uDFFF]/u.test(value);
const object=value=>value && typeof value==='object' && !Array.isArray(value);
const only=(row,keys)=>Object.keys(row).every(key=>keys.includes(key));
const problem=(args,path,hint)=>({file:typeof args?.file==='string'?args.file:undefined,path,hint});

function checkWrite(row,prefix,standalone) {
  if (!object(row) || !text(row.file) || !row.file)
    return problem(row,prefix+'file','请提供有效业务文件路径。');
  if (row.version!==undefined && (!text(row.version) || !row.version))
    return problem(row,prefix+'version','版本应为此文件最近一次回执给出的字符串。');
  if (row.rewrite!==undefined && (row.rewrite!==true || !row.version ||
      row.source===undefined && row.part!==1))
    return problem(row,prefix+'rewrite','重写仅可用于完整源码或首段，并提供当前 version。');
  if (row.rangeId!==undefined) {
    // modified by jinlong.feng at 2026-12-17 智能客户端运行态页面开发与执行精简
    if (!only(row,['summary','file','version','rangeId','newText']) ||
    // end
        !text(row.rangeId) || !row.rangeId || !text(row.newText))
      return problem(row,prefix+'rangeId',copyEditFields.rangeId.description);
    return;
  }
  if (row.edits!==undefined) {
    if (!standalone || !Array.isArray(row.edits))
      return problem(row,prefix+'edits','多处修改请单独提交 edits 数组。');
    for (const [i,edit] of row.edits.entries()) {
      if (!text(edit?.oldText) || !edit.oldText.trim() || !text(edit.newText))
        return problem(row,prefix+'edits['+i+']','每项提供非空唯一 oldText 及 newText 字符串。');
    }
    return;
  }
  if (row.discardPartial!==undefined || row.part!==undefined || row.chunk!==undefined) {
    if (row.chunk!==undefined && !text(row.chunk)) return problem(row,prefix+'chunk','分段正文须为完整的字符串。');
    return;
  }
  if (row.source!==undefined) {
    if (!text(row.source) || row.oldText!==undefined || row.newText!==undefined)
      return problem(row,prefix+'source','完整源码须为字符串，不得与局部替换混用。');
  } else if (!text(row.oldText) || !row.oldText || !text(row.newText))
    return problem(row,prefix+'oldText','请提交 file、rangeId 和 newText，或唯一 oldText 与 newText。');
}

export function copyCommandIssue(row) {
  if (!object(row)) return problem(row,'arguments','工具参数须为对象。');
  if (row.undoOperationId!==undefined) {
    if (!only(row,['summary','undoOperationId']) || !text(row.undoOperationId) || !row.undoOperationId)
      return problem(row,'undoOperationId',copyEditFields.undoOperationId.description);
    return;
  }
  if (Array.isArray(row.files)) {
    for (const [i,item] of row.files.entries()) {
      const issue=checkWrite(item,'files['+i+'].',false);
      if (issue) return issue;
    }
    return;
  }
  if (['rangeId','oldText','newText','edits','rewrite','source','file','chunk','part'].some(key=>Object.hasOwn(row,key)))
    return checkWrite(row,'',true);
}
// end
