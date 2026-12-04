const Model = require("../models"),
  { util, reqHandler, resHandler } = require(__dir + "/core/util"),
  errMsg = require(__dir + "/lib/config/state/error-message"),
  appCommands = require(__dir + "/lib/services/commands/AppCommands.js"),
  publicFunc = require(__dir + "/lib/services/common/public");
var appMng = require(__dir + "/lib/models/app/app_mng"),
  nodeMng = require(__dir + "/lib/models/nodes/node_mng"),
  fs = require("fs"),
  nodeProAppCfgsDir = __dir + "/data/node_pro_app.json";
const serviceFindInterface = require(
    __dir + "/lib/services/interface/service_find_interface",
  ),
  fileSeverInterface = require(
    __dir + "/lib/services/interface/project_service_interface",
  ),
  middleware = require(__dir + "/core/middlewares");
class AppController {
  async getAppList(A, e) {
    try {
      let { tenantId: o } = A.oauthInfo;
      await Model.nodeProApp.getAppList(o, function (t, r) {
        switch (t) {
          case 0: {
            e.sendOk(r);
            break;
          }
          default: {
            (logger.log("fatal", r), e.sendErr(t, r));
            break;
          }
        }
      });
    } catch (o) {
      const t = resHandler.getErrorRes(o);
      (logger.log("fatal", t),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, t.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppListByNode(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getAppListByNode(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getApps(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getApps(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppsProject(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getAppsProject(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppsNode(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getAppsNode(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async createApps(A, e) {
    var n, p;
    const { tenantId: o } = A.oauthInfo;
    let t = {
        ip: ((n = A.headers) == null ? void 0 : n["x-real-ip"]) || "",
        tenantId: o || "",
        user: ((p = A.headers) == null ? void 0 : p.username) || "\u65E0",
        addon: {},
        context: "",
      },
      r = "";
    try {
      let R = reqHandler.httpPostData(A, e);
      if (((R.tenantId = o), (r = R.appName || "\u672A\u77E5"), !R)) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          (t.context = `\u521B\u5EFA${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u53C2\u6570\u4E3A\u7A7A`),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg),
          appLogger.system.info("\u521B\u5EFAAPP", t));
        return;
      }
      var a = util.isJSON(R);
      if (a === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg),
          (t.context = `\u521B\u5EFA${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u53C2\u6570\u65E0\u6548`),
          appLogger.system.info("\u521B\u5EFAAPP", t));
        return;
      }
      let d = await Model.nodeProApp._calculateAppExcessiveInfo(R);
      if (d.size > 0) {
        let g = "";
        for (let [l, I] of d)
          (g !== "" &&
            (g += `
`),
            (g += `\u8282\u70B9(${l})\u4E0A\u6DFB\u52A0APP\u6570\u91CF\u8D85\u9650\u503C${I}\u4E2A`));
        (e.sendErr(-1, g),
          (t.context = `\u521B\u5EFA${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${g}`),
          appLogger.system.info("\u521B\u5EFAAPP", t));
        return;
      }
      let _ = await fileSeverInterface.getProject({
        projectId: R.project.projectId,
        projectVersion: R.project.projectVersion,
      });
      if (_.code === -1) {
        (e.sendErr(_.code, _.data.message),
          (t.context = `\u521B\u5EFA${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u5DE5\u7A0B\u4E0D\u5B58\u5728`),
          appLogger.system.info("\u521B\u5EFAAPP", t));
        return;
      }
      let s = await middleware.schemaValidator.checkPortsOccupied(R);
      if (s.code === -1) {
        (e.sendErr(s.code, s.message),
          (t.context = `\u521B\u5EFA${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u7AEF\u53E3\u88AB\u5360\u7528`),
          appLogger.system.info("\u521B\u5EFAAPP", t));
        return;
      }
      await Model.nodeProApp.createAppsBase(R, (g, l) => {
        switch (g) {
          case 0: {
            (e.sendOk(l), (t.context = `\u521B\u5EFA${r}APP\u6210\u529F`));
            break;
          }
          default: {
            ((t.context = `\u521B\u5EFA${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${JSON.stringify(l)}`),
              logger.log("fatal", l),
              e.sendErr(g, l));
            break;
          }
        }
        appLogger.system.info("\u521B\u5EFAAPP", t);
      });
    } catch (R) {
      const d = resHandler.getErrorRes(R);
      (logger.log("fatal", d),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, d.TRY_CATCH_ERROR.msg),
        (t.context = `\u521B\u5EFA${r}APP\u5F02\u5E38\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${d}`),
        appLogger.system.info("\u521B\u5EFAAPP", t));
    }
  }
  async modifyApps(A, e) {
    var n, p;
    const { tenantId: o } = A.oauthInfo;
    let t = {
        ip: ((n = A.headers) == null ? void 0 : n["x-real-ip"]) || "",
        tenantId: o || "",
        user: ((p = A.headers) == null ? void 0 : p.username) || "\u65E0",
        addon: {},
        context: "",
      },
      r = "";
    try {
      let R = reqHandler.httpPutData(A, e);
      if (((R.tenantId = o), (r = R.appName || "\u672A\u77E5"), !R)) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg),
          (t.context = `\u4FEE\u6539${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u53C2\u6570\u4E3A\u7A7A`),
          appLogger.system.info("\u4FEE\u6539APP", t));
        return;
      }
      var a = util.isJSON(R);
      if (a === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg),
          (t.context = `\u4FEE\u6539${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u53C2\u6570\u4E0D\u5408\u6CD5`),
          appLogger.system.info("\u4FEE\u6539APP", t));
        return;
      }
      let d = await middleware.schemaValidator.checkPortsOccupied(R);
      if (d.code === -1) {
        (e.sendErr(d.code, d.message),
          (t.context = `\u4FEE\u6539${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u7AEF\u53E3\u88AB\u5360\u7528`),
          appLogger.system.info("\u4FEE\u6539APP", t));
        return;
      }
      await Model.nodeProApp.modifyApps(R, function (_, s) {
        switch (_) {
          case 0: {
            (e.sendOk(s), (t.context = `\u4FEE\u6539${r}APP\u6210\u529F`));
            break;
          }
          default: {
            (logger.log("fatal", s),
              e.sendErr(_, s),
              (t.context = `\u4FEE\u6539${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${JSON.stringify(s)}`));
            break;
          }
        }
        appLogger.system.info("\u4FEE\u6539APP", t);
      });
    } catch (R) {
      const d = resHandler.getErrorRes(R);
      (logger.log("fatal", d),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, d.TRY_CATCH_ERROR.msg),
        (t.context = `\u4FEE\u6539${r}APP\u5F02\u5E38\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${d}`),
        appLogger.system.info("\u4FEE\u6539APP", t));
    }
  }
  async deployApps(A, e) {
    var a, n, p, R;
    let o = {
        ip: ((a = A.headers) == null ? void 0 : a["x-real-ip"]) || "",
        tenantId: "",
        user: ((n = A.headers) == null ? void 0 : n.username) || "\u65E0",
        addon: {},
        context: "",
      },
      t = "";
    try {
      const { tenantId: d } = A.oauthInfo;
      let _ = reqHandler.httpPostData(A, e);
      if (
        ((t = _.appName),
        t === void 0 &&
          _.appId &&
          (await appMng.getAppBaseById(_.appId, (s, g) => {
            t = s === 0 ? g.appName : "UNKNOWN";
          })),
        (_.tenantId = d),
        (o.tenantId = d),
        (_.userName =
          (R = (p = A.headers) == null ? void 0 : p.username) != null ? R : ""),
        !_)
      ) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      // modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
      const accessToken = A.headers.authorization?.replace(/^Bearer\s+/i, "");
      // end
      var r = util.isJSON(_);
      if (r === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      (_.hasOwnProperty("debug") &&
        _.debug === !0 &&
        appMng.findAppBaseById(_.appId) == -1 &&
        (await Model.nodeProApp.createAppsBase(_, function (s, g) {
          switch (s) {
            case 0:
              break;
            default: {
              (logger.log("fatal", g), e.sendErr(s, g));
              break;
            }
          }
        })),
        await Model.nodeProApp.deployApps(d, _, function (s, g) {
          switch (s) {
            case 0: {
              (typeof g == "object" && g.constructor === Array
                ? ((o.context = `\u90E8\u7F72${t}APP\u6210\u529F`),
                  e.sendOk(g[0]))
                : ((o.context = `\u90E8\u7F72${t}APP\u6210\u529F`),
                  e.sendOk(g)),
                appLogger.system.info("\u90E8\u7F72APP", o));
              break;
            }
            case 2: {
              ((o.context = `\u90E8\u7F72${t}APP\u5931\u8D25,${errMsg.APP_NO_DEPLOY.msg}`),
                e.sendErr(errMsg.APP_NO_DEPLOY.code, errMsg.APP_NO_DEPLOY.msg),
                appLogger.system.error("\u90E8\u7F72APP", o));
              break;
            }
            default: {
              (logger.log("fatal", g), e.sendErr(s, g));
              break;
            }
          }
        // modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
        }, accessToken));
        // end
    } catch (d) {
      ((o.context = `\u90E8\u7F72${t}APP\u5931\u8D25,${d.message}`),
        appLogger.system.error("\u90E8\u7F72APP", o));
      const _ = resHandler.getErrorRes(d);
      (logger.log("fatal", _),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, _.TRY_CATCH_ERROR.msg));
    }
  }
  async undeployApps(A, e) {
    var a, n, p, R;
    let o = {
        ip: ((a = A.headers) == null ? void 0 : a["x-real-ip"]) || "",
        tenantId: "",
        user: ((n = A.headers) == null ? void 0 : n.username) || "\u65E0",
        addon: {},
        context: "",
      },
      t = "";
    try {
      const { tenantId: d } = A.oauthInfo;
      let _ = reqHandler.httpPostData(A, e);
      if (
        ((t = _.appName),
        (o.tenantId = d),
        (_.tenantId = d),
        (_.userName =
          (R = (p = A.headers) == null ? void 0 : p.username) != null ? R : ""),
        !_)
      ) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var r = util.isJSON(_);
      if (r === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.undeployApps(_, function (s, g) {
        switch (s) {
          case 0: {
            (e.sendOk(g),
              (o.context = `\u64A4\u9500\u90E8\u7F72${t}APP\u6210\u529F`),
              appLogger.system.info("\u64A4\u9500\u90E8\u7F72APP", o));
            break;
          }
          default: {
            (logger.log("fatal", g),
              e.sendErr(s, g),
              (o.context = `\u64A4\u9500\u90E8\u7F72${t}APP\u5931\u8D25`),
              appLogger.system.error("\u64A4\u9500\u90E8\u7F72APP", o));
            break;
          }
        }
      });
    } catch (d) {
      const _ = resHandler.getErrorRes(d);
      (logger.log("fatal", _),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, _.TRY_CATCH_ERROR.msg),
        (o.context = `\u64A4\u9500\u90E8\u7F72${t}APP\u5931\u8D25,${d.message}`),
        appLogger.system.error("\u64A4\u9500\u90E8\u7F72APP", o));
    }
  }
  async startApps(A, e) {
    var a, n, p, R, d, _;
    let o = {
        ip: ((a = A.headers) == null ? void 0 : a["x-real-ip"]) || "",
        tenantId: "",
        user: ((n = A.headers) == null ? void 0 : n.username) || "\u65E0",
        addon: {},
        context: "",
      },
      t = "";
    try {
      let s = reqHandler.httpPostData(A, e);
      if (
        ((s.tenantId =
          (R = (p = A.oauthInfo) == null ? void 0 : p.tenantId) != null
            ? R
            : ""),
        (s.userName =
          (_ = (d = A.headers) == null ? void 0 : d.username) != null ? _ : ""),
        (t = s.appName),
        (o.tenantId = s.tenantId),
        !s)
      ) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var r = util.isJSON(s);
      if (r === !1 || !s.appId) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.startApps(s, function (g, l) {
        switch (g) {
          case 0: {
            (e.sendOk(l),
              (o.context = `\u542F\u52A8${t}APP\u6210\u529F`),
              appLogger.system.info("\u542F\u52A8APP", o));
            break;
          }
          default: {
            (logger.log("fatal", l),
              e.sendErr(g, l),
              (o.context = `\u542F\u52A8${t}APP\u5931\u8D25`),
              appLogger.system.info("\u542F\u52A8APP", o));
            break;
          }
        }
      });
    } catch (s) {
      const g = resHandler.getErrorRes(s);
      (logger.log("fatal", g),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, g.TRY_CATCH_ERROR.msg),
        (o.context = `\u542F\u52A8${t}APP\u5931\u8D25,${s.message}`),
        appLogger.system.error("\u542F\u52A8APP", o));
    }
  }
  async stopApps(A, e) {
    var a, n, p, R, d, _;
    let o = {
        ip: ((a = A.headers) == null ? void 0 : a["x-real-ip"]) || "",
        tenantId: "",
        user: ((n = A.headers) == null ? void 0 : n.username) || "\u65E0",
        addon: {},
        context: "",
      },
      t = "";
    try {
      let s = reqHandler.httpPostData(A, e);
      if (
        ((s.tenantId =
          (R = (p = A.oauthInfo) == null ? void 0 : p.tenantId) != null
            ? R
            : ""),
        (s.userName =
          (_ = (d = A.headers) == null ? void 0 : d.username) != null ? _ : ""),
        (t = s.appName),
        (o.tenantId = s.tenantId),
        !s)
      ) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var r = util.isJSON(s);
      if (r === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.stopApps(s, function (g, l) {
        switch (g) {
          case 0: {
            (e.sendOk(l),
              (o.context = `\u505C\u6B62${t}APP\u6210\u529F`),
              appLogger.system.info("\u505C\u6B62APP", o));
            break;
          }
          default: {
            (logger.log("fatal", l),
              e.sendErr(g, l),
              (o.context = `\u505C\u6B62${t}APP\u5931\u8D25`),
              appLogger.system.info("\u505C\u6B62APP", o));
            break;
          }
        }
      });
    } catch (s) {
      const g = resHandler.getErrorRes(s);
      (logger.log("fatal", g),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, g.TRY_CATCH_ERROR.msg),
        (o.context = `\u505C\u6B62${t}APP\u5931\u8D25,${s.message}`),
        appLogger.system.error("\u505C\u6B62APP", o));
    }
  }
  async restartApps(A, e) {
    var a, n, p, R, d, _;
    let o = {
        ip: ((a = A.headers) == null ? void 0 : a["x-real-ip"]) || "",
        tenantId: "",
        user: ((n = A.headers) == null ? void 0 : n.username) || "\u65E0",
        addon: {},
        context: "",
      },
      t = "";
    try {
      let s = reqHandler.httpPostData(A, e);
      if (
        ((s.tenantId =
          (R = (p = A.oauthInfo) == null ? void 0 : p.tenantId) != null
            ? R
            : ""),
        (s.userName =
          (_ = (d = A.headers) == null ? void 0 : d.username) != null ? _ : ""),
        (t = s.appName),
        (o.tenantId = s.tenantId),
        !s)
      ) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var r = util.isJSON(s);
      if (r === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.restartApps(s, function (g, l) {
        switch (g) {
          case 0: {
            (e.sendOk(l),
              (o.context = `\u91CD\u542F${t}APP\u6210\u529F`),
              appLogger.system.info("\u91CD\u542FAPP", o));
            break;
          }
          default: {
            (logger.log("fatal", l),
              e.sendErr(g, l),
              (o.context = `\u91CD\u542F${t}APP\u5931\u8D25`),
              appLogger.system.info("\u91CD\u542FAPP", o));
            break;
          }
        }
      });
    } catch (s) {
      const g = resHandler.getErrorRes(s);
      (logger.log("fatal", g),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, g.TRY_CATCH_ERROR.msg),
        (o.context = `\u91CD\u542F${t}APP\u5931\u8D25,${s.message}`),
        appLogger.system.error("\u91CD\u542FAPP", o));
    }
  }
  async deleteApps(A, e) {
    var n, p, R, d, _, s;
    const { tenantId: o } = A.oauthInfo;
    let t = {
        ip: ((n = A.headers) == null ? void 0 : n["x-real-ip"]) || "",
        tenantId: o || "",
        user: ((p = A.headers) == null ? void 0 : p.username) || "\u65E0",
        addon: {},
        context: "",
      },
      r = "";
    try {
      let g = {};
      if (
        (A.method.toUpperCase() === "DELETE"
          ? (g = reqHandler.httpDeleteData(A, e))
          : (g = reqHandler.httpPostData(A, e)),
        (r = g.appName || "\u672A\u77E5"),
        !g)
      ) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg),
          (t.context = `\u5220\u9664${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u53C2\u6570\u4E3A\u7A7A`),
          appLogger.system.info("\u5220\u9664APP", t));
        return;
      }
      var a = util.isJSON(g);
      if (a === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg),
          (t.context = `\u5220\u9664${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A\u53C2\u6570\u4E0D\u5408\u6CD5`),
          appLogger.system.info("\u5220\u9664APP", t));
        return;
      }
      ((g.tenantId =
        (d = (R = A.oauthInfo) == null ? void 0 : R.tenantId) != null ? d : ""),
        (g.userName =
          (s = (_ = A.headers) == null ? void 0 : _.username) != null ? s : ""),
        await Model.nodeProApp.deleteApps(g, async function (l, I) {
          switch (l) {
            case 0: {
              (e.sendOk(I), (t.context = `\u5220\u9664${r}APP\u6210\u529F`));
              break;
            }
            default: {
              (logger.log("fatal", I),
                e.sendErr(l, I),
                (t.context = `\u5220\u9664${r}APP\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${JSON.stringify(I)}`));
              break;
            }
          }
          appLogger.system.info("\u5220\u9664APP", t);
        }));
    } catch (g) {
      const l = resHandler.getErrorRes(g);
      (logger.log("fatal", l),
        e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg),
        (t.context = `\u5220\u9664${r}APP\u5F02\u5E38\u5931\u8D25,\u5931\u8D25\u539F\u56E0\uFF1A${l}`),
        appLogger.system.info("\u5220\u9664APP", t));
    }
  }
  async updateApps(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.updateApps(t, async function (r, a) {
        switch (r) {
          case 0: {
            if (typeof a == "object" && a.constructor === Array) {
              for (let n = 0; n < a.length; n++) {
                const p = a[n];
              }
              e.sendOk(a[0]);
            } else e.sendOk(a);
            break;
          }
          default: {
            if (
              (logger.log("fatal", a),
              typeof a == "object" && a.constructor === Array)
            ) {
              for (let n = 0; n < a.length; n++) {
                const p = a[n];
              }
              e.sendErr(r, a[0]);
            } else e.sendErr(r, a);
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
    }
  }
  async moveApps(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      let r = { appId: t.appId };
      (await Model.nodeProApp.setAppToNode(r, t.targetNodeId, function (a, n) {
        switch (a) {
          case 0: {
            e.sendOk(n);
            break;
          }
          default: {
            (logger.log("fatal", n), e.sendErr(a, n));
            break;
          }
        }
      }),
        await Model.nodeProApp.delAppToNode(
          t.appId,
          t.currentNodeId,
          function (a, n) {
            switch (a) {
              case 0: {
                e.sendOk(n);
                break;
              }
              default: {
                (logger.log("fatal", n), e.sendErr(a, n));
                break;
              }
            }
          },
        ));
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
    }
  }
  async startAppList(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.startAppList(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async stopAppList(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.stopAppList(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async restartAppList(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.restartAppList(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async deployAppList(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.deployAppList(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async undeployAppList(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.undeployAppList(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async deleteAppList(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.deleteAppList(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async cancelCmd(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.cancelCmd(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppsStatus(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getAppsStatus(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppsStatusList(A, e) {
    try {
      await Model.nodeProApp.getAppsStatusList(function (o, t) {
        switch (o) {
          case 0: {
            e.sendOk(t);
            break;
          }
          default: {
            (logger.log("fatal", t), e.sendErr(o, t));
            break;
          }
        }
      });
    } catch (o) {
      const t = resHandler.getErrorRes(o);
      (logger.log("fatal", t),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, t.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppResListByNode(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getAppResListByNode(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppsCommand(A, e) {}
  async getAppsCommandList(A, e) {
    try {
      let a = reqHandler.httpGetData(A, e);
      if (!a) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(a);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      var t = a.nodeId,
        r = appCommands.getCommands(t);
      r
        ? e.sendOk(r)
        : (logger.log("fatal", r),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
    } catch {
      e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg);
    }
  }
  async uploadResult(A, e) {
    try {
      let P = reqHandler.httpPostData(A, e);
      if (!P) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(P);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      var t = P.cmdId,
        r = appCommands.getExecutingCommandById(t),
        a = !0;
      if (r)
        switch (r.cmdType) {
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_DEPLOY:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_START:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_STOP:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_RESTART:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_UNDEPLOY:
            P.cmdStatus !== 2 && (a = !1);
            break;
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_DELETE:
            if (P.cmdStatus !== 2) a = !1;
            else {
              var n = { appId: r.appId },
                p = await appMng.findAppBaseById(n.appId),
                R = {
                  appName: appMng.appsBaseInfo[p].appName,
                  appPort: appMng.appsBaseInfo[p].port,
                  isLoadApp: appMng.appsBaseInfo[p].isLoadApp,
                },
                d = require(__dir + "/lib/models/nginx/loadBalancer_mng");
              await serviceFindInterface.deleteApp(R).then(async function (m) {
                if (m) {
                  (await d.deleteLoadApp(R, function (f, N) {
                    f === 0 ? (a = !0) : (a = !1);
                  }),
                    await appMng.delAppBase(n, function (f, N) {
                      f === 0 ? (a = !0) : (a = !1);
                    }));
                  var i = Model.nodeProApp.findNodeIdByAppId(n.appId);
                  await Model.nodeProApp.delAppToNode(n.appId, i, function (f) {
                    f === 0 ? (a = !0) : (a = !1);
                  });
                } else a = !1;
              });
            }
            break;
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_BATCHDEPLOY:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_BATCHSTART:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_BATCHSTOP:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_BATCHRESTART:
          case publicFunc.enumDeployCommandResultType
            .APP_DEPLOYCOMMAND_RESULT_BATCHUNDEPLOY:
            for (var _ = P.cmdResults, s = 0; s < _.length; s++)
              if (_[s].cmdStatus !== 2) {
                a = !1;
                break;
              }
            break;
          default:
            break;
        }
      try {
        if (a === !0) {
          var g = appCommands.commandResults.getCommandResult(t);
          switch (
            (g.setStatus(
              publicFunc.enumDeployCommandStatus
                .NODE_DEPLOYCOMMAND_STATUS_SUCCEEDED,
            ),
            g.setMessage(P.message),
            r.cmdType)
          ) {
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_DEPLOY:
              // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
              if (r.cmdParam.projectType === 7) {
                await appMng.setProjectVersion({appId:r.appId, projectVersion:r.cmdParam.projectVersion}, function () {});
              }
              // end
              if (
                r.cmdParam.projectType ===
                publicFunc.enumProjectType.PROJECT_NGINX
              ) {
                var l = require(
                    __dir + "/lib/models/nginx/loadBalancer_mng.js",
                  ),
                  I = {};
                await l.getBalancer({ appId: r.appId }, function (i, f) {
                  I = f;
                });
                for (
                  var L = I.getNginxConfigModel(),
                    c = L.getUpstreamArray(),
                    s = 0;
                  s < c.length;
                  s++
                )
                  await serviceFindInterface.agentLoadApp({
                    appName: c[s].getName(),
                    nginxLocation: `${I.nodeIP}:${I.port}/${c[s].getName()}`,
                    netType: I.netType,
                  });
                (I.setAppStatus(1),
                  I.setTimestamp(parseInt(new Date().getTime() / 1e3)),
                  l.saveData());
              } else
                appMng.setAppDeploy(
                  { appId: r.appId, appDeployStatus: 1 },
                  function () {},
                );
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_START:
              var S = appMng.findAppBaseById(r.appId),
                u = appMng.appsBaseInfo[S];
              ((u.isFirstStart = "true"),
                u.setTimestamp(parseInt(new Date().getTime() / 1e3)),
                appMng.setAppStatus(
                  { appId: r.appId, appStatus: 1 },
                  function () {},
                ));
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_STOP:
              appMng.setAppStatus(
                { appId: r.appId, appStatus: 0 },
                function () {},
              );
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_RESTART:
              appMng.setAppStatus(
                { appId: r.appId, appStatus: 1 },
                function () {},
              );
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_UNDEPLOY:
              var n = { appId: r.appId },
                E = !1;
              if (
                (await appMng.getAppBaseById(n, async function (i, f) {
                  var N = require(
                    __dir + "/lib/models/nginx/loadBalancer_mng.js",
                  );
                  i !== 0
                    ? await N.getBalancer(n, function (M, T) {
                        M === 0
                          ? (E = !0)
                          : callback(1, "\u672A\u627E\u5230\u8BE5APP\uFF01");
                      })
                    : (appsBaseInfo = f);
                }),
                E)
              ) {
                var l = require(
                    __dir + "/lib/models/nginx/loadBalancer_mng.js",
                  ),
                  I = {};
                await l.getBalancer({ appId: r.appId }, function (T, O) {
                  I = O;
                });
                for (
                  var L = I.getNginxConfigModel(),
                    c = L.getUpstreamArray(),
                    s = 0;
                  s < c.length;
                  s++
                )
                  await serviceFindInterface.cancelAgentLoadApp({
                    appName: c[s].getName(),
                  });
                (I.setAppStatus(0), l.saveData());
              } else
                appMng.setAppDeploy(
                  { appId: r.appId, appDeployStatus: 0 },
                  function () {},
                );
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_DELETE:
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_BATCHDEPLOY:
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_BATCHSTART:
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_BATCHSTOP:
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_BATCHRESTART:
              break;
            case publicFunc.enumDeployCommandResultType
              .APP_DEPLOYCOMMAND_RESULT_BATCHUNDEPLOY:
              break;
            default:
              break;
          }
        } else {
          var g = appCommands.commandResults.getCommandResult(t);
          (g.setStatus(
            publicFunc.enumDeployCommandStatus.NODE_DEPLOYCOMMAND_STATUS_FAILED,
          ),
            g.setMessage(P.message));
        }
        (appCommands.removeCommandExecuting(t),
          e.sendOk("\u6307\u4EE4\u7ED3\u679C\u5904\u7406\u6210\u529F\uFF01"));
      } catch {
        e.sendErr("\u6307\u4EE4\u7ED3\u679C\u5904\u7406\u5931\u8D25\uFF01");
      }
    } catch {
      e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg);
    }
  }
  async uploadStatus(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await appMng.uploadStatus(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getSolutionId(A, e) {
    try {
      var o = fs.existsSync(__dir + "./../../../../config/common.json");
      if (o === !1) return;
      var t = fs
          .readFileSync(__dir + "./../../../../config/common.json")
          .toString("utf-8"),
        r = "";
      if (t.length === 0) {
        ((r = t + ": file data is null"), logger.log("fatal", r));
        return;
      }
      var a = JSON.parse(t);
      let n = a;
      n
        ? e.sendOk(n)
        : (logger.log("fatal", n),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
    } catch (n) {
      const p = resHandler.getErrorRes(n);
      (logger.log("fatal", p),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, p.TRY_CATCH_ERROR.msg));
    }
  }
  async getCmdStatus(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getCmdStatus(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async uploadPerformance(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.uploadPerformance(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getPerformanceLog(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      e.sendOk(null);
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getPerformance(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getPerformance(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getJSONs(A, e) {
    try {
      const { tenantId: _ } = A.oauthInfo;
      var o = fs.existsSync(nodeProAppCfgsDir);
      if (o === !1) return;
      var t = fs.readFileSync(nodeProAppCfgsDir).toString("utf-8"),
        r = "";
      if (t.length === 0) {
        ((r = nodeProAppCfgsDir + ": file data is null"),
          logger.log("fatal", r));
        return;
      }
      var a = JSON.parse(t),
        n = [];
      await nodeMng.getNodeList(_, function (s, g) {
        n = g;
      });
      var p = [];
      await appMng.getAppBaseList(_, function (s, g) {
        p = g;
      });
      var R = [];
      await Model.nginxMng.LoadBalancerMng.getBalancerInfoList(
        _,
        function (s, g) {
          R = g;
        },
      );
      var d = { nodeProApp: a, nodeList: n, appList: p, balancerList: R };
      d
        ? e.sendOk(d)
        : (logger.log("fatal", d),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
    } catch (_) {
      const s = resHandler.getErrorRes(_);
      (logger.log("fatal", s),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, s.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppBaseListData(A, e) {
    try {
      const { tenantId: o } = A.oauthInfo;
      await Model.app.getAppBaseList(o, function (t, r) {
        switch (t) {
          case 0: {
            e.sendOk(r);
            break;
          }
          default: {
            (logger.log("fatal", r), e.sendErr(t, r));
            break;
          }
        }
      });
    } catch (o) {
      const t = resHandler.getErrorRes(o);
      (logger.log("fatal", t),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, t.TRY_CATCH_ERROR.msg));
    }
  }
  async getAppStructure(A, e) {
    try {
      const { tenantId: r } = A.oauthInfo;
      var o = reqHandler.httpGetData(A, e);
      if (!o) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var t = util.isJSON(o);
      let a = /^\w{8,9}(-\w{4}){3}-\w{12}$/.test(o.appId);
      if (t === !1 || a === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getAppStructure(r, o, function (n, p) {
        switch (n) {
          case 0: {
            e.sendOk(p);
            break;
          }
          default: {
            (logger.log("fatal", p), e.sendErr(n, p));
            break;
          }
        }
      });
    } catch (r) {
      const a = resHandler.getErrorRes(r);
      (logger.log("fatal", a),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, a.TRY_CATCH_ERROR.msg));
    }
  }
  async getInformation(A, e) {
    try {
      const { tenantId: t } = A.oauthInfo;
      let r = reqHandler.httpGetData(A, e);
      if (!r) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(r);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getInformation(t, r, function (a, n) {
        switch (a) {
          case 0: {
            e.sendOk(n);
            break;
          }
          default: {
            (logger.log("fatal", n), e.sendErr(a, n));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async canDelete(A, e) {
    try {
      let t = reqHandler.httpGetData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      let r = /^\w{8,9}(-\w{4}){3}-\w{12}$/.test(t.appId);
      if (o === !1 || r === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.canDelete(t, function (a, n) {
        switch (a) {
          case 0: {
            e.sendOk(n);
            break;
          }
          default: {
            (logger.log("fatal", n), e.sendErr(a, n));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
  async getDisplayAppListStatus(A, e) {
    try {
      let t = reqHandler.httpPostData(A, e);
      if (!t) {
        (logger.log("fatal", errMsg.PARAM_IS_BLANK),
          e.sendErr(errMsg.PARAM_IS_BLANK.code, errMsg.PARAM_IS_BLANK.msg));
        return;
      }
      var o = util.isJSON(t);
      if (o === !1) {
        (logger.log("fatal", errMsg.PARAM_IS_INVALID),
          e.sendErr(errMsg.PARAM_IS_INVALID.code, errMsg.PARAM_IS_INVALID.msg));
        return;
      }
      await Model.nodeProApp.getDisplayAppListStatus(t, function (r, a) {
        switch (r) {
          case 0: {
            e.sendOk(a);
            break;
          }
          default: {
            (logger.log("fatal", a), e.sendErr(r, a));
            break;
          }
        }
      });
    } catch (t) {
      const r = resHandler.getErrorRes(t);
      (logger.log("fatal", r),
        e.sendErr(errMsg.TRY_CATCH_ERROR.code, r.TRY_CATCH_ERROR.msg));
    }
  }
}
module.exports = new AppController();
