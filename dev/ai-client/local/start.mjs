// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildClient, buildWorkbench } from '../src/build.mjs';
import { listen, tokenGate } from '../src/http.mjs';
import { createNode } from '../src/node-app.mjs';
import { createStore } from '../src/project-store.mjs';
import { createDevelopment } from '../src/services.mjs';
import { createWaterStation } from './water-station.mjs';
// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
import {createModelCatalog} from '../src/model-catalog.mjs';
// end
// end

const env = process.env;
const root = env.KF_AI_LOCAL_ROOT;
const tenant = 'local-test';
if (!root || !isAbsolute(root)) throw Error('KF_AI_LOCAL_ROOT 应指向独立的本机测试目录。');
if (env.KF_AI_DEV_TOKEN === env.KF_AI_RUN_TOKEN) throw Error('请分别设置开发令牌与运行令牌。');
const authorizeDev = tokenGate(env.KF_AI_DEV_TOKEN);
const authorizeRuntime = tokenGate(env.KF_AI_RUN_TOKEN);
mkdirSync(root, { recursive: true, mode: 0o700 });
const frontend = join(root, 'workbench');
await buildWorkbench(frontend);

const { fixture, server: source } = createWaterStation(authorizeRuntime);
const origin = await listen(source, 0);
const nodeRoot = join(root, 'node');
const runtime = fork(fileURLToPath(new URL('../src/runtime-entry.mjs', import.meta.url)), [], {
  env: { PATH: env.PATH, SystemRoot: env.SystemRoot, KF_AI_RUN_TOKEN: env.KF_AI_RUN_TOKEN, KF_AI_NODE_PORT: env.KF_AI_NODE_PORT,
    // modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口
    KF_AI_PREVIEW_PARENT: env.KF_AI_PREVIEW_PARENT,
    // end
    KF_AI_NODE_ROOT: nodeRoot, KF_AI_TENANT: tenant, KF_AI_RUNTIME_MODE: 'fixture',
    KF_AI_POINT_ORIGIN: origin, KF_AI_ALARM_ORIGIN: origin },
});

let service;
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  runtime.kill();
  service?.closeAllConnections();
  service?.close();
  source.closeAllConnections();
  source.close();
}

process.once('SIGTERM', stop);
process.once('SIGINT', stop);
runtime.on('exit', () => {
  if (!stopping) {
    process.exitCode = 1;
    stop();
  }
});

try {
  const [ready] = await Promise.race([
    once(runtime, 'message'),
    once(runtime, 'exit').then(() => { throw Error('本机运行节点未能启动。'); }),
  ]);
  service = createDevelopment({ store: createStore(join(root, 'center')), node: createNode(nodeRoot), tenant,
    // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    models: createModelCatalog(join(root,'model-settings'),env),
    // end
    // end
    authorize: authorizeDev, build: buildClient, runtimeOrigin: ready.origin, workbenchPath: frontend, fixture });
  const url = await listen(service, Number(env.KF_AI_DEV_PORT ?? 43360));
  console.info(`KF AI 客户端本机开发态 ${url}`);
  if (process.send) process.send({ development: url, runtime: ready.origin });
} catch (error) {
  stop();
  throw error;
}
// end
