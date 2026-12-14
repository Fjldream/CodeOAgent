// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
import type { Store } from './store.ts';
import { HttpError, identifier } from './shared.ts';

type CanRead = (row: any) => Promise<boolean>;
const pageSize = 24;

export async function pendingByChat(store: Store, owner: string, canRead: CanRead) {
  const rows = store.db.prepare(`
    SELECT r.chat,r.context,r.dependencies
    FROM review_states s JOIN runs r ON r.id=s.run
    JOIN visible_chats c ON c.id=r.chat JOIN plans p ON p.id=c.plan
    WHERE p.owner=? AND s.state='deferred' AND r.status='done'
  `).all(owner);
  const counts = new Map<string, number>();
  await Promise.all(rows.map(async row => {
    if (!await canRead(row)) return;
    const chat = String(row.chat);
    counts.set(chat, (counts.get(chat) ?? 0) + 1);
  }));
  return counts;
}

// Keep evidence, original configuration, and hidden turns out of search responses.
// Only the cursor of a readable result is returned. Check permissions on every page.
export async function searchHistory(store: Store, owner: string, canRead: CanRead, input: any) {
  const query = typeof input?.query === 'string' ? input.query.trim() : '';
  const pendingOnly = input?.pendingOnly === true;
  if ((!pendingOnly && !query) || query.length > 120 || query.includes('\0'))
    throw new HttpError(400, '请输入 1 至 120 个字符的搜索内容。');
  const cursor = input?.before === undefined ? undefined : identifier(input.before);
  let boundary = Number.MAX_SAFE_INTEGER;
  if (cursor) {
    const position = store.db.prepare(`
      SELECT r.rowid AS position FROM runs r JOIN visible_chats c ON c.id=r.chat
      JOIN plans p ON p.id=c.plan WHERE p.owner=? AND r.id=?
    `).get(owner, cursor);
    if (!position) throw new HttpError(409, '对话记录已变化，请重新搜索。');
    boundary = Number(position.position);
  }

  // Use literal substring matching so punctuation in point addresses is searchable.
  const batch = store.db.prepare(`
    SELECT r.rowid AS position,r.id,r.chat,c.plan,r.context,r.dependencies,r.created,
      s.state='deferred' AS pending,
      instr(lower(r.question),lower($term)) AS questionHit,
      instr(lower(r.answer),lower($term)) AS answerHit,
      substr(r.question,max(1,instr(lower(r.question),lower($term))-26),180) AS questionText,
      substr(r.answer,max(1,instr(lower(r.answer),lower($term))-26),180) AS answerText
    FROM runs r JOIN visible_chats c ON c.id=r.chat JOIN plans p ON p.id=c.plan
    LEFT JOIN review_states s ON s.run=r.id
    WHERE p.owner=$owner AND r.rowid<$boundary
      AND ($pending=0 OR (s.state='deferred' AND r.status='done'))
      AND (questionHit>0 OR answerHit>0)
    ORDER BY r.rowid DESC LIMIT 48
  `);
  const results = [];
  while (true) {
    const rows = batch.all({$term:query, $owner:owner, $boundary:boundary, $pending:Number(pendingOnly)});
    const visible = await Promise.all(rows.map(row => canRead(row)));
    for (const [index, row] of rows.entries()) {
      if (!visible[index]) continue;
      if (results.length === pageSize) return {results, before:results.at(-1)!.runId};
      const answer = !row.questionHit || (!query && !row.questionText);
      const text = String(answer ? row.answerText : row.questionText);
      const offset = Number(answer ? row.answerHit : row.questionHit);
      results.push({
        planId:row.plan, chatId:row.chat, runId:row.id, pending:!!row.pending, created:row.created,
        source:answer ? '回答' : '提问',
        excerpt:(offset > 27 ? '…' : '') + text.replace(/\s+/gu, ' ').trim() + (text.length >= 180 ? '…' : ''),
      });
    }
    if (rows.length < 48) return {results};
    boundary = Number(rows.at(-1)!.position);
  }
}
// end
