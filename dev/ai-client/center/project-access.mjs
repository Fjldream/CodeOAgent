// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomicJson, ClientError, readJson, resourceKey, withInstanceLock } from '../src/project-store.mjs';
import { body, json } from '../src/http.mjs';

const defaultGroup = { guid: 'default', name: '默认工程组', description: '', roleIds: [], createBy: -1 };

export function kfRoleIds(user = {}) {
  let roles = user.roleIds ?? user.roles ?? [];
  if (typeof roles === 'string') {
    try {
      roles = JSON.parse(roles);
    } catch {
      return [];
    }
  }
  return Array.isArray(roles) ? roles.map(String) : [];
}

function ids(values) {
  if (
    !Array.isArray(values) ||
    values.length > 2000 ||
    values.some((value) => !/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value)))
  )
    throw new ClientError(400, '用户或角色编号无效。');
  return [...new Set(values.map(String))].sort();
}

function groupFields(input) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!/^(?=.{1,64}$)[\p{L}_][\p{L}\p{N}_]*$/u.test(name))
    throw new ClientError(400, '组名最多 64 个字符，以文字或下划线开头。');
  const description = input.description ?? '';
  if (typeof description !== 'string' || description.length > 1000) throw new ClientError(400, '工程组描述无效。');
  return { name, description };
}

export async function nativeGroupRequest(req, res, url, authorize, access, store) {
  try {
    if (!access) throw new ClientError(503, '当前服务未配置 KF 工程目录。');
    const actor = await authorize(req);
    const resource = url.pathname.split('/').pop();
    const method = req.method;
    const catalog = access.read(actor);
    let data;
    if (resource === 'isUserCreateProject' && method === 'GET') {
      const id = ids([url.searchParams.get('userId')])[0];
      if (!actor.admin && id !== actor.userId) throw new ClientError(403, '无权查询此用户。');
      data = store.list(actor.tenant).some((project) => project.ownerId === id);
    } else if (resource === 'group' && method === 'GET') {
      data = access.groups(actor, catalog);
    } else if (resource === 'groupRoles' && method === 'GET') {
      const group = access.groups(actor, catalog).find((row) => row.guid === url.searchParams.get('guid'));
      if (!group) throw new ClientError(404, '工程组不存在。');
      data = { groupId: group.guid, roleIds: group.roleIds };
    } else if (
      (resource === 'group' && ['POST', 'PUT', 'DELETE'].includes(method)) ||
      (resource === 'groupRoles' && ['POST', 'DELETE'].includes(method))
    ) {
      data = access.changeGroup(actor, method, await body(req), resource === 'groupRoles');
    } else throw new ClientError(404, '工程组操作不存在。');
    json(res, { errorCode: 0, data });
  } catch (error) {
    json(res, {
      errorCode: error instanceof ClientError ? error.status : 500,
      message: error instanceof ClientError ? error.message : 'KF 工程组服务暂不可用。',
    });
  }
}

function mayUseGroup(group, actor) {
  return (
    !!group &&
    (group.guid === 'default' ||
      actor.admin ||
      String(group.createBy) === actor.userId ||
      kfRoleIds(actor).some((role) => group.roleIds.includes(role)))
  );
}

