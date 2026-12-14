// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {pointStreamType,servePointStream} from './point-stream.mjs';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {modelRouting} from './model-provider.mjs';
import {runProjectEdit} from './edit-engine.mjs';
// end
// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import { projectConversation } from './project-conversation.mjs';
// modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
import { projectMemory } from './project-memory.mjs';
// end
import { referenceImages } from './reference-image.mjs';
// end
// end
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { body, http, json, serveFile } from './http.mjs';
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {exportTable,printableTable} from './report-host.mjs';
// end
// modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
import {terminalMailbox} from './terminal-inbox.mjs';
// end
import {runtimeFiles} from './runtime-files.mjs';
// end
// modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
// modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
import { withdrawProject } from './project-store.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
import { draftHistory } from './project-store.mjs';
// end
// end
import { ClientError, projectReleases, latestPublishedId, publish, publishedRelease, readJson, resourceKey, revisionKey } from './project-store.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import { nativeGroupRequest } from '../center/project-access.mjs';
// end

// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
// modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
export function createDevelopment({ store, node, tenant: localTenant, authorize, build, runtimeOrigin, workbenchPath, fixture, generateEdit, models, center }) {
  const routing = models && modelRouting(models);
// end
  // end
  // end
  const appIdFor = (projectId) => projectId;
  // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
  const activeProjects = new Map();
  async function duringProjectWork(tenant, projectId, work) {
    const key = tenant + '/' + projectId;
    activeProjects.set(key, (activeProjects.get(key) || 0) + 1);
    try { return await work(); }
    finally {
      const remaining = activeProjects.get(key) - 1;
      if (remaining) activeProjects.set(key, remaining);
      else activeProjects.delete(key);
    }
  }
  // end
  return http(async (req, res, url) => {
    const { method } = req;
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    const path = url.pathname;
    if (routing && path === '/internal/model/chat/completions' && method === 'POST') {
      const ticket = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
      return routing.relay(req,res,ticket);
    }
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
    if (workbenchPath && method === 'GET' && path === '/') return serveFile(res, workbenchPath, 'ai-client.html');
    if (workbenchPath && method === 'GET' && path.startsWith('/assets/')) return serveFile(res, workbenchPath, path.slice(1));
    if (!path.startsWith('/api/ai-client/')) throw new ClientError(404, '接口不存在。');
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    if (center && path.startsWith('/api/ai-client/native/')) return nativeGroupRequest(req,res,url,authorize,center.projectAccess,store);
    // end
    if (center && method === 'GET' && center.serveShell(res, path)) return;
    const actor = await authorize(req);
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    const tenant = center ? actor.tenant : localTenant;
    const modelActor = center ? actor : {tenant, userId:'local', userType:'02'};
    if (routing && (path === '/api/ai-client/model-catalog' || path.startsWith('/api/ai-client/model-catalog/'))) {
      return routing.route(req,res,url,modelActor);
    }
    // end
    const permitted = project => !center || actor.admin || project.ownerId === actor.userId;
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    const access = center?.projectAccess;
    const usesCenterPublication = project => project.lifecycle === 'native' || Boolean(
      center?.nativePublication && access?.adoptForPublication
    );
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    const canOperateStandalone = project => !usesCenterPublication(project) || Boolean(node.read(tenant, project.projectId)?.deployment);
    const latestForStandalone = (project, releaseId) => {
      if (!usesCenterPublication(project)) return latestPublishedId(store, tenant, project.projectId, releaseId);
      const latest = center.nativePublication.list(store, tenant, project.projectId)[0];
      if (!latest || (releaseId !== undefined && releaseId !== latest.releaseId))
        throw new ClientError(409, '请先在开发中心发布工程，再选择最新版本。');
      return latest.releaseId;
    };
    // end
    const canDevelop = project => access ? access.canEdit(project, actor) : !center || project.ownerId === actor.userId;
    // end
    const canManageProject = project => access ? access.canManage(project,actor) : permitted(project);
    // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
    const canDeleteProject = project => access ? canManageProject(project) : canDevelop(project);
    // end
    const nameLocked = id => center?.nativePublication?.nameLocked(store,tenant,id) ?? true;
    const verifyDevelopment = project => {
      // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
      if (!canDevelop(project)) throw new ClientError(404,'找不到有权限的工程。');
      // end
    };
    // end
    const appUrl = id => center ? '/api/ai-client/runtime/' + id + '/' : runtimeOrigin + '/apps/' + id + '/';
    const route = path.slice('/api/ai-client/'.length).split('/');
    // end

    // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
    if (center?.operations && route[0] === 'ops' && route[1] === 'nodes' && route[3] === 'apps') {
      const nodeId = await center.operations.target(actor, resourceKey(route[2]));
      if (route.length === 4 && method === 'GET') {
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
        // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
        const apps = store.list(tenant, {includeDeleted: true}).filter(project => permitted(project) && canOperateStandalone(project)).map(project => {
        // end
// end
          const {projectId, name} = project;
          // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
          // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
          const releases = (usesCenterPublication(project) ? center.nativePublication.list(store, tenant, projectId) : projectReleases(store, tenant, projectId)).slice(0, 1);
          // end
          // end
          const deployment = node.read(tenant, projectId)?.deployment ?? null;
          if (project.deleted && !deployment) return null;
          return {projectId, name, releases, deployment, url:deployment ? appUrl(projectId) : null};
        }).filter(app => app && (app.releases.length || app.deployment));
        // end
        return json(res, {nodeId, apps});
      }
      if (route.length === 6 && method === 'POST') {
        const projectId = resourceKey(route[4]);
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
        const state = store.open(tenant, projectId);
        if (!permitted(state.project) || (state.deleted && !node.read(tenant, projectId))) throw new ClientError(404, '找不到有权限的工程。');
        // end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
        // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
        if (!canOperateStandalone(state.project)) throw new ClientError(409, '请在运维中心的 App 列表操作该实例。');
        // end
        const {releaseId, expected, expectedCommand} = await body(req);
// end
        if (expectedCommand !== null) resourceKey(expectedCommand);
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
        // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
        const action = route[5];
        if (!['deploy', 'start', 'stop'].includes(action)) throw new ClientError(404, '运维操作不存在。');
        const result = await duringProjectWork(tenant, projectId, () => center.operations.send({
          tenant, projectId, action, nodeId, operatorId:actor.userId, expected, expectedCommand,
          // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
          ...(action === 'deploy' && {releaseId:latestForStandalone(state.project, releaseId)}),
          // end
        }));
        // end
        // end
        return json(res, result);
      }
      throw new ClientError(404, '运维操作不存在。');
    }
    // end

    if (route.length === 1 && route[0] === 'projects') {
      // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      if (method === 'GET') {
        // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
        const visibleGroups = new Set(access ? access.groups(actor, access.read(actor)).map(group => group.guid) : []);
        const rows = store.list(tenant).filter(project => visibleGroups.has(project.groupId || 'default') || canDevelop(project));
        // end
        // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
        // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
        // The editor can still list its projects when Operations Center is unavailable.
        // modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
        const inventory = rows.some(project=>project.lifecycle==='native' && canDevelop(project))
          ? await center?.redeployment?.deployedProjects?.(actor).catch(()=>null) : null;
        // end
        // end
        return json(res, rows.map(project => {
          const native = project.lifecycle === 'native';
          const header = native && access ? access.projectHeader(actor, project) : null;
          // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
          const publishToCenter = usesCenterPublication(project);
          const releases = publishToCenter ? center.nativePublication.list(store, tenant, project.projectId)
            : projectReleases(store, tenant, project.projectId);
          // end
          const latest = releases[0];
          // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
          const hasProjectPermission = canDevelop(project);
          // Group members can see the same table columns as in client management.
          // Draft revisions, runtime authorizations and file paths stay private.
          const {projectId, name, description, groupId, ownerId} = project;
          const summary = hasProjectPermission ? project : {projectId, name, description, groupId, ownerId};
          // modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
          // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
          const deployed = hasProjectPermission ? node.read(tenant,projectId)?.deployment : null;
          const instances = [...(inventory?.get(projectId) || [])];
          if (deployed) instances.push({
            appId:projectId,appName:name,online:true,status:deployed.status,releaseId:deployed.releaseId,
            ...(deployed.status==='running' && {runtimeUrl:appUrl(projectId)})
          });
          // end
          // end
          // end
          return {
            // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
            // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
            ...summary, publishToCenter,
            // end
            // end
            createTime: project.createTime ?? header?.createTime,
            modifiedBy: project.modifiedTime == null ? header?.modifiedBy : project.modifiedBy,
            modifiedTime: project.modifiedTime ?? header?.modifiedTime,
            // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
            status: !latest ? 'unPublished' : latest.revision === project.revision ? (latest.status ?? 'published') : 'unUpdated',
            // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
            // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
            // modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
            ...(hasProjectPermission && {runtimeInstances:native && !inventory && !deployed ? null : instances}),
            ...(latest && hasProjectPermission && {pendingDeployment:instances.some(app=>app.releaseId!==latest.releaseId)}),
            // end
            // end
            ...(hasProjectPermission && {publishedReleaseId: latest?.releaseId ?? null}),
            // end
            // end
            // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
            hasProjectPermission,
            ...(access && {canManage: canManageProject(project), canDelete: hasProjectPermission && canDeleteProject(project)}),
            ...(native && access && {canEditInfo: hasProjectPermission, nameLocked: hasProjectPermission && nameLocked(project.projectId)}),
            // end
          };
        }));
        // end
      }
      // end
      // end
      if (method === 'POST') {
        // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
        // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
        const { name, groupId, template, description } = await body(req);
        // end
        const blank = template === 'blank';
        if (blank && !center?.bindingCatalog) throw new ClientError(409,'当前工程服务尚未接入空工程。');
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
        // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
        const bindings = blank ? {schema:2,pressure:null,alarm:null,dataSources:[]} : center?.defaultBindings ?? fixture.bindings;
// end
// end
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
        // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
        const projectId = randomUUID();
        const makeDraft = () => store.create(tenant, projectId, name, bindings, groupId, center ? actor.userId : undefined, blank ? 2 : 1, description, Boolean(center?.nativePublication));
        const created = access ? access.create(actor,{tenant,projectId,groupId,name,description,ownerId:actor.userId,
          ...(center?.nativePublication && {lifecycle:'native'})},makeDraft) : makeDraft();
        return json(res,created,201);
        // end
        // end
        // end
        // end
        // end
      }
    }

    if (route.length === 1 && route[0] === 'fixture' && method === 'POST' && fixture) {
      const { value } = await body(req);
      return json(res, fixture.setPressure(value));
    }

    const [resource, projectId, action] = route;
    if (resource !== 'projects' || !projectId || route.length > 3) throw new ClientError(404, '接口不存在。');
    resourceKey(projectId);
    // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
    // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
    const state = store.open(tenant, projectId);
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
    const operational = ['installed','snapshot','history','alarm-history','operation','deploy'].includes(action);
    // end
// end
    if (!(operational ? permitted(state.project) : canDevelop(state.project))) throw new ClientError(404,'找不到有权限的工程。');
    // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
    if (action === 'draft-history' && method === 'GET') {
      return json(res,draftHistory(state,{revision:url.searchParams.get('revision'),before:url.searchParams.get('before')}));
    }
    // end
    // modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
    if (action === 'version-status' && method === 'GET') {
      if (state.deleted) throw new ClientError(404,'工程已删除。');
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      const native = usesCenterPublication(state.project);
      // end
      const latest = native ? center?.nativePublication?.list(store,tenant,projectId)?.[0] : projectReleases(store,tenant,projectId)[0];
      let nodes = [], nodeError = '';
      if (native) {
        try {
          if (!center?.redeployment?.runningVersions) throw Error();
          nodes = await center.redeployment.runningVersions(actor,projectId);
        } catch { nodeError = '暂无法读取运维节点，请核对账号权限或稍后刷新。'; }
      }
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      const installed = node.read(tenant,projectId)?.deployment;
      if (installed) nodes.push({appId:projectId,appName:'运行实例',online:true,status:installed.status,releaseId:installed.releaseId});
      // end
      return json(res,{projectId,revision:state.revision,release:latest ?? null,nodes,nodeError});
    }
    // end
    if (action === 'sharing' && access) {
      if (state.deleted) throw new ClientError(404,'工程已删除。');
      if (method === 'GET') return json(res,await access.sharing(actor,state.project));
      if (method === 'PUT') return json(res,await access.sharing(actor,state.project,await body(req)));
    }
    if (action === 'information' && method === 'PUT' && access && state.project.lifecycle === 'native') {
      const {revision,name,description} = await body(req);
      if (name === undefined || description === undefined) throw new ClientError(400,'请提供工程名称及描述。');
      return json(res,access.saveInfo(actor,projectId,revision,{name,description},() => nameLocked(projectId)));
    }
    // end
    if (route.length === 2 && method === 'DELETE') {
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      if (!canDeleteProject(state.project)) throw new ClientError(403,'没有删除此工程的权限。');
      // end
      const {confirm, groupId, revision} = await body(req);
      if (confirm !== true) throw new ClientError(400, '请确认删除工程。');
      if (activeProjects.has(tenant + '/' + projectId)) throw new ClientError(409, '工程正在处理改稿、发布或部署，请完成后再删除。');
      return json(res, store.remove(tenant, projectId, groupId, revision));
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    const runtimeRead = center && ((action === 'installed' && method === 'GET') || (['snapshot','history','alarm-history','operation'].includes(action) && method === 'POST'));
// end
    // end
    // end
    if (state.deleted && !runtimeRead) throw new ClientError(404, '工程已删除。');
    // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
    const supportsPointBinding = state.project.template === 2 && !!center?.bindingCatalog?.findPoints;
    const findPoints = async (revision,requests) => {
      const check = () => {
        const current = store.open(tenant,projectId);
        verifyDevelopment(current.project);
        if (current.deleted || current.revision !== revision)
          throw new ClientError(409,'工程草稿已变化，请重新核对点位。');
        return current;
      };
      const bindings = readJson(join(check().draftPath,'bindings.json'));
      const matches = await center.bindingCatalog.findPoints(actor,requests,bindings.variables);
      check();
      return matches;
    };
    if (supportsPointBinding && action === 'point-bindings' && method === 'POST') {
      const {revision,requests} = await body(req,128*1024);
      return json(res,await findPoints(revision,requests));
    }
    // end
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
    const personalImages = () => referenceImages(state.directory, center ? actor.userId : (actor?.userId || actor));
    if (action === 'reference-image' && method === 'GET') return json(res, await personalImages().get(url.searchParams.get('id')));
    if (action === 'reference-image' && method === 'POST') {
      const image = await body(req, 1000000);
      verifyDevelopment(state.project);
      return json(res, await personalImages().put(image.encoded));
    }
    // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
    if (action === 'memory' && (method === 'GET' || method === 'PUT')) {
      const memory = projectMemory(state, center ? actor.userId : (actor?.userId || actor));
      if (method === 'GET') return json(res, memory.read());
      const changes = await body(req, 512 * 1024);
      return json(res, memory.replace(changes, () => {
        const current = store.open(tenant, projectId);
        verifyDevelopment(current.project);
        return current;
      }));
    }
    // end
    if (action === 'conversation' && route.length === 3) {
// end
      const conversation = projectConversation(state.directory, center ? actor.userId : (actor?.userId || actor));
      if (method === 'GET') return json(res, await conversation.page(url.searchParams.get('before')));
      if (method === 'PUT') {
        const record = await body(req, 8 * 1024 * 1024);
        if (store.open(tenant, projectId).deleted) throw new ClientError(404, '工程已删除。');
        // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
        verifyDevelopment(state.project);
        // end
        await conversation.put(record);
        return json(res, {id:record.id});
      }
    }
    // end
    const appId = appIdFor(projectId);
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
    if (center?.bindingCatalog && action === 'variables' && method === 'PUT') {
      const {revision,additions} = await body(req,2 * 1024 * 1024);
      const draft = store.open(tenant,projectId);
      if (draft.project.template !== 2) throw new ClientError(404,'当前模板不支持工程变量。');
      if (draft.revision !== revision) throw new ClientError(409,'草稿已变化，请重新打开后添加。');
      if (!Array.isArray(additions) || !additions.length) throw new ClientError(400,'请选择要添加的变量。');
      const bindings = readJson(join(draft.draftPath,'bindings.json'));
      const existing = bindings.variables ?? [];
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      const added = await center.bindingCatalog.additionalVariables(actor,additions,existing,bindings);
// end
      bindings.variables = [...existing,...added];
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      verifyDevelopment(state.project);
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
      const saved = store.save(tenant, projectId, revision, {bindings}, actor?.userId);
      // end
      return json(res,{projectId,revision:saved.revision,variables:bindings.variables});
    }
    if (center?.bindingCatalog && action === 'variable-directory' && method === 'GET') {
      if (store.open(tenant,projectId).project.template !== 2) throw new ClientError(404,'当前模板不支持工程变量。');
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      const bindings = readJson(join(state.draftPath,'bindings.json'));
      return json(res,await center.bindingCatalog.variableDirectory(actor,url.searchParams.get('source'),bindings));
// end
    }
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
    if (center?.bindingCatalog && action === 'project-data-sources' && method === 'GET') {
      if (state.project.template !== 2) throw new ClientError(404,'当前模板不支持工程数据源管理。');
      return json(res,await center.bindingCatalog.projectDataSources(actor));
    }
    if (center?.bindingCatalog && action === 'alarm-archive-sources' && method === 'GET') {
// end
      if (state.project.template !== 2) throw new ClientError(404,'当前模板不支持历史报警查询。');
      return json(res,await center.bindingCatalog.alarmArchiveSources(actor));
    }
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    if (center?.bindingCatalog && method === 'POST' && ['draft-operation','operation'].includes(action)) {
      const query = await body(req,524288);
      if (!['downloadTable','printTable','uploadProjectFile'].includes(query.operation) && Buffer.byteLength(JSON.stringify(query))>32768) throw new ClientError(413,'操作请求过大。');
      const draft = action === 'draft-operation';
      const active = draft ? null : node.read(tenant,appId);
      const current = draft ? store.open(tenant,projectId) : active?.deployment;
      if (!current || current.deleted || current.status === 'stopped') throw new ClientError(409,'工程未就绪。');
      const revision = draft ? current.revision : current.releaseId;
      if (query.revision !== revision) throw new ClientError(409,'工程版本已变化。');
      const bindings = readJson(join(draft ? current.draftPath : active.directory,'bindings.json'));
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      if (query.operation === 'hostAccountCredential') throw new ClientError(409,'账号操作需要真实运行宿主。');
      if (query.operation === 'manageDirectory') throw new ClientError(409,'KF 用户和组由已部署的运行 App 管理。');
      if (query.operation === 'identityDirectory') throw new ClientError(409,'KF 管理目录请在已部署的 App 中查看。');
      if (query.operation === 'projectAccess') throw new ClientError(409,'查看运行角色请打开已部署的 App。');
      // modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
      if (query.operation === 'terminalInbox' || query.operation === 'terminalSend') {
        if (draft) verifyDevelopment(current.project);
        const project = draft ? current.project : readJson(join(active.directory,'project.json'));
        const root = join(state.directory,draft ? 'preview-storage' : 'runtime-storage',appId);
        return json(res,{value:terminalMailbox(root,project,actor,query),appId,revision});
      }
      // end
      if (query.operation === 'onlineCount') throw new ClientError(409,'在线客户端数量请在已部署的 App 中查看。');
      if (['loginHistory','appLoginHistory'].includes(query.operation)) throw new ClientError(409,'运行登录记录请在已部署的 App 中查看。');
      const value = query.operation === 'printTable' ? printableTable(query.args || {}) : query.operation === 'downloadTable' ? await exportTable(query.args || {}) : query.operation === 'currentUser' ? {id:String(actor.userId),name:actor.userName || '',type:actor.userType || ''} : ['files','downloadProjectFile','uploadProjectFile'].includes(query.operation)
        ? runtimeFiles(join(state.directory,draft ? 'preview-storage' : 'runtime-storage'),actor.userId,query.operation === 'uploadProjectFile' ? {...query.args,action:'upload'} : query.operation === 'downloadProjectFile' ? {action:'download',path:query.args?.path} : query.args)
        : await center.bindingCatalog.invoke(actor,bindings,query,()=>{
          if (draft) {
            const live = store.open(tenant,projectId);
            verifyDevelopment(live.project);
            if (live.deleted || live.revision !== revision) throw new ClientError(409,'草稿已更新，本次操作未发送。');
          } else {
            const live = node.read(tenant,appId)?.deployment;
            if (live?.releaseId !== revision || live.commandId !== current.commandId || live.status === 'stopped')
              throw new ClientError(409,'运行版本已变化，本次操作未发送。');
          }
        // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
        },draft ? current.project : readJson(join(active.directory,'project.json')));
// end
      const latest = draft ? store.open(tenant,projectId) : node.read(tenant,appId)?.deployment;
        // end
      if (draft) verifyDevelopment(state.project);
      if (draft ? latest.deleted || latest.revision !== revision :
          latest?.releaseId !== revision || latest.commandId !== current.commandId || latest.status === 'stopped')
        throw new ClientError(409,'调用期间工程已切换。');
      return json(res,{value,appId,revision});
    }
// end
    if (center?.bindingCatalog && method === 'POST' && ['draft-history','history','draft-alarm-history','alarm-history'].includes(action)) {
    // end
      const query = await body(req,2048);
      // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
      const draft = action.startsWith('draft-');
      // end
      const active = draft ? null : node.read(tenant,appId);
      const current = draft ? store.open(tenant,projectId) : active?.deployment;
      if (!current || current.status === 'stopped') throw new ClientError(409,'当前工程尚未运行。');
      const revision = draft ? current.revision : current.releaseId;
      if (query.revision !== revision) throw new ClientError(409,'工程版本已变化，请重开历史趋势。');
      const bindings = readJson(join(draft ? current.draftPath : active.directory,'bindings.json'));
      // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
      const result = action.endsWith('alarm-history') ? await center.bindingCatalog.alarmHistory(actor,bindings,query) :
        await center.bindingCatalog.history(actor,bindings,query);
      // end
      const latest = draft ? store.open(tenant,projectId) : node.read(tenant,appId)?.deployment;
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      if (draft) verifyDevelopment(state.project);
      // end
      if (draft ? latest.deleted || latest.revision !== revision :
          latest?.releaseId !== revision || latest.commandId !== current.commandId || latest.status === 'stopped')
        throw new ClientError(409,'历史查询期间工程版本或运行状态已变化。');
      return json(res,{...result,appId,revision});
    }
    // end
    if (center?.bindingCatalog && ['binding-candidates','draft-snapshot'].includes(action)) {
      const draft = store.read(tenant, projectId);
      if (draft.template !== 2) throw new ClientError(404,'当前模板不支持此接口。');
      if (action === 'binding-candidates' && method === 'GET') return json(res,await center.bindingCatalog.candidates(actor));
      if (action === 'draft-snapshot' && method === 'POST') {
        const {revision} = await body(req);
        if (revision !== draft.revision) throw new ClientError(409,'草稿已变化，请重新打开。');
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
        const read = async track => {
          const current = track ? await authorize(req) : actor;
          const project = store.open(tenant,projectId);
          if (current.tenant !== actor.tenant || current.userId !== actor.userId || project.deleted)
            throw new ClientError(403,'工程访问授权已变化。');
          const mayRead = header => access ? access.canEdit(header,current) : header.ownerId === current.userId;
          if (!mayRead(project.project)) throw new ClientError(403,'工程访问授权已变化。');
          if (project.revision !== revision) throw new ClientError(409,'草稿已变化，请重新打开。');
          const data = await center.bindingCatalog.read(current,draft.bindings,track);
          const latest = store.open(tenant,projectId);
          if (!mayRead(latest.project)) throw new ClientError(403,'工程访问授权已变化。');
          if (latest.deleted || latest.revision !== revision) throw new ClientError(409,'读取期间草稿已更新。');
          return {...data,name:draft.name,mode:'kf',appId:projectId,releaseId:revision};
        };
        return req.headers.accept === pointStreamType ? servePointStream(res,read) : json(res,await read());
// end
      }
    }
    // end
    if (center && (action === 'installed' && method === 'GET' || action === 'snapshot' && method === 'POST')) {
      const active = node.read(tenant, appId);
      if (!active) throw new ClientError(409, '当前工程尚未部署。');
      // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
      if (active.deployment.status === 'stopped') throw new ClientError(409, '智能客户端已在运维中心停止。');
      // end
      if (action === 'installed') return json(res, center.installed(active));
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
      const read = async track => {
        const current = track ? await authorize(req) : actor;
        if (current.tenant !== actor.tenant || current.userId !== actor.userId ||
            !(current.admin || store.open(tenant,projectId).project.ownerId === current.userId))
          throw new ClientError(403,'运行授权已变化。');
        const data = await center.snapshot(current,active,track);
        const latest = node.read(tenant,appId)?.deployment;
        if (latest?.releaseId !== active.deployment.releaseId || latest.commandId !== active.deployment.commandId || latest.status === 'stopped')
          throw new ClientError(409,'节点运行状态已变化，请重新打开。');
        return data;
      };
      return req.headers.accept === pointStreamType ? servePointStream(res,read) : json(res,await read());
// end
    }
    // end

// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (!action && method === 'GET') {
      const project = store.read(tenant, projectId, {sourceOnly:url.searchParams.get('view') === 'source'});
// end
      const deployment = node.read(tenant, appId)?.deployment ?? null;
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      const publishToCenter = usesCenterPublication(project);
      const releases = publishToCenter ? (center?.nativePublication?.list(store, tenant, projectId) ?? []) : projectReleases(store, tenant, projectId);
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      return json(res, { ...project, publishToCenter, canManagePublication: publishToCenter && canManageProject(project), deployment, releases: releases.slice(0, 1), canManageRuntime: project.lifecycle === 'native' && canManageProject(project),
      // end
      // end
// end
        // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
        // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
        // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
        // modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
        // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        // modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
        // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
        // modified by jinlong.feng at 2026-12-13 智能客户端工程长期记忆
        capabilities: { projectMemory:true, draftHistory:true, ...(supportsPointBinding && {pointBinding:true}), conversationHistory:true, editBindings:true, chat:(models ? !!models.catalog(tenant).defaultId : Boolean(generateEdit)), workspaceEdit:(models ? !!models.catalog(tenant).defaultId : Boolean(generateEdit)) && project.template === 2, snapshot:true, sessionSnapshot:Boolean(center), sourceTree:project.template === 2, assets:project.template === 2 },
        // end
        // end
        // end
        // end
        // end
        // end
        // end
        // end
        // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
        runtimeUrl: deployment ? appUrl(appId) : null });
        // end
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
    if ((!action || action === 'source-tree') && method === 'PUT') {
      // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
      // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
const { revision, name, files, bindings, folders } = await body(req, 32 * 1024 * 1024);
// end
// end
      if (action === 'source-tree' && !Array.isArray(folders)) throw new ClientError(400,'缺少完整的工程目录清单。');
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      let confirmed = bindings;
      if (bindings !== undefined && center?.bindingCatalog && store.open(tenant,projectId).project.template === 2) {
        // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
        const current = store.open(tenant,projectId);
        // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
        const previousBindings = readJson(join(current.draftPath,'bindings.json'));
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
        if ((Object.hasOwn(previousBindings,'liveAlarmSource') || Object.hasOwn(previousBindings,'dataSources')) && bindings?.pressure &&
// end
            bindings.pressure.ref !== previousBindings.pressure?.ref) throw new ClientError(400,'请先导入工程变量，再从工程变量中选择点位。');
        const previous = previousBindings.variables;
// end
        // end
        const signature = list => JSON.stringify(list.map(p=>[p?.sourceId,p?.ref,p?.alias]));
        const retained = Array.isArray(previous) && (bindings?.variables === undefined ||
          // modified by jinlong.feng at 2026-12-12 智能客户端KF数据绑定
          Array.isArray(bindings.variables) && !bindings.variables.some(point=>point?.checkOnSave) && signature(previous) === signature(bindings.variables));
          // end
// modified by jinlong.feng at 2026-12-02 智能客户端工程数据源管理
        confirmed = (await center.bindingCatalog.resolve(actor,bindings,!retained,true,previousBindings)).bindings;
        if (retained) confirmed.variables = previous;
// end
        // end
      }
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      verifyDevelopment(state.project);
      const changes = {name,files,bindings:confirmed,...(action === 'source-tree' && {folders})};
      // modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      let saved;
      if (state.project.lifecycle === 'native' && name !== undefined && name !== state.project.name) {
        if (!access) throw new ClientError(503,'KF 工程目录不可用。');
        saved = access.saveInfo(actor,projectId,revision,changes,() => nameLocked(projectId));
      } else {
        // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
        saved = store.save(tenant, projectId, revision, changes, actor?.userId);
        // end
      }
      return json(res,confirmed?.dataSources ? {...saved,bindings:confirmed} : saved);
      // end
      // end
      // end
      // end
      // end
    }
    // modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
    if (action === 'snapshot' && method === 'POST') {
      store.open(tenant, projectId);
      const installed = node.read(tenant, appId)?.deployment;
      if (!installed) throw new ClientError(409, '当前工程尚未部署。');
      const { runtimeToken } = await body(req);
      if (typeof runtimeToken !== 'string' || !runtimeToken || runtimeToken.length > 16384 || /\s/.test(runtimeToken)) throw new ClientError(400, '需要运行账号令牌。');
      const url = new URL('/apps/' + appId + '/v/' + installed.releaseId + '/api/snapshot', runtimeOrigin);
      // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
      if (req.headers.accept === pointStreamType) {
        // The standalone preview delegates the runtime token and streams only this installed version.
        const controller = new AbortController();
        res.once('close',()=>controller.abort());
        const response = await fetch(url,{redirect:'error',signal:controller.signal,
          headers:{Authorization:'Bearer '+runtimeToken,Accept:pointStreamType}});
        if (!response.ok || !response.headers.get('content-type')?.includes(pointStreamType)) {
          await response.body?.cancel();
          throw new ClientError(response.ok ? 415 : response.status,'运行节点未提供可用的真实点位订阅。');
        }
        res.writeHead(200,{'Content-Type':pointStreamType,'Cache-Control':'no-store','X-Accel-Buffering':'no'});
        await pipeline(Readable.fromWeb(response.body),res,{signal:controller.signal});
        return;
      }
      // end
      const response = await fetch(url, { redirect:'error', signal:AbortSignal.timeout(8000), headers:{Authorization:'Bearer ' + runtimeToken} });
      if (!response.ok) throw new ClientError(response.status, '运行 App 未返回快照，请核对运行账号权限及部署状态。');
      const snapshot = await response.json();
      if (snapshot.appId !== appId || snapshot.releaseId !== installed.releaseId || node.read(tenant,appId)?.deployment?.releaseId !== installed.releaseId) {
        throw new ClientError(409, '运行版本已变化，请重新读取。');
      }
      if (snapshot.mode !== 'kf') throw new ClientError(409, '目标 App 当前使用模拟数据源。');
      return json(res, snapshot);
    }
    // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
    if (action === 'chat' && method === 'POST') {
      const {serveEdit,editRequestByteLimit} = await import('./edit-stream.mjs');
      const input = await body(req,editRequestByteLimit);
      const scope = [tenant,actor?.userId || tenant,projectId];
      const account = center ? actor.userId : actor?.userId || actor;
      return await serveEdit(req,res,input,scope,json,(onDelta,signal)=>
        duringProjectWork(tenant,projectId,async()=>{
          let bound;
          try {
            const edit = await runProjectEdit({
              input,projectId,onDelta,signal,
              // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
              getModelName:()=>bound?.model,
              // end
              getGenerator() {
                if (!generateEdit && !routing) throw new ClientError(503,'当前环境尚未启用 OpenCode 改稿。');
                bound = routing?.generator(modelActor,input,req.socket.localPort);
                if (bound) input.modelSelection = bound.selection;
                return bound?.generate || generateEdit;
              },
              directory:state.directory,scope:[tenant,account,projectId],
              readProject() {
                const current = store.open(tenant,projectId);
                verifyDevelopment(current.project);
                if (current.deleted) throw new ClientError(404,'工程已删除。');
                return store.read(tenant,projectId,{sourceOnly:true});
              },
              loadReference:id=>personalImages().get(id),
              findPoints:supportsPointBinding ? requests=>findPoints(input.revision,requests) : undefined,
            });
            return bound ? {...edit,model:bound.model,modelSelection:bound.selection} : edit;
          } finally {
            bound?.close();
          }
        }));
    }
    // end
    // end
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    if (action === 'runtime-access' && method === 'PUT') {
      if (state.project.lifecycle !== 'native' || !canManageProject(state.project)) throw new ClientError(403, '需要工程管理权限才能修改运行授权。');
      // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
      const {revision, userIds, setpointAccess} = await body(req);
      // end
      if (!Array.isArray(userIds) || userIds.length > 1000 || userIds.some(id => !/^[1-9][0-9]{0,15}$/.test(String(id)))) {
        throw new ClientError(400, '运行用户清单无效。');
      }
      const selected = [...new Set(userIds.map(String))].sort();
      const users = await center.runtimeDirectory(actor);
      if (!Array.isArray(users)) throw new ClientError(502, 'KF 用户目录不可用。');
      const available = new Set(users.filter(user => !user.tenantId || String(user.tenantId) === tenant).map(user => String(user.userId)));
      if (selected.some(id => !available.has(id))) throw new ClientError(400, '所选运行用户不属于当前可见人员清单。');
      if (!canManageProject(store.open(tenant, projectId).project)) throw new ClientError(403, '当前工程管理权限已变化。');
      // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
      // modified by jinlong.feng at 2026-12-11 岗位设定值操作授权
      let policy = state.project.setpointAccess;
      if (setpointAccess !== undefined) {
        if (!setpointAccess || !Array.isArray(setpointAccess.operators) || setpointAccess.operators.some(id=>!selected.includes(id)))
          throw new ClientError(400,'值班员须从本工程的运行用户中选择。');
        const operators = [...new Set(setpointAccess.operators)];
        const bindings = readJson(join(state.draftPath,'bindings.json'));
        const point = setpointAccess.ref ? await center.bindingCatalog.authorizeSetpoint(actor,bindings,setpointAccess.ref) : null;
        // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
        const alarmRef = Object.hasOwn(setpointAccess,'alarmRef') ? setpointAccess.alarmRef : policy?.alarmSource?.ref;
        const alarmSource = alarmRef ? await center.bindingCatalog.authorizeAlarmSource(actor,bindings,alarmRef) : null;
        if (operators.length && !point && !alarmSource) throw new ClientError(400,'请选择可操作的设定值或可确认的报警来源。');
        policy = {operators,point,...(alarmSource && {alarmSource})};
        // end
      } else if (policy) policy = {...policy,operators:policy.operators.filter(id=>selected.includes(id))};
      return json(res, store.save(tenant, projectId, revision, {runtimeUsers:selected,setpointAccess:policy}, actor.userId));
      // end
      // end
    }
    // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
    if (method === 'POST' && ['publish', 'update', 'unpublish'].includes(action)) {
      // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
      const {revision, expectedReleaseId, redeploy} = await body(req);
      if (action === 'update' && redeploy !== true) throw new ClientError(409, '更新现在会重新部署此工程的 App。请刷新开发系统并确认。');
      // end
      if (state.deleted) throw new ClientError(404, '工程已删除。');
      if (action !== 'publish') {
        revisionKey(expectedReleaseId);
      }
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      if (usesCenterPublication(state.project)) {
        if (state.project.lifecycle !== 'native') {
          if (action !== 'publish') throw new ClientError(409, '请先将当前草稿发布到运维中心。');
          if (activeProjects.has(tenant + '/' + projectId)) throw new ClientError(409, '当前工程有操作正在进行，请稍后发布。');
          access.adoptForPublication(actor, projectId, revision, projectReleases(store, tenant, projectId)[0]);
        }
        const publication = center?.nativePublication;
      // end
        if (!publication) throw new ClientError(503, '当前 KF 安装尚未启用原生发布。');
        const reauthorize = () => {
          const current = store.open(tenant, projectId);
          verifyDevelopment(current.project);
          if (current.deleted || current.revision !== revision) throw new ClientError(409, '草稿已变化，请刷新工程列表。');
        };
        if (action === 'unpublish') {
          return json(res, await duringProjectWork(tenant, projectId, () =>
            publication.withdraw(store, actor, projectId, revision, expectedReleaseId, reauthorize)));
        }
        // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
        if (action === 'update') {
          if (!center.redeployment) throw new ClientError(503, '运维中心部署接口不可用。');
          const result = await duringProjectWork(tenant, projectId, () =>
            center.redeployment.update(actor, projectId, async () => {
              await reauthorize();
              const latest = publication.list(store, tenant, projectId)[0];
              if (!latest || latest.releaseId !== expectedReleaseId) throw new ClientError(409, '发布版本已变化，请刷新。');
              // Retry deployment of an already published draft without building another release.
              if (latest.revision === revision) return latest;
              return publication.publish(store, actor, projectId, revision, build, reauthorize, expectedReleaseId);
            }));
          return json(res, result, 201);
        }
        return json(res, await duringProjectWork(tenant, projectId, () =>
          publication.publish(store, actor, projectId, revision, build, reauthorize)), 201);
        // end
      }
    // end
      // modified by jinlong.feng at 2026-12-04 智能客户端更新与撤销发布
      if (action === 'unpublish') {
        return json(res, withdrawProject(store, tenant, projectId, revision, expectedReleaseId));
      }
      // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
      if (action === 'update') {
        const active = node.read(tenant, projectId)?.deployment;
        if (!active) throw new ClientError(409, '此工程还没有已部署的 App。');
        const latest = projectReleases(store, tenant, projectId)[0];
        if (state.revision !== revision || latest?.releaseId !== expectedReleaseId) throw new ClientError(409, '工程版本已变化，请刷新。');
        const selectedNode = center?.operations && await center.operations.target(actor, center.operations.nodeId);
        return json(res, await duringProjectWork(tenant, projectId, async () => {
          const release = latest.revision === revision ? latest : await publish(store, tenant, projectId, revision, build, undefined, expectedReleaseId);
          if (active.releaseId === release.releaseId) return {...release, deployments: []};
          const command = {tenant, projectId, nodeId: selectedNode, operatorId: actor?.userId, action: 'deploy',
            releaseId: release.releaseId, expected: active.releaseId};
          const installed = selectedNode ? await center.operations.send(command) :
            node.deploy(tenant, projectId, projectId, publishedRelease(store, tenant, projectId, release.releaseId), active.releaseId);
          return {...release, deployments: [{appId: projectId, cmdId: installed.commandId}]};
        }), 201);
      }
      return json(res, await duringProjectWork(tenant, projectId, () =>
        publish(store, tenant, projectId, revision, build)), 201);
      // end
      // end
// end
      // end
    }
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
    if (method === 'POST' && action === 'deploy') {
    // end
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      if (!canOperateStandalone(state.project)) throw new ClientError(409, '请在运维中心选择目标节点与运行 App。');
      // end
// end
      store.open(tenant, projectId);
      const { releaseId, expected } = await body(req);
      if (expected !== null) revisionKey(expected);
      // modified by jinlong.feng at 2026-12-02 智能客户端运维调度
      if (center?.operations) {
        const nodeId = await center.operations.target(actor, center.operations.nodeId);
        // modified by jinlong.feng at 2026-12-02 智能客户端统一工程列表
        if (store.open(tenant, projectId).deleted) throw new ClientError(404, '工程已删除。');
        // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
        const deployment = await duringProjectWork(tenant, projectId, () => center.operations.send({
          tenant, projectId, nodeId, operatorId:actor.userId, action, expected,
          // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
          releaseId:latestForStandalone(state.project, releaseId),
          // end
        }));
        // end
        // end
        return json(res, {...deployment, url:appUrl(appId)});
      }
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端始终部署最新发布内容
      // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
      const id = latestForStandalone(state.project, releaseId);
      // end
      const deployment = node.deploy(tenant, projectId, appId, publishedRelease(store, tenant, projectId, id), expected);
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端现场接入
      return json(res, { ...deployment, url: appUrl(appId) });
      // end
    }
    throw new ClientError(404, '接口不存在。');
  });
}

