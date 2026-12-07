// modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
import {createHash} from 'node:crypto';

// Only receipts are persisted with the native session. The caller always supplies
// the authorized draft or candidate text for this turn, including unsaved edits.
export function studioSourceReads(previous = []) {
  const receipts = new Map();
  if (Array.isArray(previous)) {
    for (const row of previous.slice(-96)) {
      if (!Array.isArray(row)) continue;
      const [key, ranges] = row;
      if (typeof key === 'string' && Array.isArray(ranges) && ranges.length <= 32 &&
          ranges.every((range, i) => Array.isArray(range) && range.length === 2 &&
            range.every(Number.isSafeInteger) && range[0] >= 0 && range[0] < range[1] &&
            (i === 0 || ranges[i-1][1] < range[0]))) receipts.set(key, ranges);
    }
  }
  function read(file, source, {offset = 0, limit = 2000, query, reread = false}) {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 12000)
      throw Error('请提供有效的源码位置和读取长度（1–12000 字符）。');
    if (query !== undefined && (typeof query !== 'string' || !query.length || query.length > 200))
      throw Error('请输入 1–200 字的定位文字。');
    const version = createHash('sha256').update(source).digest('hex').slice(0, 24);
    const key = file + '@' + version;
    const meta = {file, version, length:source.length};
    const match = query === undefined ? offset : source.indexOf(query, offset);
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
    // If the complete file fits in the initial read, include it even on a search miss.
    const wholeFile = offset === 0 && source.length <= Math.min(2000, limit);
    if (match < 0) {
      if (!wholeFile) return {...meta, found:false};
      meta.found = false;
    } else if (query !== undefined) {
      meta.matchOffset = match;
    }
    let start = wholeFile ? 0 : Math.min(source.length, Math.max(offset, match - Math.floor(limit / 4)));
// end
    let end = Math.min(source.length, start + limit);
    const ranges = receipts.get(key) || [];
    if (!reread) {
      for (const [from, to] of ranges) {
        if (from <= start && start < to) {
          if (end <= to && to <= source.length)
            return {...meta, alreadyRead:true, offset:start, end:to, nextOffset:to < source.length ? to : null};
          if (to > source.length) continue;
          start = to;
        } else if (start < from && from < end) {
          end = from;
          break;
        }
      }
    }
    if (end > start) {
      const merged = [];
      for (const [from, to] of [...ranges, [start, end]].sort((a, b) => a[0] - b[0])) {
        const last = merged.at(-1);
        if (last && last[1] >= from) last[1] = Math.max(last[1], to);
        else merged.push([from, to]);
      }
      receipts.delete(key);
      receipts.set(key, merged.slice(-32));
      if (receipts.size > 96) receipts.delete(receipts.keys().next().value);
    }
    return {...meta, offset:start, end, nextOffset:end < source.length ? end : null, source:source.slice(start, end)};
  }
  return {read, snapshot:() => [...receipts]};
}
// end
