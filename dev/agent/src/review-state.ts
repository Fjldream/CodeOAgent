// modified by jinlong.feng at 2026-12-13 开发助手稍后处理持久化
import type { Store } from './store.ts';
import { HttpError, identifier, missing, type Context } from './shared.ts';

type Review = { owner: string; chat: string; runId: string };

// Recheck the same dependencies and runtime permissions as the conversation history.
// Candidate descriptions and device addresses are always rebuilt from the current board.
export async function readableReview(
  store: Store, owner: string, chatId: unknown, id: unknown,
  permitted: (row: any) => Promise<boolean>, entry?: Context, plan?: string,
): Promise<Review> {
  const chat = identifier(chatId);
  const runId = identifier(id);
  const row = store.run(owner, runId);
  if (row.chat !== chat || (plan !== undefined && row.plan !== plan)) throw missing();
  const original = JSON.parse(String(row.context));
  if (entry && (entry.kind !== original.kind || entry.projectId !== original.projectId)) throw missing();
  if (row.status !== 'done') throw new HttpError(409, '只能处理已完成回复中的候选项。');
  if (!(await permitted(row))) throw missing();
  return {owner, chat, runId};
}

export function chatReviews(store: Store, chat: string) {
  const rows = store.db.prepare(
    'SELECT r.id, s.state FROM runs r JOIN review_states s ON r.id=s.run WHERE r.chat=?',
  ).all(chat);
  return new Map(rows.map(row => [String(row.id), String(row.state)]));
}

// Called inside the same transaction as the focus change or follow-up insertion.
// A late save from another browser must never reopen a confirmed choice.
export function saveReviewState(store: Store, review: Review, state: 'deferred' | 'resolved') {
  const {owner, chat, runId} = review;
  const row = store.run(owner, runId);
  if (row.chat !== chat || row.status !== 'done') throw missing();
  const write = store.db.prepare(`
    INSERT INTO review_states(run, state) VALUES(?, ?)
    ON CONFLICT(run) DO UPDATE SET state=excluded.state WHERE review_states.state='deferred'
  `).run(runId, state);
  if (!write.changes && state === 'resolved')
    throw new HttpError(409, '此项已在其他页面确认，请重新读取对话。');
  return {runId, reviewState: write.changes ? state : 'resolved'};
}

export function startReviewedTurn(store: Store, review: Review | undefined, start: () => boolean) {
  if (!review) return start();
  return store.transaction(() => {
    const created = start();
    if (created) saveReviewState(store, review, 'resolved');
    return created;
  });
}
// end
