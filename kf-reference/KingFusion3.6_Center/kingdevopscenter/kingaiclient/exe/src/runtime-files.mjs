// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {atomicJson,ClientError,readJson} from './project-store.mjs';

// The store is private to one user of one host. Virtual names never become OS paths.
function fileName(value, rootAllowed = false) {
  if (rootAllowed && value === '') return '';
  if (typeof value !== 'string' || value.length > 240 || value.split('/').length > 6 ||
      value.split('/').some(part=>!/^[\p{L}\p{N}_][\p{L}\p{N} _().-]{0,79}$/u.test(part)))
    throw new ClientError(400,'请使用工程文件夹内的相对文件名。');
  return value.normalize('NFC');
}

export function runtimeFiles(root,userId,args) {
  if (!root || userId == null || !String(userId)) throw new ClientError(403,'需要已登录的工程账号。');
  if (!args || typeof args !== 'object') throw new ClientError(400,'文件参数无效。');
  const subject = createHash('sha256').update(String(userId)).digest('hex');
  const folder = join(root,'user-files');
  const storePath = join(folder,subject+'.json');
  const entries = new Map(existsSync(storePath) ? readJson(storePath) : []);
  const path = fileName(args.path, args.action === 'list');
  const entry = entries.get(path);
  const info = ([path,{type,version,bytes}]) => ({path,type,version,bytes});
  const parent = name => name.split('/').slice(0,-1).join('/');
  const requireFolder = name => {
    if (name && entries.get(name)?.type !== 'folder') throw new ClientError(404,'目标文件夹不存在。');
  };
  const subtree = name => [...entries].filter(([key])=>key === name || key.startsWith(name+'/'));
  if (args.action === 'list') {
    requireFolder(path);
    return [...entries].filter(([key])=>parent(key) === path).map(info)
      .sort((a,b)=>a.path.localeCompare(b.path,'zh-CN'));
  }
  if (args.action === 'stat') return entry ? info([path,entry]) : null;
  if (args.action === 'download') {
    if (entry?.type !== 'file') throw new ClientError(404,'找不到这个文本文件。');
    const leaf=path.split('/').pop();
    const filename=/\.(txt|csv|json|log)$/i.test(leaf) ? leaf : leaf+'.txt';
    return {filename,base64:Buffer.from(entry.text,'utf8').toString('base64')};
  }
  if (args.action === 'read') {
    if (entry?.type !== 'file') throw new ClientError(404,'找不到这个文件。');
    return {...info([path,entry]),text:entry.text};
  }
  requireFolder(parent(path));
  if (args.action === 'write' || args.action === 'mkdir') {
    if (args.action === 'mkdir' && entry) throw new ClientError(409,'该名称已经存在。');
    if (entry && (entry.type !== 'file' || args.version !== entry.version) || !entry && args.version != null)
      throw new ClientError(409,'文件版本已变化，请重新读取。');
    const version = randomUUID();
    if (args.action === 'write') {
      if (typeof args.text !== 'string' || Buffer.byteLength(args.text) > 24*1024) throw new ClientError(413,'每个文本文件最多 24 KiB。');
      entries.set(path,{type:'file',text:args.text,bytes:Buffer.byteLength(args.text),version});
    } else entries.set(path,{type:'folder',bytes:0,version});
  } else if (['copy','move','remove'].includes(args.action)) {
    if (!entry) throw new ClientError(404,'找不到所选文件或文件夹。');
    if (entry.version !== args.version) throw new ClientError(409,'文件版本已变化，请重新读取。');
    const children = subtree(path);
    if (args.action === 'remove') {
      if (children.length > 1) throw new ClientError(409,'请先清空文件夹。');
      entries.delete(path);
    } else {
      const dest = fileName(args.to);
      requireFolder(parent(dest));
      if (entries.has(dest) || dest.startsWith(path+'/')) throw new ClientError(409,'目标位置冲突。');
      for (const [key,value] of children) {
        const target = fileName(dest+key.slice(path.length));
        entries.set(target,{...value,version:randomUUID()});
        if (args.action === 'move') entries.delete(key);
      }
    }
  } else throw new ClientError(400,'未知的文件操作。');
  if (entries.size > 128 || [...entries.values()].reduce((total,row)=>total+row.bytes,0) > 1024*1024)
    throw new ClientError(413,'个人工程文件容量已满。');
  mkdirSync(folder,{recursive:true,mode:0o700});
  atomicJson(storePath,[...entries]);
  const result = args.action === 'move' || args.action === 'copy' ? fileName(args.to) : path;
  return entries.has(result) ? info([result,entries.get(result)]) : {removed:true};
}
// end
