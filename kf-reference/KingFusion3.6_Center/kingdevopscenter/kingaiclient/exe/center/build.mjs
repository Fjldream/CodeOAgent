// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { ClientError, projectSources } from '../src/project-store.mjs';
// end
const { buildPreviewDocument } = createRequire(import.meta.url)('./compiler.cjs');
export async function buildCenterClient(root, target) {
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  const bindings = JSON.parse(await readFile(join(root,'bindings.json'),'utf8'));
  const project = JSON.parse(await readFile(join(root,'project.json'),'utf8'));
  const files = projectSources(root, project);
  // end
  const releaseId = target.split(/[\\/]/).at(-2).replace(/^\./,'');
  const snapshot = { appId:project.projectId, name:project.name, releaseId, mode:'kf', point:null, events:[], pointError:'等待读取运行数据。' };
  const result = buildPreviewDocument(files, releaseId, bindings, snapshot);
  if (result.issues.length) throw new ClientError(422, result.issues.map(i => i.file + ':' + i.line + ' ' + i.message).join('\n').slice(0,1200));
  await mkdir(target,{recursive:true});
  await writeFile(join(target,'index.html'),result.html, {mode:0o600});
}
// end
