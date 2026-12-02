const router = require('express').Router(),
  routerLoader = require(__dir + '/lib/routers/route_loader.js'),
  middleware = require(__dir + '/core/middlewares')
module.exports = router
router.use(middleware.verifytoken)
// modified by jinlong.feng at 0901 冗余功能开发
router.use(require(__dir + '/core/middlewares/redundancy-guard'))
// end
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
const permissions = require('../../services/permissions');
router.get('/auth/permissions', (req,res) => res.sendOk(permissions.capabilities(req.oauthInfo)));
router.use(require('../../../core/middlewares/project-permissions').createGuard(
  require('../../models'), require('../../services/commands/commandExe'), require('../../services/commands/APPCommandResults')
));
// end
routerLoader.registerRoutes(router)
