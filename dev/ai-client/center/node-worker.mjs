// modified by jinlong.feng at 2026-12-02 智能客户端运维调度
import { chmodSync } from 'node:fs';
import { body, http, json } from '../src/http.mjs';
import { createStore, readJson, ClientError } from '../src/project-store.mjs';
import { createNode } from '../src/node-app.mjs';
import { executeOnNode } from './node-dispatch.mjs';

const settings = readJson(process.argv[2]);
const projects = createStore(settings.projects);
const apps = createNode(settings.apps);
const service = http(async (req, res, url) => {
  if (req.method !== 'POST' || url.pathname !== '/command') throw new ClientError(404, '没有此节点接口。');
  json(res, executeOnNode(settings, projects, apps, await body(req)));
});
service.listen(settings.nodeSocket, () => chmodSync(settings.nodeSocket, 0o600));
process.on('SIGTERM', () => service.close());
// end
