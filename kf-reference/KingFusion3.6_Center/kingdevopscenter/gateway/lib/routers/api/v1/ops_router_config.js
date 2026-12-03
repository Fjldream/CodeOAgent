const controllers = require("../../../controllers"),
  {
    midware_joi: midware_joi,
    midware_verifyToken: midware_verifyToken,
  } = require("../../../../core/middlewares"),
  validateRules = require("../../validateRules/index");
// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const Joi = require('joi');
const { publishSmartClient, requireInstanceOperation } = require('../../../services/opsService/smartClient');
// end
module.exports = {
  get: {
    "/ops/accessURL": [
      midware_verifyToken,
      midware_joi({ query: { appName: validateRules.project.projectName } }),
      controllers.ops.serverDiscover,
    ],
  },
  post: {
    "/ops/publish": [
      midware_verifyToken,
      midware_joi({
        body: {
          projectType: validateRules.projectGroup.projectType,
          guid: validateRules.project.GUID,
          // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
          revision: Joi.when('projectType', {is: Joi.valid(7, '7'), then: Joi.string().hex().length(32).required(), otherwise: Joi.forbidden()}),
          // end
        },
      }),
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      publishSmartClient,
      // end
      controllers.ops.publish,
    ],
    "/ops/update": [
      midware_verifyToken,
      midware_joi({
        body: {
          projectType: validateRules.projectGroup.projectType,
          guid: validateRules.project.GUID,
        },
      }),
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      requireInstanceOperation,
      // end
      controllers.ops.update,
    ],
  },
  delete: {
    "/ops/publish": [
      midware_verifyToken,
      midware_joi({
        body: {
          projectType: validateRules.projectGroup.projectType,
          guid: validateRules.project.GUID,
        },
      }),
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      requireInstanceOperation,
      // end
      controllers.ops.unPublish,
    ],
  },
};
