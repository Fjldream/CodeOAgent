const routerConfig = {};
routerConfig.userBase = require("./user_router_config"), routerConfig.projectGroupBase = require("./project_group_router_config"), routerConfig.dataSourceBase = require("./datasource_router_config"), routerConfig.calculationBase = require("./calculation_router_config"), routerConfig.clientBase = require("./client_router_config"), routerConfig.oemBase = require("./oem_config"), routerConfig.opsBase = require("./ops_router_config"), routerConfig.licenseBase = require("./license_router_config"), routerConfig.log = require("./log_router_config"), routerConfig.alarm = require("./alarm_router_config"), routerConfig.collect = require("./collect_couter_config"), module.exports = routerConfig;
// modified by jinlong.feng at 2026-11-09 运维中心权限改造
module.exports.projectPermissions = require('./project_permissions_router_config');
// end

// modified by jinlong.feng at 2026-11-09 运维中心权限改造
module.exports.projectPermissions.protectMonitoring(module.exports.collect);
delete module.exports.projectPermissions.protectMonitoring;
// end
