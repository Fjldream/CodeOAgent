// modified by jinlong.feng at 2026-12-14 智能客户端连续对话历史上下文复用
// This function runs in the isolated OpenCode plugin. Keep it self-contained.
// Project the request only: never change OpenCode's session or the KF checkpoint.
export function dialogueHistory(messages) {
  if (!Array.isArray(messages)) return messages;
  const turns = [];
  for (const [index, message] of messages.entries()) {
    if (!Array.isArray(message?.parts)) return messages;
    if (message.info?.role === 'user') {
      const part = message.parts.find(p => p.type === 'text' && !p.synthetic && !p.ignored);
      if (!part) return messages;
      let data;
      try { data = JSON.parse(part.text); } catch { return messages; }
      if (typeof data?.userMessage !== 'string' || typeof data.file !== 'string' ||
          !Array.isArray(data.recentWorkbenchHistory) ||
          !data.recentWorkbenchHistory.every(row => typeof row?.text === 'string')) return messages;
      turns.push({index, part, data, replies: []});
    } else if (message.info?.role === 'assistant' && turns.length) {
      turns.at(-1).replies.push(message);
    } else return messages;
  }
  if (turns.length < 2) return messages;

  // The workbench includes its summary and the two most recent exchanges.
  // Only omit exact role/text matches in the corresponding previous turn.
  // A different delivery receipt, follow-up requirement or failure must survive.
  const current = turns.at(-1);
  const snapshots = new Map();
  const seen = new Set();
  let hasSummary = false;
  for (let index = turns.length - 1; index >= 0; index--) {
    const turn = turns[index];
    const history = turn.data.recentWorkbenchHistory;
    const keep = history.slice();
    let cursor = history.length - 1;
    for (let i = index - 1; i >= 0 && cursor >= 1; i--, cursor -= 2) {
      const previous = turns[i];
      const answer = history[cursor], user = history[cursor - 1];
      if (answer?.role !== 'assistant' || user?.role !== 'user' ||
          user.text !== previous.data.userMessage) break;
      const reply = previous.replies.flatMap(m => m.parts)
        .filter(p => p.type === 'text' && !p.synthetic && !p.ignored).map(p => p.text).join('\n');
      if (reply && reply === answer.text) keep.splice(cursor - 1, 2);
    }
    // Older imported exchanges can be the only record after a model/session
    // change. Retain unmatched pairs once and the latest rolling summary.
    const remaining = [];
    for (let i = 0; i < keep.length; i++) {
      const item = keep[i];
      if (item?.role === 'assistant' && item.text?.startsWith('当前话题摘要。')) {
        if (!hasSummary) remaining.push(item);
        hasSummary = true;
      } else if (item?.role === 'user' && keep[i + 1]?.role === 'assistant') {
        const answer = keep[++i];
        const key = JSON.stringify([item.text, answer.text]);
        if (!seen.has(key)) remaining.push(item, answer);
        seen.add(key);
      } else remaining.push(item);
    }
    snapshots.set(turn, remaining);
  }

  const result = [];
  const imageTurn = turns.findLast(t => messages[t.index].parts.some(p => p.type === 'file'));
  for (const turn of turns) {
    const {index, part, data, replies} = turn;
    const {file, selection, userMessage, priorGoal, previousQuestion, sceneContext} = data;
    const history = snapshots.get(turn);
    const payload = turn === current ? {...data, recentWorkbenchHistory:history} : {
      file, selection:selection || undefined, userMessage, priorGoal, previousQuestion,
      selected:sceneContext?.selected, modelPath:sceneContext?.modelPath,
      ...(history.length && {recentWorkbenchHistory:history})
    };
    const parts = messages[index].parts.flatMap(p => {
      if (p === part) return [{...p, text:JSON.stringify(payload)}];
      if (turn !== current && turn !== imageTurn && (p.type === 'file' || p.synthetic)) return [];
      return [p];
    });
    result.push({...messages[index], parts});
    if (turn === current) {
      // Keep the complete active tool exchange, including interleaved reasoning.
      result.push(...replies);
      break;
    }
    for (const reply of replies) {
      const kept = reply.parts.filter(p =>
        (p.type === 'text' && !p.ignored && !p.synthetic && p.text?.trim()) ||
        (p.type === 'tool' && ['studio_ask_user','studio_edit_draft'].includes(p.tool) &&
          ['completed','error'].includes(p.state?.status)));
      if (kept.length) result.push({...reply, parts:kept});
    }
  }
  return result;
}

// Bound the first look at a large file. The returned range is the range actually
// read. Explicit re-reads and all edit/repair readers keep their full limits.
export function dialogueReadOptions(source, args) {
  const {limit, reread, query} = args;
  if (reread || source.length <= 12000 || !Number.isSafeInteger(limit) || limit > 12000) return args;
  const window = query ? 2400 : 3200;
  return limit > window ? {...args, limit:window} : args;
}
// end
