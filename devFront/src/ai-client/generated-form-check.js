// modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
import { parse, babelParse } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

function formIssues(source, file, hasFormComponent) {
  const issues = [];
  const { descriptor } = parse(source, { filename:file });
  if (hasFormComponent && file !== 'src/KfLocalForm.vue') {
    for (const script of [descriptor.scriptSetup, descriptor.script].filter(Boolean)) {
      let imports;
      try { imports = babelParse(script.content,{sourceType:'module',plugins:['typescript','jsx']}).program.body; }
      catch { continue; } // Syntax errors are reported by the regular preview compiler.
      for (const node of imports) {
        if (node.type === 'ImportDeclaration' && /(?:^|\/)local-form(?:\.js)?$/.test(node.source.value)) {
          issues.push({signature:'direct-local-form',line:script.loc.start.line + node.loc.start.line - 1});
        }
      }
    }
  }
  function visit(parent, insideForm) {
    for (const node of parent?.children || []) {
      if (node.type !== 1) continue;
      const tag = node.tagType === 0 ? node.tag.toLowerCase() : '';
      const attr = key => node.props.find(p => p.name === key || (p.name === 'bind' && p.arg?.content === key));
      const form = tag === 'form';
      const type = attr('type');
      const literalType = type?.value?.content ?? type?.exp?.content?.match(/^['"]([a-z]+)['"]$/i)?.[1];
      const buttonType = literalType?.toLowerCase();
      const submitHandler = form && node.props.some(p => p.name.toLowerCase() === 'onsubmit' ||
        (p.name === 'on' && p.arg?.content?.toLowerCase() === 'submit'));
      if (submitHandler || ((insideForm || attr('form')) &&
          ((tag === 'button' && !['button','reset'].includes(buttonType)) ||
           (tag === 'input' && ['submit','image'].includes(buttonType))))) {
        const signature = JSON.stringify([tag, ...node.props.map(p => p.loc.source)]);
        issues.push({ signature, line:node.loc.start.line });
      }
      visit(node, insideForm || form);
    }
  }
  visit(descriptor.template?.ast, false);
  return issues;
}

// modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
export function newFormIssue(edits, original) {
  const hasFormComponent = Object.hasOwn(original,'src/KfLocalForm.vue');
  for (const [file, source] of Object.entries(edits)) {
    if (!file.endsWith('.vue') || typeof source !== 'string' || source === original[file]) continue;
    const known = new Map();
    for (const {signature} of original[file] ? formIssues(original[file],file,hasFormComponent) : []) {
      known.set(signature, (known.get(signature) || 0) + 1);
    }
    for (const {signature,line} of formIssues(source,file,hasFormComponent)) {
      // modified by jinlong.feng at 2026-12-11 智能客户端按问题续修
      if (!known.get(signature)) return {file,line,signature,message:'新表单没有使用工程支持的本地保存方式。' +
        (hasFormComponent ? '把字段和按钮文字传给工程提供的 KfLocalForm 组件，由组件处理保存和取消。' :
          '本地保存使用 type="button" 和 @click，取消恢复最近保存的独立副本。')};
      // end
      known.set(signature, known.get(signature) - 1);
    }
  }
}

function submissionMessage(reply, original) {
  if (!reply.file || typeof reply.source !== 'string') return;
  const issue = newFormIssue({...reply.updated,...reply.files,[reply.file]:reply.source}, original);
  if (issue) return issue.file + ' 第 ' + issue.line + ' 行：' + issue.message;
}

export async function requestVueEdit(request, payload, original, deferWorkspace = false) {
  let reply = await request(payload);
  if (deferWorkspace && reply.workspaceResult) return reply;
  const feedback = submissionMessage(reply, original);
  if (!feedback) return reply;
  reply = await request({ ...payload, history:[...payload.history.slice(-5), { role:'assistant', text:feedback }] });
  const remaining = submissionMessage(reply, original);
  if (!reply.file || remaining) throw Error((remaining || feedback) + ' 表单未通过本地保存检查，工程草稿已保留。');
  return reply;
}
// end
// end
