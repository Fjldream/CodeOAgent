// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import {directories} from './studio-draft-status.js';
import {validSourcePath} from '../../../dev/ai-client/src/project-assets.mjs';

const unique = () => [...crypto.getRandomValues(new Uint32Array(4))].map(n=>n.toString(16).padStart(8,'0')).join('');
const pathsOf = (a,b) => new Set([...Object.keys(a),...Object.keys(b)]);

// Keep the original values for a three-way merge, including deletions and new binary resources.
// Never copy the user session, prompts or untouched project data into a recovery record.
export function draftChanges(base, next) {
  const changes = [];
  for (const path of pathsOf(base.files,next.files)) {
    if (base.files[path] !== next.files[path]) changes.push({path,before:base.files[path],after:next.files[path]});
  }
  for (const path of ['bindings','folders']) {
    if (base[path] !== next[path]) changes.push({path,before:base[path],after:next[path]});
  }
  return changes;
}

export function replayChanges(base, changes) {
  const files = {...base.files};
  let {bindings,folders} = base;
  const conflicts = [];
  for (const {path,before,after} of changes) {
    if (!['bindings','folders'].includes(path) && !validSourcePath(path)) throw Error('恢复点中的文件路径无效。');
    const current = path==='bindings' ? bindings : path==='folders' ? folders : base.files[path];
    if (current===after) continue;
    if (path==='folders') {
      // Only change directories added/removed locally. A remote file under a removed
      // directory must not disappear when we later submit the complete tree.
      const original = new Set(before.split('\n')), desired = new Set(after.split('\n'));
      const result = new Set(folders.split('\n'));
      for (const dir of original) if (!desired.has(dir)) result.delete(dir);
      for (const dir of desired) if (!original.has(dir)) result.add(dir);
      folders = [...result].sort().join('\n');
      continue;
    }
    if (current!==before) conflicts.push(path);
    if (path==='bindings') bindings = after;
    else if (after===undefined) delete files[path];
    else files[path] = after;
  }
  const names = new Set();
  const normalized = directories(files,folders.split('\n')).sort();
  for (const path of [...Object.keys(files), ...normalized]) {
    const key = path.normalize('NFC').toLowerCase();
    if (names.has(key)) conflicts.push(path);
    names.add(key);
  }
  return {draft:{files,bindings,folders:normalized.join('\n')},conflicts};
}

let opening;
function database() {
  if (opening) return opening;
  opening = new Promise((resolve,reject)=>{
    const request = indexedDB.open('kf-studio-recovery',1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('points',{keyPath:['scope','id']});
      request.result.createObjectStore('changes');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('恢复数据库被占用。'));
  }).catch(error=>{ opening = undefined; throw error; });
  return opening;
}

export function localDrafts(tenant,user,project) {
  // A fresh writer per document, even for duplicated tabs and after a crash.
  const scope = JSON.stringify([tenant,user,project]), id = unique();
  const key = entry => [scope,entry.id];
  const range = entry => IDBKeyRange.bound([...key(entry),''],[...key(entry),'\uffff']);
  const previous = new Map();
  let lastStamp;
  async function access(write, operation) {
    if (tenant==null || tenant==='' || user==null || user==='' || !project) throw Error('缺少恢复所需的账号或工程信息。');
    const db = await database();
    return new Promise((resolve,reject)=>{
      const tx = db.transaction(['points','changes'],write?'readwrite':'readonly',write?{durability:'strict'}:undefined);
      const points = tx.objectStore('points'), changes = tx.objectStore('changes');
      let result, failure;
      const fail = error => { failure=error; tx.abort(); };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || tx.error || Error('本地存储不可用。'));
      try { operation(points,changes,value=>{result=value;},fail); } catch (error) { fail(error); }
    });
  }
  function remove(points,changes,entry) {
    changes.delete(range(entry));
    points.delete(key(entry));
  }
  return {
    list:()=>access(false,(points,changes,done)=>{
      const request = points.getAll(IDBKeyRange.bound([scope,''],[scope,'\uffff']));
      request.onsuccess = () => done(request.result.filter(point=>point.id!==id).sort((a,b)=>b.time-a.time));
    }),
    read:entry=>access(false,(points,changes,done,fail)=>{
      const point = points.get(key(entry)), data = changes.getAll(range(entry));
      data.onsuccess = () => {
        if (point.result?.stamp!==entry.stamp || data.result.length!==entry.count)
          return fail(Error('恢复点已变化，请重新查看。'));
        done(data.result);
      };
    }),
    discard:entry=>access(true,(points,changes,done,fail)=>{
      const point = points.get(key(entry));
      point.onsuccess = () => {
        if (point.result?.stamp!==entry.stamp) return fail(Error('恢复点已更新，未删除。'));
        remove(points,changes,entry);
      };
    }),
    async store(revision,delta,consume) {
      const entry = {scope,id,revision,time:Date.now(),stamp:unique(),count:delta.length};
      // Metadata and changed values share one durable transaction. Reuse unchanged image
      // rows on keystrokes. A rolled-back transaction must leave the last complete point.
      await access(true,(points,changes,done,fail)=>{
        const old = points.get(key(entry));
        old.onsuccess = () => {
          try {
            if (!delta.length) remove(points,changes,entry);
            else {
              const reuse = old.result && old.result.stamp===lastStamp;
              if (!reuse) changes.delete(range(entry));
              else for (const path of previous.keys()) {
                if (!delta.some(item=>item.path===path)) changes.delete([...key(entry),path]);
              }
              for (const item of delta) {
                const saved = reuse && previous.get(item.path);
                if (!saved || saved.before!==item.before || saved.after!==item.after)
                  changes.put(item,[...key(entry),item.path]);
              }
              points.put(entry);
              if (consume && consume.id!==id) {
                const source = points.get(key(consume));
                source.onsuccess = () => {
                  if (source.result?.stamp===consume.stamp) remove(points,changes,consume);
                };
              }
            }
          } catch (error) { fail(error); }
        };
      });
      previous.clear();
      for (const item of delta) previous.set(item.path,item);
      lastStamp = entry.stamp;
      return entry;
    },
  };
}
// end
