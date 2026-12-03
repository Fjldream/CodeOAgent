// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {cp,mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {fileHashes} from '../src/project-store.mjs';

const require = createRequire(import.meta.url);
// modified by jinlong.feng at 2026-12-03 智能客户端开发态与运行态源码同步
const helper = require('../../../kf-reference/KingFusion3.6_Node/kingopsproxy/exe/kingopsagent/exe/lib/services/deploy/aiClient.js');
// end
const source = fileURLToPath(new URL('../src',import.meta.url));

test('原生节点从文件服务按实例和版本部署，坏包和并发版本冲突保留原版，回退恢复绑定', async t => {
  const directory = await mkdtemp(join(tmpdir(),'kf-native-node-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const host = join(directory,'kingexedb/kingaiclient/exe');
  const releases = join(directory,'published');
  const original = '1'.repeat(32), updated = '2'.repeat(32), broken = '3'.repeat(32);
  const app = {tenantId:'9',projectType:7,projectId:'project-A',appId:'instance-A',appName:'NativeTest',port:12678};
  await mkdir(host,{recursive:true});
  await writeFile(join(host,'index.js'),'');
  await cp(source,join(host,'lib/src'),{recursive:true});
  for (const version of [original,updated,broken]) {
    const base=join(releases,version,'project/release');
    await mkdir(join(base,'site'),{recursive:true});
    await writeFile(join(base,'site/index.html'),version);
    await writeFile(join(base,'bindings.json'),JSON.stringify({variable:'test',point:version.slice(0,1)}));
    await writeFile(join(base,'project.json'),JSON.stringify({projectId:app.projectId}));
    await writeFile(join(releases,version,'project.json'),JSON.stringify({guid:app.projectId}));
    await writeFile(join(base,'manifest.json'),JSON.stringify({schema:1,tenant:'9',releaseId:version,projectId:app.projectId,files:fileHashes(base)}));
    if(version===broken) await writeFile(join(base,'site/index.html'),'corrupt');
  }
  const appMng={appsBaseInfo:[],findAppBaseById(id){return this.appsBaseInfo.findIndex(x=>x.appId===id);},
    findAppBaseByName(name){return this.appsBaseInfo.findIndex(x=>x.appName===name);},
    createAppBase(input,done){this.appsBaseInfo.push({...input,setProjectVersion(value){this.projectVersion=value;},setPort(value){this.port=value;},setAppDeployStatus(value){this.appDeployStatus=value;}});done(0);},save(){}};
  const pm2={pm2Describe:async()=>[]};
  const active = join(directory,'sdb/kingaiclient',app.projectId,app.appId,'project');
  const control={getDeployDir:(_app,key)=>key==='AppExe'?host:active,checkPortsOcupied:async()=>false,
    projectDownLoad:{opsInterface:{async downloadProject(item,stage){await cp(join(releases,item.projectVersion),stage,{recursive:true});return true;}}}};
  const station={gateway:'https://test.invalid/api',oauth:{},redisHost:'unavailable'};
  const deploy=(projectVersion,expectedVersion)=>helper.deploy(control,{...app,projectVersion,expectedVersion},appMng,pm2,station);
  const binding=async()=>JSON.parse(await readFile(join(active,'release/bindings.json'),'utf8')).point;
  await deploy(original,null);assert.equal(await binding(),'1');
  await assert.rejects(deploy(broken,original),/校验/);assert.equal(await binding(),'1');
  await assert.rejects(deploy(updated,null),/版本已变化/);
  await deploy(updated,original);assert.equal(await binding(),'2');
  await deploy(original,updated);assert.equal(await binding(),'1');
  assert.equal(appMng.appsBaseInfo[0].projectVersion,original);
  assert.equal(JSON.parse(await readFile(join(dirname(active),'project.json'),'utf8')).guid,app.projectId);
});
 // end
