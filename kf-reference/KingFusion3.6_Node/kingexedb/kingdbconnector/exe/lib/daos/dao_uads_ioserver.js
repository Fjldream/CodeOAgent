const uuid = require("uuid"),
  fs = require("fs"),
  mqtt = require("mqtt"),
  redis = require("ioredis"),
  CryptoJS = require("crypto-js"),
  { kdb_util } = require("../../core/utils"),
  { common: commonEnums } = require("../../core/enums"),
  kiowindows_key = commonEnums.enum_kiowindows_key,
  kiolinux_key = commonEnums.enum_kiolinux_key;
let mqttDataCallBack = new Map();
// modified by jinlong.feng at 2026-12-13 旧工程运行链路复验
const request = require("request");
const { performance } = require("perf_hooks");
const connectorConfig = require("../../config/config_app.json");

// The caller has a 3 s deadline. Reserve time for returning through the connector.
// Only this Linux read endpoint is idempotent. A restarted listener can close an
// accepted socket or reject the next connection before it starts accepting again.
function readLinuxRealtime(url, token, body, callback) {
  const started = performance.now();
  const budget = Math.min(2750, Number(connectorConfig.timeout) * 1000 || 2750);
  const retryDelay = 250;
  let firstError;
  let retryTimer;
  let pending;
  let finished = false;
  const deadline = setTimeout(() => finish("ETIMEDOUT"), budget);

  function finish(reason, response) {
    if (finished) return;
    finished = true;
    clearTimeout(deadline);
    clearTimeout(retryTimer);
    if (pending) pending.abort();
    if (firstError || reason) {
      const elapsed = Math.round(performance.now() - started);
      const outcome = reason || "recovered";
      logger.log("warn", `Linux IO realtime read: retry=${firstError || "none"} result=${outcome} ms=${elapsed}`);
    }
    callback(reason ? new Error(reason) : null, response);
  }

  function receive(error, response, result) {
    if (finished) return;
    pending = null;
    const remaining = budget - (performance.now() - started);
    if (remaining <= 0) return finish("ETIMEDOUT");
    if (error) {
      const transient = error.code === "ECONNRESET" || error.code === "ECONNREFUSED";
      if (transient && !response && !firstError && remaining > retryDelay + 50) {
        firstError = error.code;
        retryTimer = setTimeout(read, retryDelay);
        return;
      }
      return finish(transient ? error.code : "IO_TRANSPORT_ERROR");
    }
    if (!response || response.statusCode !== 200) return finish("IO_HTTP_ERROR");
    // Linux returns a message type in code (including 7 for a successful read).
    if (result && (Number(result.code) < 0 || [401, 403].includes(Number(result.code)) ||
        (result.errorCode != null && Number(result.errorCode) !== 0)))
      return finish("IO_READ_REJECTED");
    if (!result || !Array.isArray(result.data) || result.data.some(item => !item || !item.tagName))
      return finish("IO_INVALID_RESPONSE");
    finish(null, result);
  }

  function read() {
    if (finished) return;
    const remaining = Math.floor(budget - (performance.now() - started));
    if (remaining <= 0) return finish("ETIMEDOUT");
    pending = request({
      url: encodeURI(url),
      method: "POST",
      json: true,
      body,
      timeout: remaining,
      headers: { "content-type": "application/json", Authorization: token || "", token: token || "" },
      insecureHTTPParser: true
    }, receive);
  }

  read();
}
// end
class IoserverUADSDao {
  constructor() {
    ((this.emqxHandle = null),
      (this.redisHandle = null),
      (this.Authorization = null),
      (this.realValueCallback = null));
  }
  static createConnection(e, t) {
    let r = {
        connectTimeout: e.curDataSourceInfo.timeOut || 3e3,
        username: e.emqxUserName,
        password: e.emqxPassword,
        ip: e.curDataSourceInfo.emqx_ip,
        port: e.curDataSourceInfo.emqx_port
      },
      a = "mqtt://" + r.ip + ":" + r.port;
    if (
      ((this.emqxHandle = mqtt.connect(a, r)),
      e.curDataSourceInfo.getVariableListMethod == "redis" && (this.redisHandle = this.redisConnection(e)),
      this.realDataWatcher(this.emqxHandle, e),
      e.curDataSourceInfo.getVariableListMethod != "restful" &&
        e.curDataSourceInfo.setVariableValueMethod != "restful")
    ) {
      t(null, this);
      return;
    }
    if (e.curDataSourceInfo.dataChannel == "KingIOServerLinux") {
      t(null, this);
      return;
    }
    let l = {
      ip: e.curDataSourceInfo.restful_ip,
      port: e.curDataSourceInfo.restful_port,
      username: e.username,
      password: CryptoJS.MD5(e.password).toString(CryptoJS.enc.Hex)
    };
    this._getConfigToken(e, l, t);
  }
  static async _getConfigToken(e, t, r) {
    try {
      let a = !1,
        l = e.curDataSourceInfo.name,
        s = e.curDataSourceInfo.restful_ip,
        c = e.curDataSourceInfo.restful_port,
        d = global.uadsToken[l];
      return (
        d && (a = await this._validToken(s, c, d)),
        !a && ((d = await this.kioLogin(t)), !d)
          ? r("\u901A\u8FC7kio\u83B7\u53D6token\u5931\u8D25")
          : ((global.uadsToken[l] = d),
            fs.writeFileSync(tokenFilePath, JSON.stringify(global.uadsToken)),
            r(null, this))
      );
    } catch (a) {
      logger.log("error", "_getConfigToken error -> " + a);
    }
  }
  static async _validToken(e, t, r) {
    let a = !0,
      l = `http://${e}:${t}/api/v1/heartbeat`,
      s = await kdb_util.httpPostSync(l, r, {});
    return ((!s || s.code != 0) && (logger.log("info", "token\u6821\u9A8C\u5931\u8D25"), (a = !1)), a);
  }
  static redisConnection(e) {
    let t = new redis({
      port: e.curDataSourceInfo.redis_port,
      host: e.curDataSourceInfo.redis_ip,
      password: e.redisPassword,
      db: 0,
      maxRetriesPerRequest: null,
      retryStrategy(r) {
        return (
          console.log("redis \u8FDE\u63A5\u5C1D\u8BD5\u91CD\u8FDE\uFF0C\u91CD\u8FDE\u6B21\u6570" + r),
          r > 10 ? null : Math.min(r * 50, 2e3)
        );
      },
      reconnectOnError(r) {
        return [
          "READONLY",
          "ECONNREFUSED",
          "ECONNRESET",
          "ETIMEOUT",
          "ENETUNREACH",
          "EHOSTUNREACH",
          "EPIPE"
        ].includes(r.code);
      }
    });
    return (
      t.on("connect", () => {
        console.log("redis \u8FDE\u63A5\u6210\u529F");
      }),
      t.on("error", (r) => {
        console.log("redis \u9519\u8BEF\uFF1A", r);
      }),
      t.on("reconnecting", () => {
        console.log("redis \u91CD\u8FDE");
      }),
      t.on("end", () => {
        console.log("redis \u8FDE\u63A5\u65AD\u5F00");
      }),
      t
    );
  }
  static async kioLogin(e) {
    let t = `http://${e.ip}:${e.port}/api/v1/login`,
      r = { username: e.username, password: e.password },
      a = await kdb_util.httpPostSync(t, "", r);
    return !a || a.code != 0
      ? (logger.log(
          "error",
          `kio\u767B\u5F55\u8BF7\u6C42\u62A5\u9519 => \u767B\u5F55\u54CD\u5E94\u4E3A\uFF1A${JSON.stringify(a)}`
        ),
        null)
      : a.data.Authorization;
  }
  static mqttConnection(e) {
    let t = {
        connectTimeout: e.curDataSourceInfo.timeOut || 3e3,
        username: e.emqxUserName,
        password: e.emqxPassword,
        ip: e.curDataSourceInfo.emqx_ip,
        port: e.curDataSourceInfo.emqx_port
      },
      r = "mqtt://" + t.ip + ":" + t.port;
    return mqtt.connect(r, t);
  }
  static checkConnection(e, t, r) {
    if (!t || !t.emqxHandle) {
      let i = this.mqttConnection(e);
      t.emqxHandle = i;
    }
    if (
      e.curDataSourceInfo.getVariableListMethod != "restful" &&
      e.curDataSourceInfo.setVariableValueMethod != "restful"
    ) {
      r(t);
      return;
    }
    if (e.curDataSourceInfo.dataChannel == "KingIOServerLinux") {
      r(t);
      return;
    }
    let a = e.curDataSourceInfo.restful_ip,
      l = e.curDataSourceInfo.restful_port,
      s = e.curDataSourceInfo.name,
      c = global.uadsToken[s];
    if (!a || !l || !c) {
      r(null);
      return;
    }
    let d = `http://${a}:${l}/api/v1/heartbeat`;
    kdb_util.httpPostAsync(d, c, {}, (i, u) => {
      if (i || u.code == -1) {
        r(null);
        let n = `http://${a}:${l}/api/v1/logout`;
        kdb_util.httpPostAsync(n, c, {}, (o, f) => {});
      } else r(t);
    });
  }
  static getRealDataRestful(e, t, r, a) {
    let l = e.curDataSourceInfo.restful_ip,
      s = e.curDataSourceInfo.restful_port,
      c = e.curDataSourceInfo.name,
      d = global.uadsToken[c];
    if (!l || !s) {
      a("uads\u6570\u636E\u6E90\u8FDE\u63A5\u5F02\u5E38 ,restful\u53C2\u6570\u914D\u7F6E\u9519\u8BEF\uFF01");
      return;
    }
    let i = null,
      u = !1;
    if (e.curDataSourceInfo.dataChannel == "KingIOServerLinux")
      ((i = `http://${l}:${s}/api/v1/realtimeVarInfo`), (u = !0));
    else {
      if (!d) {
        a("uads \u6570\u636E\u6E90kio Authorization\u5F02\u5E38\uFF01");
        return;
      }
      i = `http://${l}:${s}/api/v1/batchrealvalue`;
    }
    let n = [];
    for (let f = 0; f < r.length; f++) {
      let D = { N: r[f] };
      n.push(D);
    }
    let o = { objs: n };
    // modified by jinlong.feng at 2026-12-13 旧工程运行链路复验
    const postRead = u ? readLinuxRealtime : kdb_util.httpPostAsync.bind(kdb_util);
    postRead(i, d, o, (f, D) => {
      // end
      let m = D ? D.data : [],
        g = [];
      if (u)
        for (let S = 0; S < m.length; S++) {
          let p = { N: m[S].tagName, V: m[S].tagValue, T: m[S].timeStamp, Q: m[S].quality };
          g.push(p);
        }
      a(f, u ? g : m);
    });
  }
  static getRealDataMqtt(e, t, r, a) {
    if (!e.curDataSourceInfo.IOProjectID) {
      a(
        "uads\u6570\u636E\u6E90\u8FDE\u63A5\u5F02\u5E38 ,\u5DE5\u7A0BID\u53C2\u6570\u914D\u7F6E\u9519\u8BEF\uFF01"
      );
      return;
    }
    let l = e.curDataSourceInfo.IOProjectID,
      s = null,
      c = null;
    e.curDataSourceInfo.dataChannel == "KingIOServerLinux"
      ? ((s = `query_S_KIOL_${l}`), (c = `query_result_S_KIOL_${l}_${e.curDataSourceInfo.name}`))
      : ((s = `query_${l}`), (c = `query_result_${l}_${e.curDataSourceInfo.name}`));
    let d = kdb_util.generateRondomNumber(9),
      i = { Type: 1, Qid: d, WhoQ: e.curDataSourceInfo.name, ObjNs: r, PNs: { 4: "V", 5: "T", 6: "Q" } };
    ((!t || !t.emqxHandle) && (t.emqxHandle = this.mqttConnection(e)),
      mqttDataCallBack.set(d, (u, n) => {
        if (u) {
          a(`\u67E5\u8BE2\u5B9E\u65F6\u6570\u636E\u5931\u8D25:${u}`);
          return;
        }
        if (r.length == 0) {
          a(null, []);
          return;
        }
        let o = n.data,
          f = [],
          D = [],
          m = [];
        for (let g = 0; g < o.length; g++) {
          let S = o[g];
          (r.includes(S.N) && m.push(S), D.push(S.N));
        }
        for (let g = 0; g < r.length; g++)
          if (!D.includes(r[g])) {
            let S = { N: r[g], V: null, Q: null, T: null };
            f.push(S);
          }
        (f.length > 0 && m.push(...f), a(null, m));
      }),
      t.emqxHandle.subscribe(c, { qos: 2 }, (u) => {
        if (u) {
          (logger.log("error", "***getRealDataMqtt ,Subscribe topic Failed is\uFF1A" + c), a(u));
          return;
        }
        t.emqxHandle.publish(s, JSON.stringify(i), (n) => {
          n && (logger.log("error", "***getRealDataMqtt ,public topic Failed is\uFF1A" + s), a(n));
        });
      }));
  }
  static async getRealDataRedis(e, t, r, a) {
    let l = e.curDataSourceInfo.IOProjectName,
      s = e.curDataSourceInfo.IOProjectID,
      c = e.curDataSourceInfo.dataChannel;
    if (!l || !s || !c) {
      a("\u6570\u636E\u6E90\u914D\u7F6E\u9519\u8BEF\uFF0C\u8BF7\u68C0\u67E5IOProjectName\u53C2\u6570\uFF01");
      return;
    }
    let d = [];
    for (let i = 0; i < r.length; i++) {
      let u = "";
      c == "KingIOServerWindows3.8" || c == "KingIOServerWindow3.8"
        ? (u = l + ":realvalue:" + r[i])
        : (u = "kiol_" + s + "_" + l + ":realvalue:" + r[i]);
      let { err: n, replyData: o } = await t._getRedisData(t.redisHandle, u);
      if (n && n.includes("Connection is closed")) {
        a("redis \u8FDE\u63A5\u9519\u8BEF\uFF0C" + n);
        let f = t.redisConnection(e);
        t.redisHandle = f;
        return;
      }
      o ? ((o.N = r[i]), d.push(o)) : d.push({ N: r[i], V: null, T: null, Q: null });
    }
    a(null, d);
  }
  static _getRedisData(e, t) {
    return new Promise((r, a) => {
      e.get(t, function (l, s) {
        if (l || !s) {
          (logger.log(
            "error",
            "Redis\u67E5\u8BE2\u5B9E\u65F6\u6570\u636E\u5931\u8D25,key\u503C\u4E3A " + t + " error: " + l
          ),
            r({ err: l == null ? void 0 : l.message }));
          return;
        }
        let c = {};
        try {
          c = JSON.parse(s);
        } catch {
          c = {};
        }
        r({ err: null, replyData: c });
      });
    });
  }
  static modifyTagsRestful(e, t, r, a) {
    let l = e.curDataSourceInfo.restful_ip,
      s = e.curDataSourceInfo.restful_port,
      c = e.curDataSourceInfo.name,
      d = global.uadsToken[c];
    if (!l || !s) {
      a("uads\u6570\u636E\u6E90\u8FDE\u63A5\u5F02\u5E38 ,restful\u53C2\u6570\u914D\u7F6E\u9519\u8BEF\uFF01");
      return;
    }
    let i = `http://${l}:${s}/api/v1/realvariables`,
      u = { objs: r };
    if (e.curDataSourceInfo.dataChannel == "KingIOServerLinux")
      ((u.writeTime = kdb_util.getNowDTStrMill()),
        (u.PVs = { V: 0, T: 0, Q: 192 }),
        (u.username = ""),
        (u.password = ""));
    else if (!d) {
      a("uads \u6570\u636E\u6E90kio Authorization\u5F02\u5E38\uFF01");
      return;
    }
    kdb_util.httpPostAsync(i, d, u, (n, o) => {
      if (n || o.code != 0) return a("\u4E0B\u5199\u5931\u8D25:" + JSON.stringify(o));
      a(n, o ? o.data : {});
    });
  }
  static modifyTagsMqtt(e, t, r, a) {
    if (!e.curDataSourceInfo.IOProjectID) {
      a(
        "uads\u6570\u636E\u6E90\u8FDE\u63A5\u5F02\u5E38 ,\u5DE5\u7A0BID\u53C2\u6570\u914D\u7F6E\u9519\u8BEF\uFF01"
      );
      return;
    }
    let l = e.curDataSourceInfo.IOProjectID,
      s = kdb_util.generateRondomNumber(9),
      c = {
        Writer: e.curDataSourceInfo.name,
        WriteTime: kdb_util.getNowDTStrMill(),
        Qid: s,
        Objs: [],
        PNs: { 1: "V", 2: "T", 3: "Q" },
        PVs: { 1: 0, 2: "2020-01-01 00:00:00.000", 3: 192 }
      },
      d = e.curDataSourceInfo.dataChannel,
      i = null,
      u = null;
    if (d == "KingIOServerLinux") {
      ((i = `setdata_S_KIOL_${l}`),
        (u = `setdata_result_S_KIOL_${l}_${e.curDataSourceInfo.name}`),
        (c.Username = e.username));
      let n = "12345",
        o = CryptoJS.MD5(`${e.password}${n}`).toString(CryptoJS.enc.Hex);
      c.Password = `${o}${n}`;
    } else ((i = `setdata_${l}`), (u = `setdata_result_${l}_${e.curDataSourceInfo.name}`));
    (!t || !t.emqxHandle) && (t.emqxHandle = this.mqttConnection(e));
    for (let n = 0; n < r.length; n++) {
      let o = r[n],
        f = { N: o.N, 1: o.V, 2: o.T, 3: 192 };
      c.Objs.push(f);
    }
    (mqttDataCallBack.set(s, (n, o) => {
      if (n) {
        a(`\u6570\u636E\u4E0B\u5199\u5931\u8D25:${n}`);
        return;
      }
      if (o.Result == "ok" || o.Code == 0) return a(null, o);
      o.Result == "all error" || o.Code == -1
        ? a("\u6570\u636E\u4E0B\u5199\u5931\u8D25:" + JSON.stringify(o))
        : o.Result == "some ok"
          ? a("\u90E8\u5206\u6570\u636E\u4E0B\u5199\u6210\u529F" + JSON.stringify(o))
          : a("\u6570\u636E\u4E0B\u5199\u5F02\u5E38" + JSON.stringify(o));
    }),
      t.emqxHandle.subscribe(u, { qos: 2 }, (n) => {
        if (n) {
          (logger.log("error", "***modifyTagsMqtt ,Subscribe topic Failed is\uFF1A" + u), a(n));
          return;
        }
        t.emqxHandle.publish(i, JSON.stringify(c), (o) => {
          o && (logger.log("error", "***modifyTagsMqtt ,public topic Failed is\uFF1A" + queryTopic), a(o));
        });
      }));
  }
  static subscribeTags(e, t, r, a) {
    let l = e.curDataSourceInfo.dataChangeTopic;
    if (!t.emqxHandle) {
      logger.log("error", "emqx\u8FDE\u63A5\u53E5\u67C4\u4E3A\u7A7A\uFF01");
      return;
    }
    if (!l) {
      logger.log(
        "error",
        "\u4E3B\u9898\u914D\u7F6E\u5F02\u5E38\uFF0C\u8BF7\u68C0\u67E5\u6570\u636E\u6E90\u914D\u7F6E\uFF01"
      );
      return;
    }
    t.emqxHandle.subscribe(l, { qos: 2 }, (s) => {
      (s
        ? logger.log("error", "***RestFulAPI ,Subscribe topic Failed is\uFF1A" + l)
        : logger.log("info", "***RestFulAPI ,Subscribe topic Success\uFF0Ctopic is\uFF1A" + l),
        a(s));
    });
  }
  static formatRealIOData(e, t) {
    (logger.log("debug", `receive ${e} message , length ${t.length}`), (t = t.toString()));
    let r = [];
    try {
      t = JSON.parse(t);
      let a = t.PNs,
        l = Object.keys(a),
        s = t.PVs,
        c = t.Objs;
      for (let d = 0; d < c.length; d++) {
        let i = c[d],
          u = {};
        u.N = i.N;
        for (let o in l) {
          let f = l[o],
            D = a[f];
          if (i.hasOwnProperty(l[o]))
            if (D === "T") {
              let g = new Date(s[f]).getTime();
              u[D] = i[f] + parseInt(g);
            } else u[D] = i[f];
          else u[D] = s[f];
        }
        let n = kdb_util.dT2ObjToDT2imeStr(u.T);
        ((u.T = n), r.push(u));
      }
    } catch (a) {
      logger.log("error", "\u89E3\u6790kio\u5B9E\u65F6\u6570\u636E\u5931\u8D25:" + a.message);
    }
    return { data: r };
  }
  static unsubscribeTags(e, t, r, a) {
    let l = e.curDataSourceInfo.dataChangeTopic;
    if (!t.emqxHandle) {
      logger.log("error", "emqx\u8FDE\u63A5\u53E5\u67C4\u4E3A\u7A7A\uFF01");
      return;
    }
    if (!l) {
      logger.log(
        "error",
        "\u4E3B\u9898\u914D\u7F6E\u5F02\u5E38\uFF0C\u8BF7\u68C0\u67E5\u6570\u636E\u6E90\u914D\u7F6E\uFF01"
      );
      return;
    }
    t.emqxHandle.unsubscribe(l, (s) => {
      (s
        ? logger.log("error", "***RestFulAPI ,unSubscribe topic Failed is\uFF1A" + l)
        : logger.log("info", "***RestFulAPI ,unSubscribe topic Success\uFF0Ctopic is\uFF1A" + l),
        a(s));
    });
  }
  static realDataWatcher(e, t) {
    if (!e) {
      logger.log("error", "emqx\u8FDE\u63A5\u53E5\u67C4\u4E3A\u7A7A\uFF01");
      return;
    }
    let r = t.curDataSourceInfo.dataChangeTopic,
      a = t.curDataSourceInfo.IOProjectID,
      l = null,
      s = null;
    t.curDataSourceInfo.dataChannel == "KingIOServerLinux"
      ? ((l = `query_result_S_KIOL_${a}_${t.curDataSourceInfo.name}`),
        (s = `setdata_result_S_KIOL_${a}_${t.curDataSourceInfo.name}`))
      : ((l = `query_result_${a}_${t.curDataSourceInfo.name}`),
        (s = `setdata_result_${a}_${t.curDataSourceInfo.name}`));
    let c = this;
    e.on("message", (d, i) => {
      switch (d) {
        case r:
          let u = this.formatRealIOData(r, i);
          ((u.Handle = c), c.realValueCallback([u]));
          break;
        case l:
          let n = this.formatQueryResultRealIOData(d, i),
            o = n.qid;
          mqttDataCallBack.has(o) && (mqttDataCallBack.get(o)(null, n), mqttDataCallBack.delete(o));
          break;
        case s:
          ((i = JSON.parse(i)),
            console.log(i),
            mqttDataCallBack.has(i.Qid) &&
              (mqttDataCallBack.get(i.Qid)(null, i), mqttDataCallBack.delete(i.Qid)));
          break;
        default:
          break;
      }
    });
  }
  static registerWatcherFuntion(e) {
    this.realValueCallback = e;
  }
  static formatQueryResultRealIOData(e, t) {
    (logger.log("debug", `receive ${e} message , length ${t.length}`),
      (t = t.toString()),
      (t = JSON.parse(t)));
    const r = e.includes("S_KIOL_") ? kiolinux_key : kiowindows_key;
    let a = t.PVs[r.DEFAULT_VALUE],
      l = t.PVs[r.DEFAULT_TIME],
      s = t.PVs[r.DEFAULT_QUALITY],
      c = [];
    for (let d = 0; d < t.Objs.length; d++) {
      let i = t.Objs[d],
        u = { N: i.N };
      i[r.DEFAULT_VALUE] !== void 0 ? (u.V = i[r.DEFAULT_VALUE]) : (u.V = a);
      let n = i[r.DEFAULT_TIME];
      if (n !== void 0) {
        let o = new Date(l).getTime() + n;
        u.T = kdb_util.dT2ObjToDT2imeStr(o);
      } else u.T = l;
      (i[r.DEFAULT_QUALITY] !== void 0 ? (u.Q = i[r.DEFAULT_QUALITY]) : (u.Q = s), c.push(u));
    }
    return { qid: t.Qid, data: c };
  }
  static registerAlarmWatcher(e) {}
}
module.exports = IoserverUADSDao;
