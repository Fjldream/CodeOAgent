// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const { appPort } = require('../../../config/config_app');
const { reqHandler } = require('../../../core/utils');

async function publishSmartClient(req, res, next) {
  if (Number(req.body.projectType) !== 7) return next();
  const projectId = req.body.guid;
  if (typeof projectId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(projectId)) return res.sendErr(-1, '工程标识无效。');
  try {
    const { token } = reqHandler.getHeaderInfo(req);
    const response = await fetch('http://127.0.0.1:' + (appPort.AIClient || 43361) + '/api/ai-client/projects/' + projectId + '/publish', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120000),
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify({revision: req.body.revision}),
    });
    const result = await response.json();
    if (!response.ok) return res.status(response.status).json({errorCode: -1, message: result.error || '工程发布失败。'});
    return res.sendOk(result);
  } catch {
    return res.status(502).json({errorCode: -1, message: '未取得智能客户端发布回执，请刷新版本清单后重试。'});
  }
}
function requireInstanceOperation(req, res, next) {
  if (Number(req.body.projectType) !== 7) return next();
  return res.sendErr(-1, '智能客户端请在运维中心选择目标实例和已发布版本。');
}
module.exports = { publishSmartClient, requireInstanceOperation };
// end
