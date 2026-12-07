// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
// Historical source belongs to the transcript. The edit pipeline supplies current files or selection.
function prose(text, limit) {
  const clean = (text || '').replace(/(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\1|$)/g, '〔代码略〕')
    .split('\n').filter(line => !/^\s*(?:<\/?[\w-]+[\s>]|(?:import |export |const |function )|[{};]\s*$)/.test(line))
    .join(' ').replace(/\s+/g, ' ').trim();
  return clean.length <= limit ? clean : clean.slice(0, limit - 1) + '…';
}

export function summarizeRound(previous, question, answer) {
  const requirement = prose(question, 230);
  const goal = previous?.goal || requirement;
  const outcome = answer.status === 'completed' ? prose(answer.text, 170) : '本轮未完成';
  const files = (answer.changedFiles || []).slice(0, 4).join('、');
  const entry = [requirement, outcome, files && '当时应用到草稿：' + files].filter(Boolean).join(' → ');
  const constraints = [...(previous?.constraints || [])];
  for (const sentence of requirement.split(/[。！？\n]/)) {
    if (/(?:保留|必须|始终|禁止|不要|不能|只能|别改|仅允许)/.test(sentence) && !constraints.includes(sentence)) constraints.push(sentence);
  }
  return {goal, constraints:constraints.slice(-4), notes:[...new Set([...(previous?.notes || []).filter(note => note !== entry), entry])].slice(-4)};
}

export function topicContext(turns, topicId) {
  const current = turns.filter(turn => turn.topicId === topicId && turn.role !== 'topic');
  const answers = current.filter(turn => turn.role === 'assistant');
  const preceding = answers.at(-3)?.summary;
  const history = [];
  if (preceding) history.push({role:'assistant',text:prose('当前话题摘要。最初要求：' + preceding.goal +
    (preceding.constraints?.length ? '。用户约束：' + preceding.constraints.join('；') : '') +
    '。较早的要求与处理记录：' + preceding.notes.join('；'), 1500)});
  const recent = new Set(answers.slice(-2).map(turn => turn.roundId));
  for (const turn of current) {
    if (!recent.has(turn.roundId)) continue;
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    const reply = turn.status === 'completed' ? turn.text : '上一轮未完成。';
    const content = prose(turn.role === 'assistant' ? [turn.editAnnouncement,reply].filter(Boolean).join('\n') : turn.text,1100);
    // end
    if (content) history.push({role:turn.role,text:content});
  }
  return {history, previous:answers.at(-1)?.summary};
}
// end
