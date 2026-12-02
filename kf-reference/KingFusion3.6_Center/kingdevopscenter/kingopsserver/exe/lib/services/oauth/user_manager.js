const UserAuthentic = require(__dir + "/lib/services/interface/user_authentic_interface"), enums = require(__dir + "/lib/services/common/public");
global.tokenMap = /* @__PURE__ */ new Map();
const db = require(__dir + "/core/dataSource/redisdb"), errMsg = require(__dir + "/lib/config/state/error-message"), MULTI_LOGIN_FALSE = "0";
class UserManager {
  constructor() {
    this.vaildToken = "";
  }
  getToken() {
    return this.vaildToken;
  }
  async getAccessToken(n, t) {
    var r = this, e = await UserAuthentic.getUserToken("password", n);
    if (e.err) t(e.err, n.username, null);
    else {
      var i = await UserAuthentic.queryUserInfo(e.access_token);
      if (i.err) t(i.err, n.username, null);
      else {
        var a = JSON.parse(i);
        if (a.userType === "04") {
          let u = `{"status":${errMsg.USER_NO_ACCESS.code},"msg":"${errMsg.USER_NO_ACCESS.msg}"}`;
          t(u, null);
          return;
        }
        let s = parseInt(e.expires_in * 1e3), l = r.resolvingDate(a.oauth.expires_in - s);
        switch (r.token = { userID: a.userId, createTime: l, validity: s, refresh_token: e.refresh_token, tenantId: a.tenantId }, global.tokenMap.set(e.access_token, r.token), r.vaildToken = e.access_token, e.isFirstLogin = a.isFirstLogin, e.userId = a.userId, a.userType) {
          case enums.enumUserType.SUPER_ADMINISTRATOR:
            t("超级管理员不允许登录此系统", null);
            break;
          // modified by jinlong.feng at 2026-11-09 运维中心权限改造
case enums.enumUserType.ORDINARY_USER:
  e.userType = enums.enumUserType.ORDINARY_USER;
  e.tenantId = a.tenantId;
  e.userName = a.userName;
  t(null, e);
  break;
// end
          case enums.enumUserType.SYSTEM_ADMINISTRATOR:
            e.userType = enums.enumUserType.SYSTEM_ADMINISTRATOR, e.tenantId = a.tenantId, e.userName = a.userName, t(null, e);
            break;
          case enums.enumUserType.SYSTEM_SECONDARY_TYPE:
            e.userType = enums.enumUserType.SYSTEM_SECONDARY_TYPE, e.tenantId = a.tenantId, e.userName = a.userName, t(null, e);
            break;
          default:
            break;
        }
      }
    }
  }
  getValidToken(n, t) {
    var r = this, e = r.tokenValidityCheck(n);
    e || UserAuthentic.getNewTokenbyRefreshToken(n, function(i) {
      t(i);
    });
  }
  tokenValidCheck(n) {
    var t = parseInt((/* @__PURE__ */ new Date()).getTime()), r = global.tokenMap.get(n);
    if (r) {
      var e = parseInt(new Date(r.createTime).getTime()), i = r.validity;
      return !(t - e > i);
    } else return false;
  }
  async tokenInValid(n) {
    var t = this, r = {}, e = parseInt((/* @__PURE__ */ new Date()).getTime() / 1e3), i = global.tokenMap.get(n);
    if (i) {
      var a = parseInt(new Date(i.createTime).getTime() / 1e3), s = i.validity;
      e - a > s ? r.status = false : (r.status = true, r.userId = i.userID, r.tenantId = i.tenantId);
    } else r.status = false;
    return r;
  }
  async multiLoginStatus(n, t) {
    let r = this, e = {}, i = n.tenantId;
    if (await r.judgeMultiLogin(i)) return e.status = 0, t(null, e);
    let s = `${n.clientId}_${n.userId}`, l = db.getClient(), u = db.getRedisKey("multiLogin", s);
    if (!await l.exists(u).then(function(T) {
      return T !== 0;
    }).catch()) return e.status = 0, t(null, e);
    let o = await l.hgetall(u);
    return o.ip === n.ip ? o.userAgent === n.userAgent ? e.status = 0 : e.status = 1 : (e.status = 2, e.ip = o.ip, e.time = o.time), logger.log("info", "AccessToken loaded."), t(null, e);
  }
  async multiChoice(n, t) {
    var r = await UserAuthentic.setMultiChoice(n);
    r.err ? t(r.err, null) : t(null, "重新载入/退出登录成功！");
  }
  resolvingDate(n) {
    let t = new Date(n), r = t.getMonth() + 1 < 10 ? "0" + (t.getMonth() + 1) : t.getMonth() + 1, e = t.getDate() < 10 ? "0" + t.getDate() : t.getDate(), i = t.getHours() < 10 ? "0" + t.getHours() : t.getHours(), a = t.getMinutes() < 10 ? "0" + t.getMinutes() : t.getMinutes(), s = t.getSeconds() < 10 ? "0" + t.getSeconds() : t.getSeconds();
    return t.getFullYear() + "-" + r + "-" + e + " " + i + ":" + a + ":" + s;
  }
  async judgeMultiLogin(n) {
    return new Promise(async (t, r) => {
      let e = true, i = `${n}`, a = db.getClient(), s = db.getRedisKey("multiLoginStatus", i);
      if (!await a.exists(s).then(function(g) {
        return g !== 0;
      }).catch()) {
        t(e);
        return;
      }
      (await a.hgetall(s)).status === MULTI_LOGIN_FALSE && (e = false), t(e);
    });
  }
  async getSDAccessToken(n, t, r) {
    try {
      var e = this;
      let i = await UserAuthentic.getUserpwd(n);
      if (!i[0]) return logger.log("error", "getSDAccessToken === 获取用户密码失败" + JSON.stringify(i)), r({ status: errMsg.USER_NOT_EXITS.code, msg: errMsg.USER_NOT_EXITS.msg }, null);
      let a = i[1].data.msg, s = await UserAuthentic.getUserToken("password", { username: n, password: a, userAgent: t });
      if (s.err) return r(s.err, userLoginInfo.username, null);
      let l = await UserAuthentic.queryUserInfo(s.access_token);
      if (l.err) return r(l.err, userLoginInfo.username, null);
      let u = JSON.parse(l);
      if (u.userType === "04") {
        let T = `{"status":${errMsg.USER_NOT_EXITS.code},"msg":"${errMsg.USER_NO_ACCESS.msg}"}`;
        return r(T, null);
      }
      let g = parseInt(s.expires_in * 1e3), o = e.resolvingDate(u.oauth.expires_in - g);
      switch (e.token = { userID: u.userId, createTime: o, validity: g, refresh_token: s.refresh_token, tenantId: u.tenantId }, global.tokenMap.set(s.access_token, e.token), e.vaildToken = s.access_token, s.isFirstLogin = u.isFirstLogin, s.userId = u.userId, u.userType) {
        case enums.enumUserType.SUPER_ADMINISTRATOR:
          r("超级管理员不允许登录此系统", null);
          break;
        // modified by jinlong.feng at 2026-11-09 运维中心权限改造
case enums.enumUserType.ORDINARY_USER:
  s.userType = enums.enumUserType.ORDINARY_USER;
  s.tenantId = u.tenantId;
  s.userName = u.userName;
  r(null, s);
  break;
// end
        case enums.enumUserType.SYSTEM_ADMINISTRATOR:
          s.userType = enums.enumUserType.SYSTEM_ADMINISTRATOR, s.tenantId = u.tenantId, s.userName = u.userName, r(null, s);
          break;
        case enums.enumUserType.SYSTEM_SECONDARY_TYPE:
          s.userType = enums.enumUserType.SYSTEM_SECONDARY_TYPE, s.tenantId = u.tenantId, s.userName = u.userName, r(null, s);
          break;
        default:
          break;
      }
    } catch (i) {
      return logger.log("error", "==getSDAccessToken error" + i.message), r({ status: errMsg.SERVER_ERROR.code, msg: errMsg.SERVER_ERROR.msg });
    }
  }
}
module.exports = new UserManager();
