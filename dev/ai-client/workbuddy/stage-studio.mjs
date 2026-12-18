// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
// Stage the account worker separately. No SDK installation, credentials,
// activation, systemd changes or writable per-user state belong in this tree.
import {copyFile, mkdir, readFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const source = fileURLToPath(new URL('../',import.meta.url));
const modules = {
  src:['glb-model','login-appearance','login-compiler','login-page','project-assets','project-store',
    // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
    'run-feedback',
    // end
    'run-engine','run-store','run-workbuddy','run-workspace','runtime-capabilities','task-owner'],
  workbuddy:['protocol','request','session','studio-run','studio-sdk','studio-slot','worker'],
};
if (process.argv.length !== 3 || !process.argv[2])
  throw Error('请指定一个尚未创建的账号工作进程暂存目录。');
const destination = resolve(process.argv[2]);
await mkdir(destination,{mode:0o755});
for (const [directory,names] of Object.entries(modules)) {
  await mkdir(join(destination,directory),{mode:0o755});
  for (const name of names) {
    const file = directory+'/'+name+'.mjs';
    const target = join(destination,file);
    await copyFile(join(source,file),target,constants.COPYFILE_EXCL);
    const digest = createHash('sha256').update(await readFile(target)).digest('hex');
    console.log(digest+'  '+file);
  }
}
// end
