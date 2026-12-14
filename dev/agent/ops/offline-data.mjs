// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import {createHash} from 'node:crypto';
import {closeSync,copyFileSync,lstatSync,mkdirSync,openSync,readFileSync,readSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,basename,join,resolve,sep} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';

const excluded = new Set(['drain','service-status.json','service-status.json.next','service-lock.sqlite',
  'service-lock.sqlite-journal','service-lock.sqlite-wal','service-lock.sqlite-shm']);
function digest(file) {
  const fd=openSync(file,'r');
  try {
    const hash=createHash('sha256');
    const bytes=Buffer.alloc(65536);
    let n;
    while ((n=readSync(fd,bytes))>0) hash.update(bytes.subarray(0,n));
    return hash.digest('hex');
  } finally {closeSync(fd);}
}
function check(home) {
  const database = new DatabaseSync(join(home,'assistant.sqlite'),{readOnly:true});
  try {
    if (database.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('助手库完整性检查失败');
    if (database.prepare("SELECT count(*) AS active FROM runs WHERE status='active'").get().active)
      throw Error('请先恢复或结束未完成轮次');
  } finally {database.close();}
}

export function offlineData(mode,source,destination) {
  if (!['backup','restore'].includes(mode) || !source || !destination)
    throw Error('用法为 offline-data.mjs backup|restore 来源 新目录');
  const backup = mode==='backup';
  const from=realpathSync(source);
  const to=join(realpathSync(dirname(resolve(destination))),basename(resolve(destination)));
  if (from===to || to.startsWith(from+sep)) throw Error('目标目录不能位于来源内');
  const home=backup?from:join(from,'data');
  const out=backup?join(to,'data'):to;
  if (!lstatSync(home).isDirectory() || !lstatSync(join(home,'assistant.sqlite')).isFile()) throw Error('非助手数据目录');
  let lock;
  try {
    if (backup) {
      const file=join(home,'service-lock.sqlite');
      if (!lstatSync(file).isFile()) throw Error('缺少服务锁');
      lock=new DatabaseSync(file);
      lock.exec('BEGIN EXCLUSIVE');
      check(home);
    }
    const receipt=backup ? undefined : JSON.parse(readFileSync(join(from,'checksums.json'),'utf8'));
    const list=[];
    function enumerate(path,relative) {
      for (const name of readdirSync(path).sort()) {
        if (!relative && excluded.has(name)) continue;
        if (/[\x00-\x1f\\]/.test(name)) throw Error('备份条目名无效');
        const file=join(path,name), stats=lstatSync(file);
        const key=relative?relative+'/'+name:name;
        if (stats.isDirectory()) {
          list.push([key,null]);
          enumerate(file,key);
        } else if (stats.isFile()) list.push([key,digest(file)]);
        else throw Error('数据目录含链接或特殊文件，停止备份或恢复');
      }
    }
    enumerate(home,'');
    if (!backup && JSON.stringify(receipt)!==JSON.stringify(list)) throw Error('备份清单不匹配');
    mkdirSync(to,{mode:0o700});
    if (backup) mkdirSync(out,{mode:0o700});
    for(const [path,hash] of list) {
      const next = join(out,path);
      if (hash===null) mkdirSync(next,{mode:0o700});
      else {
        copyFileSync(join(home,path),next);
        if (digest(next)!==hash) throw Error('复制期间数据发生变化，不能启用该目录');
      }
    }
    check(out);
    if (backup) writeFileSync(join(to,'checksums.json'),JSON.stringify(list)+'\n',{flag:'wx',mode:0o600});
    return {verified:true,entries:list.length};
  } finally {lock?.close();}
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(offlineData(...process.argv.slice(2)));
// end
