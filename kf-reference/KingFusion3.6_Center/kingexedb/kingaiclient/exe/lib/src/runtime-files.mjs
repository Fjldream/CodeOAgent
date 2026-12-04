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

const fileTypes={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf',
  csv:'text/csv',json:'application/json',txt:'text/plain',log:'text/plain',mp3:'audio/mpeg',wav:'audio/wav'};
function binaryFile(name,encoded) {
  const ext=name.split('.').pop().toLowerCase(), mime=fileTypes[ext];
  if (!Object.hasOwn(fileTypes,ext) || typeof encoded!=='string' || encoded.length>350000)
    throw new ClientError(400,'请选择支持的文件格式，单文件最多 256 KiB。');
  const bytes=Buffer.from(encoded,'base64');
  if (bytes.length>256*1024 || bytes.toString('base64')!==encoded) throw new ClientError(400,'文件大小或编码无效。');
  const signature=bytes.subarray(0,12);
  const recognized={
    png:signature.subarray(0,8).toString('hex')==='89504e470d0a1a0a',
    jpg:signature.subarray(0,3).toString('hex')==='ffd8ff',jpeg:signature.subarray(0,3).toString('hex')==='ffd8ff',
    gif:['GIF87a','GIF89a'].includes(signature.subarray(0,6).toString()),
    webp:signature.toString('ascii',0,4)==='RIFF' && signature.toString('ascii',8,12)==='WEBP',
    pdf:signature.toString('ascii',0,5)==='%PDF-',
    wav:signature.toString('ascii',0,4)==='RIFF' && signature.toString('ascii',8,12)==='WAVE',
    mp3:signature.toString('ascii',0,3)==='ID3' || signature[0]===0xff && (signature[1]&0xe0)===0xe0,
  };
  if (ext==='xlsx' || ext==='docx') recognized[ext]=signature.subarray(0,4).toString('hex')==='504b0304';
  if (Object.hasOwn(recognized,ext) && !recognized[ext]) throw new ClientError(400,'文件内容与扩展名不一致。');
  return {mime,base64:encoded,bytes:bytes.length};
}
export function runtimeFiles(root,userId,args) {
  if (!root || userId == null || !String(userId)) throw new ClientError(403,'需要已登录的工程账号。');
  if (!args || typeof args !== 'object') throw new ClientError(400,'文件参数无效。');
  const subject = createHash('sha256').update(String(userId)).digest('hex');
  const folder = join(root,'user-files');
  const storePath = join(folder,subject+'.json');
  const entries = new Map(existsSync(storePath) ? readJson(storePath) : []);
  const path = fileName(args.path, ['list','find'].includes(args.action));
  const entry = entries.get(path);
  const info = ([path,{type,version,bytes}]) => ({path,type,version,bytes});
  const parent = name => name.split('/').slice(0,-1).join('/');
  const requireFolder = name => {
    if (name && entries.get(name)?.type !== 'folder') throw new ClientError(404,'目标文件夹不存在。');
  };
  const subtree = name => [...entries].filter(([key])=>key === name || key.startsWith(name+'/'));
  if (args.action === 'find') {
    requireFolder(path);
    if (typeof args.name!=='string' || !args.name.trim() || args.name.length>80) throw new ClientError(400,'请输入文件名或关键词。');
    return [...entries].filter(([key])=>(!path || key.startsWith(path+'/')) && key.split('/').pop().includes(args.name)).map(info);
  }
  if (args.action === 'list') {
    requireFolder(path);
    return [...entries].filter(([key])=>parent(key) === path).map(info)
      .sort((a,b)=>a.path.localeCompare(b.path,'zh-CN'));
  }
  if (args.action === 'stat') return entry ? info([path,entry]) : null;
  if (args.action === 'download' || args.action === 'blob') {
    if (entry?.type !== 'file') throw new ClientError(404,'找不到这个文本文件。');
    const leaf=path.split('/').pop();
    if (entry.base64!==undefined) return {filename:leaf,base64:entry.base64,mime:entry.mime};
    const filename=/\.(txt|csv|json|log)$/i.test(leaf) ? leaf : leaf+'.txt';
    return {filename,base64:Buffer.from(entry.text,'utf8').toString('base64'),mime:'text/plain;charset=utf-8'};
  }
  if (args.action === 'read') {
    if (entry?.type !== 'file') throw new ClientError(404,'找不到这个文件。');
    if (entry.base64!==undefined) throw new ClientError(409,'请用 readBlob 读取上传的文件。');
    return {...info([path,entry]),text:entry.text};
  }
  requireFolder(parent(path));
  if (['write','upload','mkdir'].includes(args.action)) {
    if (args.action === 'mkdir' && entry) throw new ClientError(409,'该名称已经存在。');
    if (entry && (entry.type !== 'file' || args.version !== entry.version) || !entry && args.version != null)
      throw new ClientError(409,'文件版本已变化，请重新读取。');
    const version = randomUUID();
    if (args.action === 'write') {
      if (typeof args.text !== 'string' || Buffer.byteLength(args.text) > 24*1024) throw new ClientError(413,'每个文本文件最多 24 KiB。');
      entries.set(path,{type:'file',text:args.text,bytes:Buffer.byteLength(args.text),version});
    } else if (args.action==='upload') {
      entries.set(path,{type:'file',version,...binaryFile(path,args.base64)});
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
