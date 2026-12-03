// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { listen, tokenGate } from './http.mjs';
import { createNativeReader } from './native-data.mjs';
import { createNode } from './node-app.mjs';
import { resourceKey } from './project-store.mjs';
import { createRuntime } from './services.mjs';

const env = process.env;
if (!env.KF_AI_NODE_ROOT || !['fixture', 'kf'].includes(env.KF_AI_RUNTIME_MODE)) throw Error('需要节点目录与明确运行模式。');
const server = createRuntime({
  node: createNode(env.KF_AI_NODE_ROOT), tenant: resourceKey(env.KF_AI_TENANT),
  authorize: tokenGate(env.KF_AI_RUN_TOKEN), mode: env.KF_AI_RUNTIME_MODE,
  // modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口
  frameParent: env.KF_AI_PREVIEW_PARENT,
  // end
  readData: createNativeReader({ pointOrigin: env.KF_AI_POINT_ORIGIN, alarmOrigin: env.KF_AI_ALARM_ORIGIN,
    sourceOffset: env.KF_AI_SOURCE_OFFSET }),
});
const origin = await listen(server, Number(env.KF_AI_NODE_PORT || 0));
if (process.send) process.send({ origin });
else console.info('KF AI 客户端节点 ' + origin);
// end