// modified by jinlong.feng at 2026-12-01 KF AI客户端开发态入口
export function createRuntime({ node, tenant, authorize, readData, mode, frameParent }) {
  return http(async (req, res, url) => {
    if (req.method !== 'GET') throw new ClientError(405, '运行态提供只读访问。');
    const route = /^\/apps\/([\w-]+)\/(?:v\/([a-f0-9]{32})\/(.*))?$/.exec(url.pathname);
    if (!route) throw new ClientError(404, '没有此运行 App 或资源。');
    const [, appId, releaseId, path] = route;
    const installed = node.read(tenant, appId);
    if (!installed) throw new ClientError(404, '此 App 尚未部署。');
    const { deployment, directory } = installed;
    if (!releaseId) {
      res.writeHead(302, { Location: `/apps/${appId}/v/${deployment.releaseId}/`, 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (deployment.releaseId !== releaseId) throw new ClientError(409, '此 App 已切换版本，请重开运行入口。');
    if (path === 'api/status' || path === 'api/snapshot') {
      const token = authorize(req);
      if (path === 'api/status') return json(res, { ...deployment, mode });
      const project = readJson(join(directory, 'project.json'));
      const bindings = readJson(join(directory, 'bindings.json'));
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
      const read = async track => {
        const data = await readData(bindings,token,track);
        if (node.read(tenant,appId)?.deployment.releaseId !== releaseId)
          throw new ClientError(409,'此 App 已切换版本，请重开运行入口。');
        return {...data,name:project.name,appId,releaseId,mode};
      };
      if (req.headers.accept === pointStreamType) {
        if (mode !== 'kf') throw new ClientError(409,'目标 App 当前使用模拟数据源。');
        return servePointStream(res,read);
      }
      return json(res,await read());
// end
    }
    return serveFile(res, join(directory, 'site'), path || 'index.html');
  }, frameParent);
}
// end
// end
