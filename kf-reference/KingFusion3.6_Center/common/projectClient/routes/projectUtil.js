const request = require("request").defaults({ rejectUnauthorized: !1 }),
  querystring = require("querystring");
class ProjectUtil {
  constructor() {}
  async checkPublishProject(t, e, r, a) {
    return new Promise(function (i, d) {
      var g = a,
        o = "api/v1/checkPublishProject",
        n = "";
      t === 0 ? (n = "http://" + e + "/" + o) : (n = "https://" + e + "/" + o);
      var s = {
        url: n + "?" + querystring.stringify(g),
        json: !0,
        path: o,
        method: "GET",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          Authorization: "Bearer " + r,
          Connection: "keep-alive",
        },
      };
      request(s, function (c, u) {
        c ? d(c) : i(u.body);
      });
    });
  }
  async publishProjectBegin(t, e, r, a) {
    let i = this.getProjectStorageDir(
      a.projectType,
      a.projectId,
      a.projectVersion,
      a.tenantId,
    );
    return new Promise(function (d, g) {
      a.projectDir = i;
      var o = a,
        n = "api/v1/publishProjectBegin",
        s = "";
      t === 0 ? (s = "http://" + e + "/" + n) : (s = "https://" + e + "/" + n);
      var c = {
        url: s,
        json: !0,
        path: n,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + r,
        },
        body: o,
      };
      request(c, function (u, l) {
        u ? g(u) : d(l.body);
      });
    });
  }
  async publishProjectEnd(t, e, r, a) {
    return new Promise(function (i, d) {
      var g = { projectId: a.projectId, projectVersion: a.projectVersion },
        o = "api/v1/publishProjectEnd",
        n = "";
      t === 0 ? (n = "http://" + e + "/" + o) : (n = "https://" + e + "/" + o);
      var s = {
        url: n,
        json: !0,
        path: o,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + r,
        },
        body: g,
      };
      request(s, function (c, u) {
        c ? d(c) : i(u.body);
      });
    });
  }
  getProjectStorageDir(t, e, r, a) {
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    if (t === 7) {
      if (![a, e].every(value => value != null && /^[A-Za-z0-9_-]{1,128}$/.test(String(value))) || !/^[a-f0-9]{32}$/.test(r)) throw Error("无效的智能客户端发布版本");
      return `sdb/${a}/kingaiclient/${e}/${r}`;
    }
    // end
    let i;
    switch (t) {
      case 0: {
        i = "kingcalculation";
        break;
      }
      case 1: {
        i = "kingclient";
        break;
      }
      case 2: {
        i = "kingio";
        break;
      }
      case 3: {
        i = "kingdbconnector";
        break;
      }
      case 4: {
        i = "kingdb";
        break;
      }
      case 5: {
        i = "kingioserver";
        break;
      }
    }
    return `sdb/${a}/${i}/${e}`;
  }
  getExecStorageDir(t, e) {
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    if (t === 7) return "kingexedb/kingaiclient";
    // end
    let r;
    switch (t) {
      case 0: {
        r = "kingcalculation";
        break;
      }
      case 1: {
        r = "kingclient";
        break;
      }
      case 2: {
        r = "kingio";
        break;
      }
      case 3: {
        r = "kingdbconnector";
        break;
      }
      case 4: {
        r = "kingdb";
        break;
      }
      case 5: {
        r = "kingioserver";
        break;
      }
    }
    return `exedb/${r}/x86/linux/${e}`;
  }
  getImageStorageDir(t) {
    let e = "",
      r = "";
    if (t === 0) r = "imagedb/base/x86/linux";
    else {
      switch (t) {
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
      }
      r = `imagedb/third/x86/linux/${e}`;
    }
    return r;
  }
  getProxyNodeId() {
    var e = require("../../../../config/nodeRegister.json").nodeInfo.nodeId;
    return e;
  }
  getProxyNodeName() {
    var e = require("../../../../config/nodeRegister.json").nodeInfo.nodeName;
    return e;
  }
}
module.exports = new ProjectUtil();