export function createProjectAccess(sdbRoot, store, usersForActor) {
  function directory(actor) {
    return join(sdbRoot, resourceKey(actor.tenant), 'kingaiclient');
  }
  const filename = (actor) => join(directory(actor), 'groups.json');
  const headerPath = (actor, project) => join(directory(actor), resourceKey(project.projectId), 'project.json');
  function projectHeader(actor, project) {
    const path = headerPath(actor, project);
    if (!existsSync(path)) return null;
    const header = readJson(path);
    if (
      header.guid !== project.projectId ||
      String(header.createBy) !== project.ownerId ||
      !Array.isArray(header.shareUserIds)
    )
      throw new ClientError(409, 'KF 工程登记与当前工程不匹配。');
    return header;
  }
  function newHeader(project) {
    return {
      guid: project.projectId,
      name: project.name,
      description: project.description || '',
      createBy: Number(project.ownerId),
      createTime: Date.now(),
      projectGroupId: project.groupId || 'default',
      projectType: 7,
      shareUserIds: [],
    };
  }
  function register(actor, project) {
    if (!project || !project.ownerId || actor.tenant !== project.tenant)
      throw new ClientError(409, '工程归属无效。');
    const path = headerPath(actor, project);
    return withInstanceLock(join(directory(actor), project.projectId), () => {
      const existing = projectHeader(actor, project);
      if (existing) return existing;
      const header = newHeader(project);
      atomicJson(path, header);
      return header;
    });
  }
  function read(actor) {
    const path = filename(actor);
    return existsSync(path) ? readJson(path) : { schema: 1, groups: [] };
  }
  function write(actor, callback) {
    return withInstanceLock(directory(actor), () => {
      const catalog = read(actor);
      const result = callback(catalog);
      atomicJson(filename(actor), catalog);
      return result;
    });
  }
  const findGroup = (catalog, id) =>
    id === 'default' ? defaultGroup : catalog.groups.find((item) => item.guid === id);
  function canEdit(project, actor) {
    // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
    return project.ownerId === actor.userId ||
      !!projectHeader(actor, project)?.shareUserIds.some(id => String(id) === actor.userId);
    // end
  }
  function canManage(project, actor) {
    return project.ownerId === actor.userId;
  }
  function canEditInfo(project, actor) {
    // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
    return project.lifecycle === 'native' && canEdit(project, actor);
    // end
  }

  function uniqueName(actor, name, projectId) {
    if (
      store
        .list(actor.tenant)
        .some(
          (project) => project.lifecycle === 'native' && project.projectId !== projectId && project.name === name,
        )
    )
      throw new ClientError(409, '工程名称已存在。');
  }

  function saveInfo(actor, projectId, revision, changes, nameLocked) {
    return withInstanceLock(directory(actor), () =>
      withInstanceLock(join(directory(actor), resourceKey(projectId)), () => {
        const current = store.open(actor.tenant, projectId);
        if (current.deleted || current.project.lifecycle !== 'native') throw new ClientError(404, '工程不存在。');
        if (!canEditInfo(current.project, actor)) throw new ClientError(403, '需要工程创建者或共享成员权限。');
        if (current.revision !== revision) throw new ClientError(409, '草稿已更新，请刷新后重新编辑工程信息。');
        const name = changes.name === undefined ? current.project.name : changes.name;
        const description =
          changes.description === undefined ? current.project.description || '' : changes.description;
        if (typeof name !== 'string' || !name.trim() || name.trim().length > 80)
          throw new ClientError(400, '工程名称应为 1 至 80 个字符。');
        if (typeof description !== 'string' || description.length > 1000)
          throw new ClientError(400, '工程描述最多 1000 个字符。');
        if (name.trim() !== current.project.name) {
          if (nameLocked()) throw new ClientError(409, '正在发布或已经发布的工程不可改名。');
          uniqueName(actor, name.trim(), projectId);
        }
        const header = projectHeader(actor, current.project);
        if (!header) throw new ClientError(409, '缺少 KF 原生工程登记。');
        const target = headerPath(actor, current.project);
        const previous = { ...header, name: current.project.name, description: current.project.description || '' };
        const next = {
          ...header,
          name: name.trim(),
          description: description.trim(),
          modifiedBy: Number(actor.userId),
          modifiedTime: Date.now(),
        };
        atomicJson(target, next);
        try {
          return store.save(actor.tenant, projectId, revision, {
            ...changes,
            name: next.name,
            description: next.description,
          // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
          }, actor.userId);
          // end
        } catch (error) {
          atomicJson(target, previous);
          throw error;
        }
      }),
    );
  }

  function groups(actor, catalog) {
    const result = [defaultGroup, ...catalog.groups.filter((group) => mayUseGroup(group, actor))];
    // Older installations accepted free-form group IDs. Existing owners keep access before those groups are registered.
    const known = new Set([defaultGroup.guid, ...catalog.groups.map((group) => group.guid)]);
    for (const project of store.list(actor.tenant)) {
      const guid = project.groupId;
      // modified by jinlong.feng at 2026-12-04 智能客户端共享与访问权限统一
      if (!known.has(guid) && (actor.admin || canEdit(project, actor))) {
      // end
        result.push({ guid, name: guid, description: '', roleIds: [], createBy: project.ownerId, legacy: true });
        known.add(guid);
      }
    }
    return result;
  }
  function changeGroup(actor, method, input, roles = false) {
    if (actor.userType !== '02') throw new ClientError(403, '需要租户管理员管理工程组。');
    return write(actor, (catalog) => {
      if (!roles && method === 'POST') {
        const fields = groupFields(input);
        if ([defaultGroup, ...catalog.groups].some((group) => group.name === fields.name))
          throw new ClientError(409, '工程组名称已存在。');
        const group = { guid: randomUUID(), ...fields, createBy: Number(actor.userId), roleIds: [] };
        catalog.groups.push(group);
        return group;
      }
      const guid = resourceKey(input.guid);
      if (guid === 'default') throw new ClientError(403, '默认工程组不可修改。');
      const group = findGroup(catalog, guid);
      if (!group) throw new ClientError(404, '工程组不存在。');
      if (roles) {
        const roleIds = ids(input.roleIds);
        group.roleIds =
          method === 'POST'
            ? [...new Set([...group.roleIds, ...roleIds])]
            : group.roleIds.filter((role) => !roleIds.includes(role));
      } else if (method === 'PUT') {
        const fields = groupFields(input);
        if ([defaultGroup, ...catalog.groups].some((row) => row.guid !== guid && row.name === fields.name))
          throw new ClientError(409, '工程组名称已存在。');
        Object.assign(group, fields);
      } else {
        if (store.list(actor.tenant).some((project) => project.groupId === guid))
          throw new ClientError(409, '工程组中仍有工程。');
        catalog.groups = catalog.groups.filter((item) => item.guid !== guid);
      }
      return group;
    });
  }
  async function sharing(actor, project, changes) {
    if (!canManage(project, actor)) throw new ClientError(403, '只有工程创建者可以管理共享。');
    const catalog = read(actor);
    const rows = await usersForActor(actor);
    if (!Array.isArray(rows)) throw new ClientError(502, 'KF 用户目录不可用。');
    const group = findGroup(catalog, project.groupId || 'default');
    const candidates = rows
      .filter(
        (row) =>
          (!row.tenantId || String(row.tenantId) === actor.tenant) &&
          ['02', '03', '05'].includes(row.userType) &&
          String(row.userId) !== project.ownerId &&
          mayUseGroup(group, {
            admin: ['02', '05'].includes(row.userType),
            userId: String(row.userId),
            roleIds: kfRoleIds(row),
          }),
      )
      .map(({ userId, userName, description, roles }) => ({
        userId: Number(userId),
        userName,
        description,
        roles: typeof roles === 'string' ? roles : JSON.stringify(roles || []),
      }));
    if (!changes) return { users: candidates, shareUserIds: projectHeader(actor, project)?.shareUserIds || [] };
    const next = ids(changes.userIds),
      expected = ids(changes.expected);
    return withInstanceLock(join(directory(actor), project.projectId), () => {
      if (store.open(actor.tenant, project.projectId).deleted) throw new ClientError(404, '工程已删除。');
      const header = projectHeader(actor, project) || newHeader(project);
      const members = ids(header.shareUserIds);
      if (
        JSON.stringify(expected) !== JSON.stringify(members) ||
        JSON.stringify(findGroup(read(actor), project.groupId || 'default')) !== JSON.stringify(group)
      )
        throw new ClientError(409, '共享或组角色已变化，请刷新后重新选择。');
      const allowed = new Set(candidates.map((row) => String(row.userId)));
      if (next.some((id) => !allowed.has(id) && !members.includes(id)))
        throw new ClientError(403, '所选用户不在当前工程组可共享范围内。');
      atomicJson(headerPath(actor, project), { ...header, shareUserIds: next.map(Number) });
      return { shareUserIds: next.map(Number) };
    });
  }
  return {
    read,
    canEdit,
    canManage,
    canEditInfo,
    // modified by jinlong.feng at 2026-12-04 智能客户端工程列表列信息统一
    projectHeader,
    // end
    saveInfo,
    groups,
    changeGroup,
    sharing,
    // modified by jinlong.feng at 2026-12-11 智能客户端发布工程登记修复
    register,
    adoptForPublication(actor, projectId, revision, lastStandaloneRelease) {
      return withInstanceLock(directory(actor), () => {
        const state = store.open(actor.tenant, projectId);
        return withInstanceLock(state.directory, () => {
          if (state.deleted || state.revision !== revision || !canEdit(state.project, actor))
            throw new ClientError(409, '工程权限或草稿已变化，请刷新后发布。');
          if (state.project.lifecycle === 'native') return;
          uniqueName(actor, state.project.name, projectId);
          register(actor, state.project);
          atomicJson(join(state.directory, 'native-adoption.json'), {through: lastStandaloneRelease?.publishedAt ?? null});
        });
      });
    },
    // end
    groupName: (actor, id) => findGroup(read(actor), id || 'default')?.name || id || defaultGroup.name,
    create(actor, project, makeDraft) {
      return withInstanceLock(directory(actor), () => {
        if (project.lifecycle === 'native' && typeof project.name === 'string')
          uniqueName(actor, project.name.trim(), project.projectId);
        const groupId = project.groupId || 'default';
        const catalog = read(actor);
        const group = findGroup(catalog, groupId);
        const legacyGroup =
          !group &&
          store
            .list(actor.tenant)
            .some(
              (existing) => existing.groupId === groupId && (actor.admin || existing.ownerId === actor.userId),
            );
        if (!mayUseGroup(group, actor) && !legacyGroup) throw new ClientError(403, '工程组不存在或没有创建权限。');
        if (existsSync(headerPath(actor, project))) throw new ClientError(409, '工程标识已存在。');
        register(actor, project);
        try {
          return makeDraft();
        } catch (error) {
          rmSync(headerPath(actor, project));
          throw error;
        }
      });
    },
  };
}
// end
