// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Assemble a fresh distribution in staging. An existing different library requires a fresh
// staging location, so a failed build cannot overwrite a deployed service or leave mixed files.
const source = fileURLToPath(new URL('..',import.meta.url));
const input = process.argv[2];
if (!input) throw Error('用法: node dev/ai-client/runtime/prepare.mjs <暂存的 kingaiclient/exe>');
const target = resolve(input);
if (basename(target) !== 'exe' || basename(dirname(target)) !== 'kingaiclient') throw Error('目标须为 kingaiclient/exe。');
const files = [
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  'src/login-appearance.mjs',
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  'src/login-page.mjs','src/login-compiler.mjs',
  // end
  // end
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  'runtime/login-fold.jpg',
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  'src/point-stream.mjs','center/point-stream.js','src/glb-model.mjs',
  'runtime/gateway-reader.mjs','src/report-host.mjs',
// end
  // modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
  'src/terminal-inbox.mjs',
  // end
  'src/runtime-files.mjs',
  'src/industrial-queries.mjs',
  'src/public-operation.mjs','center/kf-request.mjs',
// end
  'src/multi-source-data.mjs',
  // end
  'runtime/data.mjs','runtime/host.mjs','runtime/index.html','runtime/native-identity.mjs','runtime/runtime.js','runtime/start.mjs',
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
  // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
  'src/setpoint-access.mjs','src/alarm-source.mjs',
  // end
  'center/alarm-history.mjs','center/history.mjs','center/history-bridge.js',
// end
  'src/http.mjs','src/native-data.mjs','src/project-store.mjs','src/project-assets.mjs',
];
const entry = join(source,'runtime/entry.cjs');
mkdirSync(target,{recursive:true});
const entryTarget = join(target,'index.js');
if (existsSync(entryTarget) && !readFileSync(entry).equals(readFileSync(entryTarget))) throw Error('暂存目录包含其他启动入口。');
const library = join(target,'lib');
if (existsSync(library)) {
  if (!files.every(file=>existsSync(join(library,file)) && readFileSync(join(library,file)).equals(readFileSync(join(source,file))))) {
    throw Error('暂存目录已有其他版本，请使用新目录生成本批文件。');
  }
} else {
  const staging = mkdtempSync(join(target,'.kf-runtime-'));
  try {
    for (const file of files) {
      mkdirSync(dirname(join(staging,file)),{recursive:true});
      copyFileSync(join(source,file),join(staging,file));
    }
    renameSync(staging,library);
  } finally { rmSync(staging,{recursive:true,force:true}); }
}
if (!existsSync(entryTarget)) copyFileSync(entry,entryTarget);
console.log('已组装 KF 智能客户端运行宿主，共 '+(files.length+1)+' 个文件。');
// end
