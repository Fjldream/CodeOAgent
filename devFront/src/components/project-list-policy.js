// modified by jinlong.feng at 2026-12-04 客户端工程列表操作统一
export function canDeleteProject(row, allowed) {
  return row?.status === 'unPublished' && allowed(row) === true;
}

export function projectListActions(rows, permissions) {
  const row = rows.length === 1 ? rows[0] : null;
  const access = !!row && permissions.open(row);
  const published = access && ['published', 'updated', 'unUpdated'].includes(row.status) && permissions.hasRelease(row);
  return {
    open: access,
    edit: !!row && permissions.edit(row),
    share: !!row && permissions.share(row),
    remove: rows.length > 0 && rows.every(item => canDeleteProject(item, permissions.remove)),
    publish: access && row.status === 'unPublished',
    // modified by jinlong.feng at 2026-12-04 智能客户端更新自动重新部署
    update: published && (row.status === 'unUpdated' || row.pendingDeployment === true),
    // end
    unpublish: published,
  };
}
// end
