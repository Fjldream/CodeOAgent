// modified by jinlong.feng at 2026-12-16 智能客户端长任务上下文与交互提问
// Only recover an unambiguous numbered list. Keep the original key for
// matching the saved question and attaching the user's answer to its wording.
function numberedOptions(text) {
  const labels=[...text.matchAll(/(?:^|[\s:：;；。?？,，])\s*(?:[（(](\d{1,2})[)）]|(\d{1,2})(?:[)）、．]|\.(?!\d)))\s*/gu)];
  if (labels.length<2 || labels.length>6 ||
      labels.some((match,index)=>Number(match[1] || match[2])!==index+1)) return;
  const title=text.slice(0,labels[0].index).trim().replace(/[：:]$/u,'');
  if (!title || !/选择|选项|方案|哪|确认|决定|是否|如何|[?？]|choose|which|select/iu.test(title)) return;
  const values=labels.map((match,index)=>text.slice(match.index+match[0].length,labels[index+1]?.index)
    .trim().replace(/[;；。]$/u,'').trim());
  if (values.some(value=>!value || value.length>240) || new Set(values).size!==values.length) return;
  return {title,options:values.map(value=>({label:value,value}))};
}

export function normalizeStudioQuestion(question) {
  // Older workbench turns stored the server question id but omitted fromDialogue.
  if (!(question?.fromDialogue || question?.id) || !['choice','confirm'].includes(question.mode) || question.operation) return question;
  const parsed=numberedOptions(question.title || question.key || '');
  const options=question.options?.length ? question.options : parsed?.options;
  if (!options?.length) return question;
  const matches=parsed?.options.length===options.length &&
    options.every((item,index)=>item.label===parsed.options[index].label);
  return {...question,mode:'choice',options,...(matches && {title:parsed.title})};
}
// end
