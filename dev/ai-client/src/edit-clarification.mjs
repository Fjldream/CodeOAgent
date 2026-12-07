// modified by jinlong.feng at 2026-12-03 智能客户端交互澄清
import {ClientError} from './project-store.mjs';
import {explicitNames, mentionedNames, mentions, pointQuestion} from './point-edit.mjs';

const fold = value => value.trim().normalize('NFC').toLowerCase();
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pointPath = point => point.source+'/'+point.tag;
const same = (left,right) => fold(left)===fold(right);

function scopedTag(message, point) {
  return [pointPath(point), point.source+' 的 '+point.tag, point.source+'的'+point.tag].some(name=>
    mentions(message.replace(/\s*\/\s*/g,'/').replace(/\s*的\s*/g,'的'),name.replace(/\s*的\s*/g,'的')));
}

export function readDecisions(value = []) {
  if (!Array.isArray(value) || value.length>24 || value.some(d=>!d || !['point','choice'].includes(d.kind) ||
      typeof d.key!=='string' || !d.key.trim() || d.key.length>2000 || typeof d.answer!=='string' ||
      !d.answer.trim() || d.answer.length>4000 || typeof d.picked!=='boolean'))
    throw new ClientError(400,'澄清答复无效，请重新选择。');
  return value;
}

function selectPoint(answer, candidates) {
  const text=answer.answer.trim();
  const exact=candidates.filter(p=>same(p.alias,text));
  if (answer.picked || exact.length===1) return exact.length===1 ? exact[0] : null;
  const qualified=candidates.filter(p=>scopedTag(text,p));
  if (qualified.length===1) return qualified[0];
  const bySource=candidates.filter(p=>mentions(text,p.source));
  if (bySource.length===1) return bySource[0];
  const byAlias=candidates.filter(p=>!same(p.alias,p.tag) && mentions(text,p.alias));
  return byAlias.length===1 ? byAlias[0] : null;
}

// Operate only on names mentioned in the customer request. The choices always come from saved bindings.
export function resolveQuestionPoints(message, points, decisions, planned=false) {
  let goal=message;
  const details=[];
  const resolved=[];
  const names=planned ? mentionedNames(message,points) : explicitNames(message,points);
  const requested=new Set([...names,...decisions.filter(d=>d.kind==='point').map(d=>d.key)]);
  for (const point of points.filter(p=>scopedTag(message,p))) {
    resolved.push(point);
    const qualifier = new RegExp(escape(point.source)+'\\s*(?:的|/)\\s*'+escape(point.tag),'giu');
    goal=goal.replace(qualifier,()=>pointPath(point));
  }
  for (const name of requested) {
    const candidates=points.filter(p=>same(p.tag,name));
    if (candidates.length<2) continue;
    const scoped=candidates.filter(p=>scopedTag(message,p));
    if (scoped.length) continue;
    const answer=decisions.findLast(d=>d.kind==='point' && same(d.key,name));
    const namedAlias=candidates.find(p=>same(p.alias,name) && new RegExp(
      '(?:工程变量名|工程别名|变量别名|变量名)\\s*(?:为|是|叫)?\\s*[「“"]?'+escape(name)+'(?![a-z0-9_])','iu').test(message));
    const selected=answer ? selectPoint(answer,candidates) : namedAlias;
    if (!selected) return {question:pointQuestion(name,candidates,!!answer)};
    const tag=selected.tag;
    const pattern=(/^[a-z0-9_]/i.test(tag)?'(?<![a-z0-9_])':'')+escape(tag)+(/[a-z0-9_]$/i.test(tag)?'(?![a-z0-9_])':'');
    goal=goal.replace(new RegExp(pattern,'giu'),()=>pointPath(selected));
    resolved.push(selected);
    details.push('客户指定的工程变量是 '+selected.alias+'（'+pointPath(selected)+'）。');
    if (answer && !answer.picked) details.push('客户对该点的补充：'+answer.answer);
  }
  const other=decisions.filter(d=>d.kind==='choice').map(d=>'助手询问：'+d.key+'\n客户答复：'+d.answer);
  return {goal:[goal,...details,...other].join('\n'),resolved};
}

// modified by jinlong.feng at 2026-12-04 智能客户端按改动范围规划
export function clarificationIssue(question, decisions, documents) {
  const message = question.message.trim();
  const key = message.slice(0,2000);
  if (decisions.some(item => item.kind === 'choice' && same(item.key,key)))
    return '客户已经回答了这个问题。请沿用已有答复继续规划；答复仍有歧义时只问尚未确定的具体差别。';

  const choices = Array.isArray(question.choices) ? question.choices.filter(label => typeof label === 'string' && label.trim()) : [];
  const fileChoices = choices.length && choices.every(label => /^(?:(?:src\/|@\/|\.\.?\/).+|[\w.-]+\.(?:vue|js|css|ts))$/iu.test(label.trim()));
  const approvalChoices = choices.length && choices.every(label => /^(?:确认(?:修改|执行|开始)?|开始(?:修改|执行)?|按计划执行|同意|取消|暂不(?:修改|执行)?|稍后)$/u.test(label.trim()));
  const approvalQuestion = /(?:^|[。！？\n，,])\s*(?:是否|可以|要我|需要我|请确认是否)\s*(?:按(?:照)?(?:上述|以上|这个|该)?(?:方案|计划))?\s*(?:开始|继续|执行修改|进行修改|直接修改)(?:修改|执行|实施|改稿)?[吗么呢？?。！!\s]*$/u.test(message);
  const asksForFile = /(?:哪个|哪份|哪些|哪一个)(?:源码|组件)?文件/u.test(message);
  if (fileChoices || approvalChoices || approvalQuestion || (asksForFile && !choices.length) ||
      ['implementation','approval','confirmation'].includes(question.decisionKind))
    return '当前问题只涉及执行确认或技术实现。请根据工程自行选取文件和实现方式，需求已明确就返回 edit。若选择会改变最终效果，说明具体业务差异。';
  const hasOutcome = ['target','appearance','behavior','data','scope'].includes(question.decisionKind);
  const labels = documents ? plannerQuestion(question,documents).clarification.options.map(option => option.label) : choices;
  const alternatives = new Set(labels.map(fold).filter(label => !['是','否','可以','不可以','yes','no'].includes(label)));
  if (!hasOutcome && alternatives.size < 2)
    return '请核对该问题会改变哪项实际效果。范围明确就直接 edit；仍需客户决定时在 message 说明差别并给出对应的 decisionKind，或列出不同的业务选项。';
}
// end

export function plannerQuestion(raw, documents) {
  const options=[];
  for (const label of Array.isArray(raw.choices)?raw.choices:[]) {
    if (typeof label!=='string' || !label.trim() || label.length>240 || options.some(o=>o.value===label)) continue;
    if (/^src\//.test(label) && !documents.has(label)) continue;
    options.push({label,detail:'',value:label});
    if (options.length===6) break;
  }
  // modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  if (!options.length) {
    const groups = [...documents.values()].flatMap(doc => doc.choiceGroups || []);
    const matches = groups.map(group => [...new Set(group)].filter(label => raw.message.includes(label))).filter(group => group.length >= 2);
    if (matches.length === 1) {
      const named = matches[0].sort((a,b) => raw.message.indexOf(a) - raw.message.indexOf(b));
      for (const label of named.slice(0,6)) options.push({label,detail:'',value:label});
    }
  }
  // end
  return {message:raw.message,clarification:{kind:'choice',key:raw.message.slice(0,2000),options}};
}
// end
