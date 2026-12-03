const fs = require("fs"),
  path = require("path"),
  nodeMng = require(__dir + "/lib/models/nodes/node_mng"),
  appMng = require(__dir + "/lib/models/app/app_mng"),
  nodeProAppCfgsDir = __dir + "/data/node_pro_app.json",
  { util } = require(__dir + "/core/util"),
  CommandExe = require(__dir + "/lib/services/commands/commandExe.js"),
  Conmands = require(__dir + "/lib/services/commands/command"),
  appCommandResults = require(
    __dir + "/lib/services/commands/APPCommandResults",
  ),
  profilesManage = require(__dir + "/lib/services/profiles/profiles_manage"),
  externalConfigJson = profilesManage.getGlobalCache(),
  MAX_APP_AMOUNT_PER_NODE = 100;
class NodeProAppMngModel {
  constructor() {
    ((this.version = ""),
      (this.createDate = ""),
      (this.updateDate = ""),
      (this.nodeProAPPs = []),
      this.load());
  }
  async getNodeList(s) {
    var r = "";
    (await nodeMng.getNodeList(tennantId, function (p, e) {
      r = e;
    }),
      s(0, r));
  }
  async getAppList(s, r) {
    var p = this,
      e = { apps: [] },
      t = {},
      n = { apps: [] };
    await appMng.getAppBaseList(s, function (g, l) {
      e.apps = l;
    });
    for (var d = 0; d < e.apps.length; d++) {
      if (!e.apps[d].hasOwnProperty("appId")) {
        (e.apps.splice(d, 1), d--);
        continue;
      }
      var o = { nodeIndex: -1, proIndex: -1 },
        a = e.apps[d].appId,
        i = p.findIndexByAppId(o, a);
      if (i === !1) {
        (e.apps.splice(d, 1), d--);
        continue;
      }
      t = { nodeId: this.nodeProAPPs[o.nodeIndex].nodeId };
      var I = !1;
      if (
        (await nodeMng.getNode(t, function (g, l) {
          switch (g) {
            case 0: {
              ((t.nodeName = l.node.nodeName), (I = !0));
              break;
            }
            default: {
              I = !1;
              break;
            }
          }
        }),
        I === !1)
      ) {
        (e.apps.splice(d, 1), d--);
        continue;
      }
      for (
        var u = {
            nodeId: t.nodeId,
            nodeName: t.nodeName,
            projectId: e.apps[d].projectId,
            projectType: e.apps[d].projectType,
            projectVersion: e.apps[d].projectVersion,
            execFileName: e.apps[d].execFileName,
            execVersion: e.apps[d].execVersion,
            appId: e.apps[d].appId,
            appName: e.apps[d].appName,
            port: e.apps[d].port,
            wsPort: e.apps[d].wsPort,
            appDescription: e.apps[d].appDescription,
            appDeployStatus: e.apps[d].appDeployStatus,
            appStatus: e.apps[d].appStatus,
          },
          P = Object.getOwnPropertyNames(e.apps[d]),
          A = 0;
        A < P.length;
        A++
      ) {
        var f = P[A],
          h = e.apps[d][P[A]];
        u[f] = h;
      }
      n.apps.push(u);
    }
    r(0, n);
  }
  async getAppListByNode(s, r) {
    var p = this,
      e = { apps: [] },
      t = { apps: [] };
    await appMng.getAppBaseList(s.tenantId, function (l, v) {
      e.apps = v;
    });
    for (var n = 0; n < e.apps.length; n++) {
      if (!e.apps[n].hasOwnProperty("appId")) {
        (e.apps.splice(n, 1), n--);
        continue;
      }
      var d = { nodeIndex: -1, proIndex: -1 },
        o = e.apps[n].appId,
        a = p.findIndexByAppId(d, o);
      if (a === !1) {
        (e.apps.splice(n, 1), n--);
        continue;
      }
      var i = this.nodeProAPPs[d.nodeIndex].nodeId;
      if (s.nodeId === i) {
        var I = { nodeId: i },
          u = !1;
        if (
          (await nodeMng.getNode(I, function (l, v) {
            switch (l) {
              case 0: {
                ((I.nodeName = v.node.nodeName), (u = !0));
                break;
              }
              default: {
                u = !1;
                break;
              }
            }
          }),
          u === !1)
        ) {
          (e.apps.splice(n, 1), n--);
          continue;
        }
        for (
          var P = { nodeId: I.nodeId, nodeName: I.nodeName },
            A = Object.getOwnPropertyNames(e.apps[n]),
            f = 0;
          f < A.length;
          f++
        ) {
          var h = A[f],
            g = e.apps[n][A[f]];
          P[h] = g;
        }
        t.apps.push(P);
      }
    }
    r(0, t);
  }
  async getApps(e, r) {
    var p = this,
      e = "",
      t = "",
      n = { apps: [] };
    await appMng.getAppBaseList(function (l, v) {
      e = v;
    });
    for (var d = 0; d < e.apps.length; d++) {
      if (!e.apps[d].hasOwnProperty("appId")) {
        (e.apps.splice(d, 1), d--);
        continue;
      }
      var o = { nodeIndex: -1, proIndex: -1 },
        a = e.apps[d].appId,
        i = p.findIndexByAppId(o, a);
      if (i === !1) {
        (e.apps.splice(d, 1), d--);
        continue;
      }
      t = { nodeId: this.nodeProAPPs[o.nodeIndex].nodeId };
      var I = !1;
      if (
        (await nodeMng.getNode(t, function (l, v) {
          switch (l) {
            case 0: {
              ((t.nodeName = v.node.nodeName), (I = !0));
              break;
            }
            default: {
              I = !1;
              break;
            }
          }
        }),
        I === !1)
      ) {
        (e.apps.splice(d, 1), d--);
        continue;
      }
      for (
        var u = this.nodeProAPPs[o.nodeIndex].appPros[o.proIndex].projectId,
          P = { nodeId: t.nodeId, nodeName: t.nodeName, projectId: u },
          A = Object.getOwnPropertyNames(e.apps[d]),
          f = 0;
        f < A.length;
        f++
      ) {
        var h = A[f],
          g = e.apps[d][A[f]];
        P[h] = g;
      }
      n.apps.push(P);
    }
    r(0, n);
  }
  async getAppsProject(s, r) {
    var p = {};
    await appMng.getAppBaseById(s.appId, function (t, n) {
      p = n;
    });
    var e = { projectId: p.projectId, projectVersion: p.projectVersion };
    r(0, e);
  }
  async getAppsNode(s, r) {
    var p = this,
      e = "",
      t = "";
    await appMng.getAppBaseList(function (a, i) {
      e = i;
    });
    for (var n = e.apps.length - 1; n >= 0; n--) {
      if (!e.apps[n].hasOwnProperty("appId")) {
        (e.apps.splice(n, 1), n--);
        continue;
      }
      var d = { nodeIndex: -1, proIndex: -1 },
        o = e.apps[n].appId;
      if (o === s.appId) {
        (p.findIndexByAppId(d, o),
          (t = { nodeId: this.nodeProAPPs[d.nodeIndex].nodeId }),
          await nodeMng.getNode(t, function (a, i) {
            switch (a) {
              case 0: {
                t = i;
                break;
              }
              default:
                break;
            }
          }),
          r(0, t));
        return;
      }
    }
    r(1, "\u6CA1\u6709\u8BE5APP\u4FE1\u606F\uFF01");
  }
  async createAppsBase(s, r) {
    var p = this;
    await appMng.addAppBase(s, function (e, t) {
      switch (e) {
        case 0: {
          p.setAppToNode(t, function (n, d) {
            switch (n) {
              case 0: {
                r(0, d);
                break;
              }
              default: {
                r(-1, "node and app structure write failed");
                break;
              }
            }
          });
          break;
        }
        default: {
          r(e, t);
          break;
        }
      }
    });
  }
  async modifyApps(s, r) {
    var p = this;
    await appMng.setAppBaseCfg(s, function (e, t) {
      switch (e) {
        case 0: {
          for (var n = [], d = 0; d < t.length; d++)
            t[d].hasOwnProperty("isNewAdd") &&
              t[d].isNewAdd === !0 &&
              n.push(t[d]);
          p.setAppToNode(n, function (o, a) {
            switch (o) {
              case 0: {
                r(0, a);
                break;
              }
              default: {
                r(-1, "node and app structure modify failed");
                break;
              }
            }
          });
          break;
        }
        default: {
          r(e, t);
          break;
        }
      }
    });
  }
  findNodeIdByAppId(s) {
    for (var r = 0; r < this.nodeProAPPs.length; r++) {
      var p = this.nodeProAPPs[r];
      if (p.appPros) {
        for (var e = 0; e < p.appPros.length; e++)
          if (p.appPros[e].appId === s) return p.nodeId;
      }
    }
  }
  setAppToNode(s, r) {
    for (let p = 0; p < s.length; p++) {
      let e = { nodeId: "", appPros: [] },
        t = { appId: s[p].appId },
        n = this.findIndexByNodeId(s[p].nodeId);
      n > -1
        ? this.nodeProAPPs[n].appPros.push(t)
        : ((e.nodeId = s[p].nodeId),
          e.appPros.push(t),
          this.nodeProAPPs.push(e));
    }
    (this.save(), r(0, "all data write succeed"));
  }
  delAppToNode(s, r, p) {
    var e = this.findIndexByNodeId(r);
    if (e > -1)
      for (var t = 0; t < this.nodeProAPPs[e].appPros.length; t++)
        this.nodeProAPPs[e].appPros[t].appId == s &&
          this.nodeProAPPs[e].appPros.splice(t, 1);
    else return;
    (this.save(), p(0));
  }
  async deployApps(s, r, p) {
    try {
      var e = {},
        t = !1;
      let I = new Array();
      if (r.hasOwnProperty("isUploadProject") && r.isUploadProject === !0) {
        I = await appMng.findAppInfoByProject(r.projectType, r.projectId);
        for (let u = 0; u < I.length; u++)
          if (I[u].appDeployStatus === 0)
            return void p(
              2,
              "\u66F4\u65B0\u7684\u5DE5\u7A0B\u672A\u90E8\u7F72!",
            );
      } else
        (await appMng.getAppBaseById(r.appId, async function (u, P) {
          var A = require(__dir + "/lib/models/nginx/loadBalancer_mng.js");
          u !== 0
            ? await A.getBalancer(r, function (f, h) {
                f === 0
                  ? ((e = h.getBalancerInfo()), (t = !0))
                  : p(1, "\u672A\u627E\u5230\u8BE5APP\uFF01");
              })
            : (e = P);
        }),
          I.push(e));
      if (
        (r.hasOwnProperty("isUploadProject") &&
          (e.isUploadProject = r.isUploadProject),
        r.hasOwnProperty("isUploadProject") &&
          r.isUploadProject &&
          (await this.getAppStructure(s, r, function (u, P) {
            switch (u) {
              case 0:
                P.appTreeArr.forEach((f) => {
                  ((f.isUploadProject = !0), I.push(f));
                });
                break;
              default:
                break;
            }
          })),
        t)
      ) {
        var n = require(__dir + "/lib/models/nginx/loadBalancer_mng");
        await n.getNginxCfg({ appId: e.appId }, function (u, P) {
          if (u === 0) {
            var A = JSON.stringify(P),
              f = path.normalize(
                `${__dir}/../../../sdb/${e.tenantId}/kingnginx/${e.appId}/project`,
              );
            (fs.existsSync(f) || fs.mkdirSync(f, { recursive: !0 }),
              fs.writeFileSync(`${f}/nginxCfg.json`, A));
          }
        });
        var d = new Conmands.deployCommand(),
          o = {
            tenantId: e.tenantId,
            projectId: e.appId,
            projectVersion: "1.0.0.1",
            execFileName: "Nginx",
            execVersion: "1.0.0.1",
            appId: e.appId,
            appName: e.appName,
            port: e.port,
            wsPort: "0",
            appDescription: e.appDescription,
            appDeployStatus: 0,
            appStatus: 0,
          };
        (d.setAppId(r.appId),
          d.setcmdParam(o),
          d.setUser(r.userName),
          d.setTenantId(s),
          (d.nodeId = e.nodeId),
          (d.cmdParam.solutionId = externalConfigJson.solutions.GUID),
          (d.cmdParam.netType = e.netType),
          (d.cmdParam.nodeIP = e.nodeIP),
          (d.cmdParam.SSLCertificate = e.SSLCertificate),
          (d.cmdParam.SSLKey = e.SSLKey),
          (d.cmdParam.projectType = 10),
          CommandExe.AppDeploy(e.nodeId, d),
          p(0, { cmdId: d.cmdId }));
      } else {
        let u = new Array();
        for (let P = 0; P < I.length; P++) {
          var a = "",
            i = "";
          let A = I[P],
            f = externalConfigJson.solutions.GUID;
          A.solutionId = f;
          let h = externalConfigJson.solutions.solutionName;
          ((A.solutionName = h),
            A.hasOwnProperty("debug") && A.debug === !0
              ? ((a = A.appId), (i = A.nodeId))
              : ((a = A.appId), (i = this.findNodeIdByAppId(a))));
          // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
          if (A.projectType === 7) {
            if (r.debug || r.isUploadProject || A.isLoadApp || String(A.tenantId) !== String(s)) return p(1, "智能客户端部署目标无效");
            const releaseId = r.projectVersion ?? A.projectVersion;
            if (!/^[a-f0-9]{32}$/.test(releaseId)) return p(1, "请选择有效发布版本");
            if (r.expectedVersion !== undefined && r.expectedVersion !== null && !/^[a-f0-9]{32}$/.test(r.expectedVersion)) return p(1, "当前版本无效");
            const fileService = require("../services/interface/project_service_interface");
            const publication = await fileService.getProject({projectId:A.projectId,projectVersion:releaseId});
            const record = publication.data?.data?.project;
            if (publication.code !== 0 || publication.data.code !== 0 || !record || record.projectStatus !== 0 ||
                record.projectType !== 7 || record.projectId !== A.projectId || record.projectVersion !== releaseId ||
                String(record.tenantId) !== String(s)) return p(1, "目标版本尚未发布或与当前工程不符");
            const installedVersion = Number(A.appDeployStatus) === 1 ? A.projectVersion : null;
            if (r.expectedVersion !== undefined && r.expectedVersion !== installedVersion) return p(1, "运行版本已变化，请刷新后重试");
            A = {...A, projectVersion:releaseId, expectedVersion:installedVersion};
          }
          // end
          var d = new Conmands.deployCommand();
          (d.setAppId(a),
            d.setcmdParam(A),
            d.setUser(r.userName),
            d.setTenantId(s),
            d.setDeployMode(r.deployMode),
            (d.cmdParam.solutionId = f),
            (d.cmdParam.solutionName = h),
            A.succeed && A.fail && ((d.succeed = A.succeed), (d.fail = A.fail)),
            (d.cmdParam.projectType = A.projectType),
            // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
            A.projectType === 7 && (d.cmdParam.expectedVersion = A.expectedVersion),
            // end
            CommandExe.AppDeploy(i, d),
            u.push({ cmdId: d.cmdId }));
        }
        p(0, u);
      }
    } catch {
      p(1, "\u90E8\u7F72\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async undeployApps(s, r) {
    try {
      var p = {},
        e = !1,
        t = "",
        n = "";
      (await appMng.getAppBaseById(s.appId, async function (o, a) {
        var i = require(__dir + "/lib/models/nginx/loadBalancer_mng.js");
        o !== 0
          ? await i.getBalancer(s, function (I, u) {
              I === 0
                ? ((p = u.getBalancerInfo()), (e = !0))
                : r(1, "\u672A\u627E\u5230\u8BE5APP\uFF01");
            })
          : (p = a);
      }),
        e
          ? ((t = s.appId), (n = p.nodeId))
          : s.hasOwnProperty("debug")
            ? ((t = s.appId), (n = s.nodeId))
            : ((t = s.appId), (n = this.findNodeIdByAppId(t))));
      var d = new Conmands.undeployCommand();
      (d.setAppId(t),
        (d.setNodeId = n),
        d.setUser(s.userName),
        d.setTenantId(s.tenantId),
        CommandExe.AppUndeploy(n, d),
        r(0, { cmdId: d.cmdId }));
    } catch {
      r(
        1,
        "\u64A4\u9500\u90E8\u7F72\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async startApps(s, r) {
    try {
      var p = "",
        e = "";
      s.hasOwnProperty("debug")
        ? ((p = s.appId), (e = s.nodeId))
        : ((p = s.appId), (e = this.findNodeIdByAppId(p)));
      var t = {};
      await appMng.getAppBaseById(s.appId, function (d, o) {
        d !== 0
          ? r(1, "\u542F\u52A8\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01")
          : (t = o);
      });
      var n = new Conmands.startCommand();
      (n.setAppId(p),
        n.setcmdParam(t),
        n.setUser(s.userName),
        n.setTenantId(s.tenantId),
        (n.cmdParam.solutionId = s.solutionId),
        (n.cmdParam.solutionName = s.solutionName),
        s.succeed && s.fail && ((n.succeed = s.succeed), (n.fail = s.fail)),
        CommandExe.AppStart(e, n),
        r(0, { cmdId: n.cmdId }));
    } catch {
      r(1, "\u542F\u52A8\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async stopApps(s, r) {
    try {
      var p = "",
        e = "";
      s.hasOwnProperty("debug")
        ? ((p = s.appId), (e = s.nodeId))
        : ((p = s.appId), (e = this.findNodeIdByAppId(p)));
      var t = new Conmands.stopCommand();
      (t.setAppId(p),
        t.setUser(s.userName),
        t.setTenantId(s.tenantId),
        CommandExe.AppStop(e, t),
        r(0, { cmdId: t.cmdId }));
    } catch {
      r(1, "\u505C\u6B62\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async restartApps(s, r) {
    try {
      var p = "",
        e = "";
      s.hasOwnProperty("debug")
        ? ((p = s.appId), (e = s.nodeId))
        : ((p = s.appId), (e = this.findNodeIdByAppId(p)));
      var t = {};
      await appMng.getAppBaseById(s.appId, function (d, o) {
        d !== 0
          ? r(1, "\u91CD\u542F\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01")
          : (t = o);
      });
      var n = new Conmands.restartCommand();
      (n.setAppId(p),
        n.setcmdParam(t),
        n.setUser(s.userName),
        n.setTenantId(s.tenantId),
        (n.cmdParam.solutionId = s.solutionId),
        (n.cmdParam.solutionName = s.solutionName),
        CommandExe.AppRestart(e, n),
        r(0, { cmdId: n.cmdId }));
    } catch {
      r(1, "\u91CD\u542F\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async deleteApps(s, r) {
    try {
      let t = s.appId;
      if (!s.appId) {
        r(1, "\u5220\u9664\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01");
        return;
      }
      var p = this.findNodeIdByAppId(s.appId),
        e = new Conmands.deleteCommand();
      (e.setAppId(t),
        e.setUser(s.userName),
        e.setTenantId(s.tenantId),
        e.setAppName(s.appName),
        CommandExe.AppDelete(p, e),
        r(0, { cmdId: e.cmdId }));
    } catch {
      r(1, "\u5220\u9664\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async updateApps(s, r) {
    try {
      if (!s.projectId || !s.projectVersion) {
        r(1, "\u5220\u9664\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01");
        return;
      }
      var p = null;
      (await appMng.getAppBaseByProjectId(s.projectId, function (e, t) {
        e === 0 && (p = t);
      }),
        p === null &&
          r(
            -1,
            "\u8BE5app\u672A\u6DFB\u52A0\uFF0C\u4E0D\u9700\u8981\u66F4\u65B0\uFF01",
          ),
        p.projectVersion !== s.projectVersion &&
          (await appMng.setProjectVersion(
            { appId: p.projectId, projectVersion: s.projectVersion },
            function (e, t) {},
          )),
        await this.deployApps(
          {
            appId: p.appId,
            solutionId: externalConfigJson.solutions.GUID,
            solutionName: externalConfigJson.solutions.solutionName,
            projectType: p.projectType,
          },
          function (e, t) {
            r(e, t);
          },
        ));
    } catch {
      r(1, "\u5220\u9664\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async startAppList(s, r) {
    try {
      let n = [];
      if (s.apps.length == 0) {
        r(
          1,
          "\u6279\u91CF\u542F\u52A8\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01",
        );
        return;
      }
      for (var p = 0; p < s.apps.length; p++) n.push(s.apps[p].appId);
      var e = this.findNodeIdByAppId(n[0]),
        t = new Conmands.batchStartCommand();
      (t.setAppId(n), CommandExe.AppDelete(e, t), r(0, { cmdId: t.cmdId }));
    } catch {
      r(
        1,
        "\u6279\u91CF\u542F\u52A8\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async stopAppList(s, r) {
    try {
      let n = [];
      if (s.apps.length == 0) {
        r(
          1,
          "\u6279\u91CF\u505C\u6B62\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01",
        );
        return;
      }
      for (var p = 0; p < s.apps.length; p++) n.push(s.apps[p].appId);
      var e = this.findNodeIdByAppId(n[0]),
        t = new Conmands.batchStopCommand();
      (t.setAppId(n), CommandExe.AppDelete(e, t), r(0, { cmdId: t.cmdId }));
    } catch {
      r(
        1,
        "\u6279\u91CF\u505C\u6B62\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async restartAppList(s, r) {
    try {
      let n = [];
      if (s.apps.length == 0) {
        r(
          1,
          "\u6279\u91CF\u91CD\u542F\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01",
        );
        return;
      }
      for (var p = 0; p < s.apps.length; p++) n.push(s.apps[p].appId);
      var e = this.findNodeIdByAppId(n[0]),
        t = new Conmands.batchRestartCommand();
      (t.setAppId(n), CommandExe.AppDelete(e, t), r(0, { cmdId: t.cmdId }));
    } catch {
      r(
        1,
        "\u6279\u91CF\u91CD\u542F\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async deployAppList(s, r) {
    try {
      var p = [];
      let o = [];
      if (s.apps.length == 0) {
        r(
          1,
          "\u6279\u91CF\u90E8\u7F72\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01",
        );
        return;
      }
      for (var e = 0; e < s.apps.length; e++) o.push(s.apps[e].appId);
      var t = [];
      await appMng.getAppBaseArr(s.apps, function (a, i) {
        t = i;
      });
      var n = this.findNodeIdByAppId(o[0]),
        d = new Conmands.batchDeployCommand();
      (d.setAppId(o),
        d.setcmdParam(t),
        CommandExe.AppDelete(n, d),
        r(0, { cmdId: d.cmdId }));
    } catch {
      r(
        1,
        "\u6279\u91CF\u90E8\u7F72\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async undeployAppList(s, r) {
    try {
      let n = [];
      if (s.apps.length == 0) {
        r(
          1,
          "\u6279\u91CF\u64A4\u9664\u90E8\u7F72\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01",
        );
        return;
      }
      for (var p = 0; p < s.apps.length; p++) n.push(s.apps[p].appId);
      var e = this.findNodeIdByAppId(n[0]),
        t = new Conmands.batchUndeployCommand();
      (t.setAppId(n), CommandExe.AppDelete(e, t), r(0, { cmdId: t.cmdId }));
    } catch {
      r(
        1,
        "\u6279\u91CF\u64A4\u9664\u90E8\u7F72\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async deleteAppList(s, r) {
    try {
      let n = [];
      if (s.apps.length == 0) {
        r(
          1,
          "\u6279\u91CF\u5220\u9664\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01",
        );
        return;
      }
      for (var p = 0; p < s.apps.length; p++) n.push(s.apps[p].appId);
      var e = this.findNodeIdByAppId(n[0]),
        t = new Conmands.batchDeleteCommand();
      (t.setAppId(n), CommandExe.AppDelete(e, t), r(0, { cmdId: t.cmdId }));
    } catch {
      r(
        1,
        "\u6279\u91CF\u5220\u9664\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async cancelCmd(s, r) {
    try {
      if (!s.cmdId) {
        r(1, "\u53D6\u6D88\u547D\u4EE4\u53C2\u6570\u7F3A\u5931\uFF01");
        return;
      }
      var p = s.cmdId,
        e = CommandExe.getExecutingCommandById(p);
      if (e === null) {
        r(
          1,
          "\u8981\u53D6\u6D88\u7684\u547D\u4EE4\u4E0D\u5728\u6B63\u5728\u6267\u884C\u7684\u547D\u4EE4\u5217\u8868\u4E2D\uFF01",
        );
        return;
      }
      var t = new Conmands.cancelCommand();
      (t.setAppId(e.appId),
        t.setCancelCmdId(e.cmdId),
        t.setCancelCmdType(e.cmdType),
        (t.cmdParam = e.cmdParam),
        (t.nodeId = e.nodeId),
        CommandExe.AppCancelCmd(e.nodeId, t),
        r(0, "\u63A5\u6536\u53D6\u6D88\u547D\u4EE4\u6210\u529F\uFF01"));
    } catch {
      r(1, "\u53D6\u6D88\u547D\u4EE4\u53D1\u751F\u9519\u8BEF\uFF01");
    }
  }
  async getAppsStatus(s, r) {
    var p = "";
    await appMng.getAppStatus(s, function (e, t) {
      e === 0 ? ((p = t), r(0, p)) : r(e, t);
    });
  }
  async getAppsRes(s, r) {
    var p = "";
    await appMng.getAppsRes(s, function (e, t) {
      e === 0 ? ((p = t), r(0, p)) : r(e, t);
    });
  }
  async getAppsStatusList(s) {
    var r = this,
      p = "";
    (await appMng.getAllAppStatus(function (e, t) {
      p = t;
    }),
      s(0, p));
  }
  async getCmdStatus(s, r) {
    try {
      var p = appCommandResults.getCommandResult(s.cmdId);
      p === null
        ? r(20802, "the cmd has not been executed")
        : p.status === 2
          ? r(0, null)
          : p.status === 3
            ? r(20800, p.message)
            : r(20803, "the cmd is in progress");
    } catch {
      r(
        1,
        "\u67E5\u8BE2\u72B6\u6001\u6307\u4EE4\u6267\u884C\u53D1\u751F\u9519\u8BEF\uFF01",
      );
    }
  }
  async registNode(s, r) {
    await nodeMng.registNode(s, function (p, e) {
      r(p, e);
    });
  }
  async deleteNode(s, r) {
    var p = 0,
      e = "";
    if (
      (await nodeMng.deleteNode(s, function (n, d) {
        ((p = n), (e = d));
      }),
      p !== 0)
    ) {
      r(p, e);
      return;
    }
    s.appNameArr &&
      s.appNameArr.length > 0 &&
      (await appMng.delApps({ appIdArr: s.appIdArr }, function () {}));
    for (var t = this.nodeProAPPs.length - 1; t >= 0; t--)
      this.nodeProAPPs[t].nodeId === s.nodeId && this.nodeProAPPs.splice(t, 1);
    (this.save(), r(p, e));
  }
  findIndexByAppId(s, r) {
    for (var p = 0; p < this.nodeProAPPs.length; p++)
      if (
        this.nodeProAPPs[p].hasOwnProperty("nodeId") &&
        this.nodeProAPPs[p].hasOwnProperty("appPros")
      )
        for (var e = 0; e < this.nodeProAPPs[p].appPros.length; e++)
          for (
            var t = this.nodeProAPPs[p].appPros[e],
              n = Object.getOwnPropertyNames(t),
              d = 0;
            d < n.length;
            d++
          ) {
            var o = n[d],
              a = t[n[d]];
            if (o === "appId" && a === r)
              return ((s.nodeIndex = p), (s.proIndex = e), !0);
          }
    return !1;
  }
  findIndexByNodeId(s) {
    for (var r = -1, p = !1, e = 0; e < this.nodeProAPPs.length; e++)
      if (
        this.nodeProAPPs[e].hasOwnProperty("nodeId") &&
        this.nodeProAPPs[e].nodeId === s
      ) {
        ((r = e), (p = !0));
        break;
      }
    return r;
  }
  getAppStructure(s, r, p) {
    try {
      var r = util.cloneObj(r);
      if (!r.appId) {
        p(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
        return;
      }
      var e = {},
        t = appMng.findAppBaseById(r.appId),
        n = appMng.appsBaseInfo[t].isLoadApp,
        d = "";
      n
        ? (d = appMng.appsBaseInfo[t].appName.split(/_(?![^_]*_)/)[0])
        : (d = appMng.appsBaseInfo[t].appName);
      var o = require(__dir + "/lib/models/nginx/loadBalancer_mng");
      ((e.balancerInfo = o.getBalancerByAppName(s, d)),
        (e.loadAccess = d),
        (e.appTreeArr = []));
      for (var a = 0; a < appMng.appsBaseInfo.length; a++) {
        var i = {},
          I = appMng.appsBaseInfo[a].isLoadApp,
          u = "";
        if (
          (I
            ? (u = appMng.appsBaseInfo[a].appName.split(/_(?![^_]*_)/)[0])
            : (u = appMng.appsBaseInfo[a].appName),
          d === u)
        ) {
          Object.assign(i, appMng.appsBaseInfo[a].deepClone());
          var P = this.findNodeIdByAppId(appMng.appsBaseInfo[a].appId);
          ((i.nodeId = P),
            (i.nodeName = nodeMng.nodeHome.nodes[nodeMng.findNode(P)].nodeName),
            appMng.appsBaseInfo[a].hasOwnProperty("sourceAppId") &&
              (i.sourceAppId = appMng.appsBaseInfo[a].sourceAppId),
            appMng.appsBaseInfo[a].hasOwnProperty("subScript") &&
              (i.subScript = appMng.appsBaseInfo[a].subScript),
            e.appTreeArr.push(i));
        }
      }
      if (r.userPermission)
        for (let f = 0; f < r.userPermission.nodes.length; f++)
          for (let h = 0; h < e.appTreeArr.length; h++)
            (r.userPermission.nodes[f].nodeId === e.appTreeArr[h].nodeId
              ? (e.appTreeArr[h].isDisabled = !1)
              : (e.appTreeArr[h].isDisabled = !0),
              e.appTreeArr[h].appName === d &&
                ((e.mainAppInfo = e.appTreeArr[h]),
                e.appTreeArr.splice(h, 1),
                h--));
      else
        for (let f = 0; f < e.appTreeArr.length; f++)
          e.appTreeArr[f].appName === d &&
            ((e.mainAppInfo = e.appTreeArr[f]), e.appTreeArr.splice(f, 1), f--);
      p(0, e);
    } catch {
      p(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async getInformation(s, r, p) {
    try {
      var r = util.cloneObj(r);
      if (!r.appId) {
        p(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
        return;
      }
      var e = {},
        t = appMng.findAppBaseById(r.appId),
        n = appMng.appsBaseInfo[t].isLoadApp,
        d = "";
      n
        ? (d = appMng.appsBaseInfo[t].appName.split(/_(?![^_]*_)/)[0])
        : (d = appMng.appsBaseInfo[t].appName);
      var o = require(__dir + "/lib/models/nginx/loadBalancer_mng"),
        a = o.getBalancerByAppName(s, d);
      (a
        ? ((e.balancerInfo = a),
          (e.loadNodeId = a.nodeId),
          (e.loadNodeName =
            nodeMng.nodeHome.nodes[nodeMng.findNode(a.nodeId)].nodeName))
        : ((e.balancerInfo = {}), (e.loadNodeId = ""), (e.loadNodeName = "")),
        (e.loadAccess = d),
        (e.appTreeArr = []));
      for (var i = 0; i < appMng.appsBaseInfo.length; i++) {
        var I = {},
          u = appMng.appsBaseInfo[i].isLoadApp,
          P = "";
        (u
          ? (P = appMng.appsBaseInfo[i].appName.split(/_(?![^_]*_)/)[0])
          : (P = appMng.appsBaseInfo[i].appName),
          d === P &&
            appMng.appsBaseInfo[i].appId !== r.appId &&
            ((I.appId = appMng.appsBaseInfo[i].appId),
            (I.appName = appMng.appsBaseInfo[i].appName),
            (I.nodeId = this.findNodeIdByAppId(appMng.appsBaseInfo[i].appId)),
            (I.nodeName =
              nodeMng.nodeHome.nodes[nodeMng.findNode(I.nodeId)].nodeName),
            e.appTreeArr.push(I)));
      }
      p(0, e);
    } catch {
      p(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async canDelete(s, r) {
    try {
      var p = util.cloneObj(s);
      if (!p.appId) {
        r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
        return;
      }
      for (
        var e = appMng.findAppBaseById(p.appId),
          t = appMng.appsBaseInfo[e].appName,
          n = !1,
          d = 0;
        d < appMng.appsBaseInfo.length;
        d++
      ) {
        var o = appMng.appsBaseInfo[d].appName.split(/_(?![^_]*_)/)[0],
          a = appMng.appsBaseInfo[d].isLoadApp;
        if (o === t && a === !0) {
          ((n = !0), r(0, !1));
          break;
        }
      }
      n || r(0, !0);
    } catch {
      r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async getDisplayAppListStatus(s, r) {
    try {
      if (!s.appIds) {
        r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
        return;
      }
      for (var p = [], e = s.appIds, t = {}, n = 0; n < e.length; n++) {
        var d = appMng.findAppBaseById(e[n]);
        d >= 0 &&
          ((t = appMng.appsBaseInfo[d]),
          p.push({
            appId: t.appId,
            appDeployStatus: t.appDeployStatus,
            appStatus: t.appStatus,
            authState: t.authState,
          }));
      }
      r(0, p);
    } catch {
      r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async uploadPerformance(s, r) {
    try {
      if (!s.performancelist) {
        r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
        return;
      }
      for (
        var p = new Date().getTime(), e = s.performancelist, t = 0;
        t < e.length;
        t++
      ) {
        ((e[t].timestamp = p), appMng.appPertMap.set(e[t].appId, e[t]));
        var n = appMng.findAppBaseById(e[t].appId);
        n > -1 &&
          (appMng.appsBaseInfo[n].authState =
            e[t].perfData.others.authState || 0);
      }
      r(0, null);
    } catch {
      r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async getPerformance(s, r) {
    try {
      if (!s.appIds) {
        r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
        return;
      }
      for (var p = [], e = s.appIds, t = 0; t < e.length; t++) {
        var n = appMng.getAppPerfById(e[t]);
        n && p.push(n);
      }
      r(0, p);
    } catch {
      r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async getAppResourceList(s, r) {
    try {
      let p = { nodeProApp: [], appBaseArr: [] };
      for (let e = 0; e < this.nodeProAPPs.length; e++)
        for (let t = 0; t < s.length; t++)
          if (this.nodeProAPPs[e].nodeId === s[t]) {
            p.nodeProApp.push(this.nodeProAPPs[e]);
            break;
          }
      for (let e = 0; e < p.nodeProApp.length; e++)
        for (let t = 0; t < p.nodeProApp[e].appPros.length; t++)
          for (let n = 0; n < appMng.appsBaseInfo.length; n++)
            if (
              p.nodeProApp[e].appPros[t].appId === appMng.appsBaseInfo[n].appId
            ) {
              p.appBaseArr.push(appMng.appsBaseInfo[n]);
              break;
            }
      r(0, p);
    } catch {
      r(errMsg.PARAM_NOT_COMPLETE.code, errMsg.PARAM_NOT_COMPLETE.msg);
    }
  }
  async _calculateAppExcessiveInfo(s) {
    let r = new Map();
    r = r.set(s.nodeId, 1);
    for (
      let e = 0;
      s.balancerInstanceArr && e < s.balancerInstanceArr.length;
      e++
    ) {
      let t = s.balancerInstanceArr[e];
      r.set(t.insNodeId, r.has(t.insNodeId) ? r.get(t.insNodeId) + 1 : 1);
    }
    let p = new Map();
    for (let [e, t] of r)
      for (let n = 0; n < this.nodeProAPPs.length; n++) {
        let d = this.nodeProAPPs[n];
        if (d.nodeId === e && d.appPros.length + t > MAX_APP_AMOUNT_PER_NODE) {
          let o = await nodeMng.getNode({ nodeId: e }, function () {});
          p.set(o.nodeName, d.appPros.length + t - MAX_APP_AMOUNT_PER_NODE);
        }
      }
    return p;
  }
  load() {
    var s = fs.existsSync(nodeProAppCfgsDir);
    if (s !== !1) {
      var r = fs.readFileSync(nodeProAppCfgsDir).toString("utf-8"),
        p = "";
      if (r.length === 0) {
        ((p = nodeProAppCfgsDir + ": file data is null"),
          logger.log("fatal", p));
        return;
      }
      var e = JSON.parse(r),
        t = util.isJSON(e);
      if (t === !1) {
        ((p = nodeProAppCfgsDir + ": file data is not json data"),
          logger.log("fatal", p));
        return;
      }
      if (
        (e.hasOwnProperty("version") && (this.version = e.version),
        e.hasOwnProperty("createDate") && (this.createDate = e.createDate),
        e.hasOwnProperty("updateDate") && (this.updateDate = e.updateDate),
        e.hasOwnProperty("nodeProAPPs"))
      )
        for (var n = 0; n < e.nodeProAPPs.length; ++n)
          this.nodeProAPPs.push(e.nodeProAPPs[n]);
    }
  }
  save() {
    var s = JSON.stringify(this);
    (fs.writeFileSync(nodeProAppCfgsDir, s, async function (r) {
      r && logger.log("info", r);
    }),
      appMng.save());
  }
}
module.exports = new NodeProAppMngModel();
