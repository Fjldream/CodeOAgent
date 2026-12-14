// modified by jinlong.feng at 2026-12-11 智能客户端执行中补充
// The CLI accepts one prompt per invocation. Drain the superseded invocation before
// starting its replacement. The outer signal always belongs to the user's Stop button.
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
export async function runSteerableRound({goal, supplements = [], signal, setSender, onReceipt, onRestart, execute}) {
  let requirements = [...supplements], current;
  function amendedGoal(items) {
    return items.length ? goal + '\n\n用户随后补充（如与前文冲突，以最新要求为准）：\n' + items.join('\n') : goal;
  }
// end
  const superseded = new DOMException('本轮收到补充要求', 'EditSuperseded');
  function accept(text) {
    signal.throwIfAborted();
    const next = [...requirements, text.trim()];
    if (!next.at(-1)) return false;
    // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    if (amendedGoal(next).length > 8000) throw Error('本轮需求和补充合计超过 8000 字，请缩短补充内容。');
    requirements = next;
    onReceipt(text.trim(), next);
    // end
    current.abort(superseded);
    return true;
  }
  try {
    for (;;) {
      signal.throwIfAborted();
      current = new AbortController();
      // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      const generation = requirements.length - supplements.length;
      // end
      const attemptSignal = AbortSignal.any([signal, current.signal]);
      setSender(accept);
      try {
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        await execute({signal:attemptSignal, goal:amendedGoal(requirements), supplements:requirements, generation});
        // end
        attemptSignal.throwIfAborted();
        return;
      } catch (error) {
        signal.throwIfAborted();
        if (!current.signal.aborted || error.name === 'CancellationUnconfirmed') throw error;
        onRestart();
      }
    }
  } finally { setSender(null); }
}
// end
