const request = require("request").defaults({ rejectUnauthorized: !1 }),
  os = require("os"),
  querystring = require("querystring"),
  commonPub = require(__dir + "/lib/services/common/public");
class ProjectUtil {
  constructor() {}
  async isExistProjectName(a, e) {
    return new Promise(function (r, o) {
      var n = e,
        i = "api/v1/isExistProjectName",
        t = `${a}/${i}`,
        s = {
          url: t + "?" + querystring.stringify(n),
          json: !0,
          path: i,
          method: "GET",
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            Connection: "keep-alive",
          },
        };
      request(s, function (c, p) {
        c ? o(c) : r(p.body);
      });
    });
  }
  async publishProjectBegin(a, e) {
    let r = this.getProjectStorageDir(
      e.projectType,
      e.projectId,
      e.projectVersion,
    );
    return new Promise(function (o, n) {
      e.projectDir = r;
      var i = e,
        t = "api/v1/publishProjectBegin",
        s = `${a}/${t}`,
        c = {
          url: s,
          json: !0,
          path: t,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: i,
        };
      request(c, function (p, u) {
        p ? n(p) : o(u.body);
      });
    });
  }
  async publishProjectEnd(a, e) {
    return new Promise(function (r, o) {
      var n = { projectId: e.projectId, projectVersion: e.projectVersion },
        i = "api/v1/publishProjectEnd",
        t = `${a}/${i}`,
        s = {
          url: t,
          json: !0,
          path: i,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: n,
        };
      request(s, function (c, p) {
        c ? o(c) : r(p.body);
      });
    });
  }
  getProjectStorageDir(a) {
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    if (a.projectType === commonPub.enumProjectType.PROJECT_AI_CLIENT) {
      if (![a.tenantId, a.projectId].every(value => value != null && /^[A-Za-z0-9_-]{1,128}$/.test(String(value))) || !/^[a-f0-9]{32}$/.test(a.projectVersion)) throw Error("无效的智能客户端发布版本");
      return `sdb/${a.tenantId}/kingaiclient/${a.projectId}/${a.projectVersion}`;
    }
    // end
    var e = a.tenantId,
      r = a.solutionId,
      o = a.projectId,
      n = a.projectType,
      i = a.projectVersion;
    let t;
    switch (n) {
      case commonPub.enumProjectType.PROJECT_CALCULATION: {
        t = "kingcalculation";
        break;
      }
      case commonPub.enumProjectType.PROJECT_CLIENT: {
        t = "kingclient";
        break;
      }
      case commonPub.enumProjectType.PROJECT_COLLECTION: {
        t = "kingioserver";
        break;
      }
      case commonPub.enumProjectType.PROJECT_DBCONNECTOR: {
        t = "kingdbconnector";
        break;
      }
      case commonPub.enumProjectType.PROJECT_DB: {
        t = "kingdb";
        break;
      }
      case commonPub.enumProjectType.PROJECT_IOSERVER: {
        t = "kingioserver";
        break;
      }
      case commonPub.enumProjectType.PROJECT_NGINX: {
        t = "kingnginx";
        break;
      }
      case commonPub.enumProjectType.PROJECT_KIO: {
        t = "kio";
        break;
      }
      case commonPub.enumProjectType.PROJECT_ALARMCAL: {
        t = "kingalarm";
        break;
      }
    }
    var s = "";
    return (
      n === commonPub.enumProjectType.PROJECT_NGINX
        ? (s = `sdb/${e}/${t}/${o}/`)
        : (s = `sdb/${e}/${t}/${o}/`),
      s
    );
  }
  getExecStorageDir(a, e) {
    let r;
    switch (a) {
      case commonPub.enumProjectType.PROJECT_CALCULATION: {
        r = "kingcalculation";
        break;
      }
      case commonPub.enumProjectType.PROJECT_CLIENT: {
        r = "kingclient";
        break;
      }
      case commonPub.enumProjectType.PROJECT_COLLECTION: {
        r = "kingioserver";
        break;
      }
      case commonPub.enumProjectType.PROJECT_DBCONNECTOR: {
        r = "kingdbconnector";
        break;
      }
      case commonPub.enumProjectType.PROJECT_DB: {
        r = "kingdb";
        break;
      }
      case commonPub.enumProjectType.PROJECT_IOSERVER: {
        r = "kingioserver";
        break;
      }
      case commonPub.enumProjectType.PROJECT_NGINX: {
        r = "kingnginx";
        break;
      }
      case commonPub.enumProjectType.PROJECT_KIO: {
        r = "kio";
        break;
      }
      case commonPub.enumProjectType.PROJECT_ALARMCAL: {
        r = "kingalarm";
        break;
      }
    }
    var o = 1,
      n = os.platform();
    n === "win32" && (o = 0);
    var i = "linux";
    o === 0 && (i = "windows");
    let t = `kingexedb/${r}/`;
    return (
      console.log(
        `\u53EF\u6267\u884C\u7A0B\u5E8F\u4E0B\u8F7D\u8DEF\u5F84(\u6587\u4EF6\u670D\u52A1)\uFF1A${t}`,
      ),
      t
    );
  }
  getImageStorageDir(a) {
    let e = "",
      r = "";
    if (a === 0) r = "dockerimagedb/base/x86_64/linux";
    else {
      switch (a) {
        case 1:
          e = "mongodb";
          break;
        case 2:
          e = "postgresql";
          break;
        case 3:
          e = "redis";
          break;
        case 4:
          e = "timescaledb";
          break;
        case 5:
          e = "mqtt";
          break;
        case 6:
          e = "nginx";
          break;
      }
      var o = os.platform();
      o === "linux"
        ? (r = `dockerimagedb/third/x86/linux/${e}`)
        : (r = `valuepackage/${e}`);
    }
    return (
      console.log(
        `\u955C\u50CF\u4E0B\u8F7D\u8DEF\u5F84(\u6587\u4EF6\u670D\u52A1)\uFF1A${r}`,
      ),
      r
    );
  }
}
module.exports = new ProjectUtil();
