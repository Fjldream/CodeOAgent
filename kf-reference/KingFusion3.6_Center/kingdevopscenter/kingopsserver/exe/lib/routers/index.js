const _ = require("lodash"), router = require("express").Router(), api_v1_router = require("./v1/api_v1_router"), userController = require(__dir + "/lib/controllers/users.js"), oemConfig = require(__dir + "/lib/controllers/oemConfig.js"), middleware = require(__dir + "/core/middlewares"), serviceFindInterface = require(__dir + "/lib/services/interface/service_find_interface"), nginxController = require(__dir + "/lib/controllers/nginxs");
router.use("/", middleware.resExtend), router.all("*", function(o, e, n) {
  logger.log("info", `-----------------originalUrl:${o.originalUrl}`), e.header("Access-Control-Allow-Origin", "*"), e.header("Access-Control-Allow-Headers", "*"), e.header("Access-Control-Allow-Methods", "*"), e.header("Access-Control-Allow-Credentials", true), e.header("Cache-Control", "no-cache"), o.method.toLowerCase() == "options" ? e.send(200) : n();
}), router.get("/", function(o, e, n) {
  if (!_.get(o, "session.cas.user", "")) return console.log("==========no session"), n();
  const s = o.session.cas.user;
  e.cookie("username", s), e.redirect(`https://${o.hostname}/opscenter/#/ssoLogin`);
}), router.all("/main", function(o, e) {
  e.render("index");
}), router.get("/login", function(o, e) {
  e.render("index");
}), router.get("/getPublicKey", function(o, e) {
  userController.getPublicKey(o, e);
}), router.post("/login", function(o, e) {
  userController.login(o, e);
}), router.post("/newTokenByRefreshToken", function(o, e) {
  userController.getNewTokenByRefreshToken(o, e);
}), router.get("/oemConfig", function(o, e) {
  oemConfig.getOemconfigInfo(o, e);
}), // modified by jinlong.feng at 2026-11-09 运维中心权限改造
router.post("/api/v1/updateCertificate", middleware.verifytoken, (req,res,next) => {
  if (!require('../services/permissions').capabilities(req.oauthInfo).canManageLoadBalancer) return res.status(403).sendErr(403,'无负载均衡管理权限',403);
  next();
}, function(o, e) {
// end

  nginxController.updateCertificate(o, e);
}), router.use("/api/v1", api_v1_router), router.get("/:appName", function(o, e) {
  var n = o.params.appName;
  serviceFindInterface.requestFunc(n, e);
}), router.post("/firstUserPassword", (o, e) => {
  userController.firstUserUpdate(o, e);
}), router.get("/api/ssologin", function(o, e, n) {
  if (!_.get(o, "session.cas.user", "")) return console.log("==========no session"), n();
  const s = o.session.cas.user;
  e.cookie("username", s);
  let r = o.headers.host.split(":")[0];
  e.redirect(`https://${r}/opscenter/#/ssoLogin`);
}), module.exports = router;
