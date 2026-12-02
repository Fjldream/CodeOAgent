const { enum_wsStatus } = require("../../../core/enums/enum_common"), userLoginAddressCache = require("../userLoginAddressCache/userLoginAddressCache").getInstance(), collectVariableMonitor = require("../CollectService/collectVariableMonitor").getInstance(), oauth_mng = require("../oauthService/index.js"), client = require("../../services/clientService"), checkTime = 10 * 1e3, pingTimeout = 10 * checkTime;
class WebSockerManager {
  constructor() {
    WebSockerManager.websocketMng = /* @__PURE__ */ new Map(), WebSockerManager.clientId_User = /* @__PURE__ */ new Map(), WebSockerManager.pingMap = /* @__PURE__ */ new Map(), this.runPingConnection();
  }
  init() {
  }
  static wsSend(e, t) {
    try {
      let s = WebSockerManager.websocketMng.get(e);
      s && s.readyState === enum_wsStatus.ready && s.send(JSON.stringify(t));
    } catch (s) {
      logger.log("error", s.message);
    }
  }
  saveWsConnection(e, t) {
    t.clientId = e, WebSockerManager.websocketMng.set(e, t);
  }
  async queryWsConnection(e) {
    // modified by jinlong.feng at 2026-11-09 运维中心权限改造
    if (!await require('../CollectService/monitorPermissions').recheck(e)) {
      collectVariableMonitor.deleteMonitorClient(e);
      require('../CollectService/monitorPermissions').remove(e);
      const socket = WebSockerManager.websocketMng.get(e);
      if (socket) socket.close(4403, 'PERMISSION_DENIED');
      return;
    }
    // end
    var s, i;
    let t = WebSockerManager.clientId_User.get(e);
    if (t) {
      let n = t.userId, l = t.clientIp, r = t.userAgent, o = await userLoginAddressCache.getUserLoginAddress(n), g = userLoginAddressCache.loginInfoIsExist(l, r, o);
      if (o && !g) {
        let u = { errorCode: -1001, type: "login", message: "该账号已在其他地方登录" };
        WebSockerManager.wsSend(e, u);
      } else if (!o) {
        let u = { errorCode: -1009, type: "login", message: "未找到登录信息,需重新登录" };
        WebSockerManager.wsSend(e, u);
      }
      (i = (s = WebSockerManager.pingMap) == null ? void 0 : s.set) == null || i.call(s, e, { timestamp: Date.now(), ...t });
    }
  }
  deleteWsConnection(e, t) {
    // modified by jinlong.feng at 2026-11-09 运维中心权限改造
    require('../CollectService/monitorPermissions').remove(e);
    // end
    WebSockerManager.websocketMng.delete(e);
    let s = WebSockerManager.clientId_User.get(e);
    if (s && t !== 1006) {
      let i = s.userId, n = s.userName, l = s.isMobile, r = s.clientIp, o = s.userAgent, g = true;
      for (const [u, d] of WebSockerManager.clientId_User) u !== e && d.userId === i && d.isMobile === l && d.clientIp === r && d.userAgent === o && (g = false);
      g && userLoginAddressCache.delUserLoginAddress(i, r, o).then(() => {
        logger.log("info", `用户 ${n} 退出`);
      });
    }
    collectVariableMonitor.deleteMonitorClient(e), WebSockerManager.clientId_User.delete(e);
  }
  async processWsDataFormClient(e, t, s, i) {
    try {
      logger.log("debug", `client message:${t}`);
      let n = typeof t == "object" ? t : JSON.parse(t);
      if (n.token) {
        let l = await oauth_mng.userInfo(n.token), r = l.userId, o = l.userName, g = await userLoginAddressCache.getUserLoginAddress(r);
        if (!userLoginAddressCache.loginInfoIsExist(s, i, g)) {
          let d = { errorCode: -1009, type: "login", message: "未找到token的登录地址,需重新登录" };
          return WebSockerManager.wsSend(e, d);
        }
        logger.log("info", `用户: ${o} 登入`), WebSockerManager.clientId_User.set(e, { userId: r, userName: o, userAgent: i, clientIp: s, token: `Bearer ${n.token}`, tenantId: n.tenantId }), WebSockerManager.pingMap.set(e, { timestamp: Date.now(), userId: r, userName: o, userAgent: i, clientIp: s, token: `Bearer ${n.token}`, tenantId: n.tenantId });
      } else {
        let l = { errorCode: -1010, type: "processWsData", message: "未知消息类型" };
        if (n.hasOwnProperty("type")) switch (n.type) {
          case "collect_variable_monitor":
              // modified by jinlong.feng at 2026-11-09 运维中心权限改造
              try {
                await require('../CollectService/monitorPermissions').check(e,n,WebSockerManager.clientId_User.get(e));
              } catch {
                collectVariableMonitor.deleteMonitorClient(e);
                require('../CollectService/monitorPermissions').remove(e);
                const socket = WebSockerManager.websocketMng.get(e);
                if (socket) socket.close(4403,'PERMISSION_DENIED');
                return;
              }
              // end

            collectVariableMonitor.handleMonitorClientMsg(e, WebSockerManager.websocketMng.get(e), n);
            break;
          default:
            return WebSockerManager.wsSend(e, l);
        }
        else return WebSockerManager.wsSend(e, l);
      }
    } catch (n) {
      logger.log("debug", n.message), WebSockerManager.wsSend(e, n.message);
    }
  }
  runPingConnection() {
    setInterval(async () => {
      for (let [e, t] of WebSockerManager.pingMap) console.log(t), Date.now() - t.timestamp > pingTimeout && (WebSockerManager.pingMap.delete(e), await client.releaseMultiSeatByUserName(t));
    }, checkTime);
  }
}
module.exports = WebSockerManager;
