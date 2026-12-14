var fs = require("fs"),
  bodyParser = require("body-parser"),
  express = require("express"),
  router = express.Router();
let request = require("request");
var formidable = require("formidable");
const codeMessage = require("./codeMessage"),
  ManagerName = "RestfulManage",
  csv2Json = require("csvtojson"),
  xss = require("xss");
var CheckModuleClass = require("./CheckModule"),
  driverConfig = new CheckModuleClass(),
  kingConfigModuleClass = require("./KingConfigModule"),
  KingConfigModuleJs = new kingConfigModuleClass();
gateWayInterface = require("./RestfulAPIGateWay");
var restfulInter = new gateWayInterface("127.0.0.1:11002", "", global.isHttp == null ? !0 : global.isHttp),
  publicClass = require("./PublicInterface"),
  pubInter = new publicClass(),
  LogManager = require("./LogInterface"),
  LogManagerObj = new LogManager();
const Json2csvParser = require("json2csv").Parser;
let tenantManager = require("../lib/services/TenantManager");
const pathFunc = require("path");
(router.use(bodyParser.json()), router.use(bodyParser.urlencoded({ extended: !0 })));
var RestfulManagerName = "RestfulManager",
  dataobj = {
    userName: "admin001",
    userId: 1,
    userType: "02",
    tenantId: "c7f1771f-0c8f-4c75-9d71-3b8c4b6bd190",
    roleId: "1",
    catagory: [],
    extendField: {},
    groupId: 2,
    isMultilogin: "0",
    isUse: "1",
    nockName: "nickName",
  },
  COLLECT_PROJECT_TYPE = 5,
  path = require("path"),
  os = require("os");
const { cache } = require("ejs");
var pathSep,
  strPlatFormType = "",
  strCpuArch = os.arch();
((strCpuArch = pubInter.convertObjToUpperCase(strCpuArch)),
  os.type == "Linux"
    ? ((pathSep = "/"), (strPlatFormType = "Linux"))
    : os.type == "Windows_NT"
      ? ((pathSep = "\\"), (strPlatFormType = "Windows"))
      : (pathSep = "/"));
var nFind = __dirname.lastIndexOf(pathSep),
  strDataPath = __dirname.substring(0, nFind);
function GetDriverTypeNum(t) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter function GetDriverTypeNum");
  let r = "";
  switch (t) {
    case "COM":
      r = 0;
      break;
    case "TCP":
      r = 1;
      break;
    case "UDP":
      r = 2;
      break;
    case "TCP/UDP":
      r = 3;
      break;
    default:
      r = "TCP";
      break;
  }
  return (LogManagerObj.traceLog(RestfulManagerName, "Leave function GetDriverTypeNum"), r);
}
function isHttpSuccess(t, r) {
  let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  return typeof t == "object" && t.stack
    ? ((e = codeMessage.SERVER_ERROR),
      (e.message = t.message),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message),
      !1)
    : typeof t == "object" && t.error == "token is invaild"
      ? ((e = codeMessage.TOKEN_HAS_EXPIRED), r.send(e), LogManagerObj.errorLog(RestfulManagerName, e.message), !1)
      : !0;
}
(router.get("/drivers", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter get/drivers");
  let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  (t.query.sysPlatform == null && (t.query.sysPlatform = ""),
    restfulInter.ProcessAsy(
      "post",
      "/DriverManage/getDriverListRestful?ProSysPlatform=" + t.query.sysPlatform,
      { restfulToken: "" },
      function (o) {
        (typeof o == "string" && (o = JSON.parse(o)),
          o.Error == !0
            ? ((e = codeMessage.DRIVER_GET_ERROR),
              (e.message = o.ErrorDesc),
              LogManagerObj.errorLog(RestfulManagerName, e.message),
              r.send(e))
            : ((e.data = pubInter.convertObjToLowerCase(o.rows)),
              e.data.forEach((a) => {
                for (let n = 0; n < a.deviceSeries.length; n++) {
                  let d = a.deviceSeries[n],
                    s = d.indexOf("LB"),
                    l = d.indexOf("RB");
                  if (s != -1 && l != -1) {
                    let i = "";
                    for (let c = 0; c < d.length; c++) {
                      let u = d[c];
                      s != -1
                        ? c == s
                          ? (i += "(")
                          : c == s + 1
                            ? (s = -1)
                            : (i += u)
                        : l != -1
                          ? c == l
                            ? (i += ")")
                            : c == l + 1
                              ? (l = -1)
                              : (i += u)
                          : (i += u);
                    }
                    a.deviceSeries[n] = i;
                  } else a.deviceSeries[n] = d;
                }
              }),
              r.send(e)));
      },
      null,
      null,
      t.headers.tenant_id,
    ));
}),
  router.post("/drivers", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/drivers");
    let e = { code: 0, message: "success", data: [] };
    const o = new formidable.IncomingForm();
    ((o.keepExtensions = !0),
      (o.maxFieldsSize = 20 * 1024 * 1024),
      o.parse(t, (a, n, d) => {
        if (a) {
          ((e.code = 20301),
            (e.message = a.message),
            (e.data = []),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message));
          return;
        }
        if (n.description == null || !n.sysPlatform || !n.creator || !d.driverFile) {
          (r.send(codeMessage.PARAM_NOT_COMPLETE),
            LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
          return;
        }
        let s = global.propertyPath + "/DriverConfig.json",
          l = pubInter.readJson(s);
        if (l.Error) {
          ((e.code = 20301),
            (e.message = l.ErrorDesc),
            (e.data = []),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message));
          return;
        }
        let i = l.data.rows;
        for (let u = 0; u < i.length; u++)
          i[u].key == "SysPlatform"
            ? (i[u].value = n.sysPlatform)
            : i[u].key == "DriverDesc"
              ? (i[u].value = n.description)
              : i[u].key == "OsType"
                ? (i[u].value = n.OsType)
                : (i[u].value = d.driverFile.name);
        var c = { file: d.driverFile, fileKeyName: "chooseFileOfAddDriver" };
        restfulInter.ProcessAsy(
          "post",
          "/DriverManage/AddDriverInfo?Creator=" + n.creator + "&DriverInfo=" + JSON.stringify(i),
          {},
          function (u) {
            if (isHttpSuccess(u, r))
              try {
                if (((u = JSON.parse(u)), u.code == "OK")) {
                  ((e.data = u.data), r.send(e));
                  return;
                }
              } catch {
                ((e.code = codeMessage.DRIVER_ADD_ERROR.code),
                  (e.message = u),
                  r.send(e),
                  LogManagerObj.errorLog(RestfulManagerName, e.message));
                return;
              }
          },
          "multipart/form-data",
          c,
          t.headers.tenant_id,
        );
      }));
  }),
  router.delete("/drivers", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter delete/drivers");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    if (
      !t.body.driverName ||
      !t.body.deviceSeries ||
      !t.body.providerName ||
      !t.body.sysPlatform ||
      !t.body.driverVersion
    ) {
      (r.send(codeMessage.PARAM_NOT_COMPLETE),
        LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
      return;
    }
    var o = "Linux";
    (t.body.platformType && (o = t.body.platformType),
      restfulInter.ProcessAsy(
        "post",
        "/DriverManage/deleteDriverInforestful?DriverName=" +
          t.body.driverName +
          "&ProviderName=" +
          t.body.providerName +
          "&DeviceSeries=" +
          t.body.deviceSeries +
          "&SysPlatform=" +
          t.body.sysPlatform +
          "&DriverVersion=" +
          t.body.driverVersion +
          "&PlatformType=" +
          o,
        {},
        function (a) {
          if (isHttpSuccess(a, r)) {
            if (a != "OK") {
              ((e = codeMessage.DRIVER_DELETE_ERROR),
                (e.message = a),
                r.send(e),
                LogManagerObj.errorLog(RestfulManagerName, e.message));
              return;
            }
            ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC));
          }
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.get("/projects", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter get/projects");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
      o = t.query.projectGroupId,
      a = findProGroupName(void 0, o);
    restfulInter.ProcessAsy(
      "post",
      "/Project/queryProject?ProjectGroupName=" + a + "&proGroupID=" + o,
      {},
      function (n) {
        isHttpSuccess(n, r) &&
          (typeof n == "string" && (n = JSON.parse(n)),
          n.Error
            ? ((e = codeMessage.PROJECT_GET_ERROR),
              (e.message = n.ErrorDesc),
              r.send(e),
              LogManagerObj.errorLog(RestfulManagerName, e.message))
            : ((e = codeMessage.REQUEST_SUC), (e.data = n.rows), r.send(e)));
      },
    );
  }),
  router.post("/projects", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/projects");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
      o = [
        "projectGroupId",
        "projectName",
        "projectId",
        "description",
        "projectVersion",
        "softWareVersion",
        "time",
        "sysPlatform",
        "osType",
        "ListenPort",
      ];
    for (let a = 0; a < o.length; a++)
      if (t.body[o[a]] == null) {
        ((e = codeMessage.PARAM_NOT_COMPLETE),
          (e.message = "\u7F3A\u5C11\u53C2\u6570" + o[a]),
          r.send(e),
          LogManagerObj.errorLog(RestfulManagerName, e.message));
        return;
      }
    addNewProject(dataobj, o, t, r);
  }));
async function addNewProject(t, r, e, o) {
  let a = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
    n = "";
  e.body.projectGroupId == 0
    ? (n = "\u5DE5\u7A0B\u7BA1\u7406")
    : (n = findProGroupName(void 0, e.body.projectGroupId));
  let d = [];
  for (let i = 0; i < r.length; i++) {
    let c = { field: pubInter.convertObjToUpperCase(r[i]), value: e.body[r[i]] };
    d.push(c);
  }
  var s = t;
  d.push(
    { field: "PlatformType", value: "KF3.6" },
    { field: "Creator", value: s.userName },
    { field: "CreateTime", value: e.body.time },
    { field: "Modifier", value: "" },
    { field: "ModifyTime", value: "" },
    { field: "ProjectTypeVersion", value: e.body.softWareVersion },
  );
  var l = { node: n, body: JSON.stringify(d), userInfo: JSON.stringify(s) };
  restfulInter.ProcessAsy("post", "/Project/addNewProject", l, function (i) {
    isHttpSuccess(i, o) &&
      (i != "OK"
        ? ((a = codeMessage.PROJECT_ADD_ERROR),
          (a.message = i),
          o.send(a),
          LogManagerObj.errorLog(RestfulManagerName, a.message))
        : ((codeMessage.REQUEST_SUC.data = []), o.send(codeMessage.REQUEST_SUC)));
  });
}
router.put("/projects", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter put/projects");
  let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
    o = ["projectId", "projectName", "description"];
  for (let u = 0; u < o.length; u++)
    if (t.body[o[u]] == null) {
      ((e = codeMessage.PARAM_NOT_COMPLETE),
        (e.message = "\u7F3A\u5C11\u53C2\u6570" + o[u]),
        r.send(e),
        LogManagerObj.errorLog(RestfulManagerName, e.message));
      return;
    }
  let a = global.sdbPath + "/ProjectGroupList.json",
    n = pubInter.readJson(a);
  if (n.Error) {
    ((e = codeMessage.PROJECT_EDIT_ERROR),
      (e.message = n.ErrorDesc),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  var d = editProject(n.data.ProjectGroupList, t.body, dataobj.userName);
  if (d != "OK") {
    ((e = codeMessage.PROJECT_EDIT_ERROR),
      (e.message = d),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  let s = global.sdbPath + "/" + t.body.projectId + "/1.0.0.1/project/ProjectPorpertyInfo.json",
    l = pubInter.readJson(s);
  if (l.Error) {
    ((e = codeMessage.PROJECT_EDIT_ERROR),
      (e.message = l.ErrorDesc),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  ((l.data.ProjectName = t.body.projectName),
    (l.data.Description = t.body.description),
    (l.data.Modifier = dataobj.userName),
    (l.data.ModifyTime = pubInter.getCurrentTime()),
    (l.data.ListenPort = t.body.listenPort == null ? l.data.ListenPort : t.body.listenPort));
  let i = pubInter.writeJson(a, n.data);
  if (i != "OK") {
    ((e = codeMessage.PROJECT_EDIT_ERROR),
      (e.message = i),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  let c = pubInter.writeJson(s, l.data);
  if (c != "OK") {
    ((e = codeMessage.PROJECT_EDIT_ERROR),
      (e.message = c),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC));
});
function editProject(t, r, e) {
  var o = !1;
  for (let a = 0; a < t.length; a++)
    if (t[a].ProjectID && t[a].ProjectID == r.projectId)
      ((t[a].ProjectName = r.projectName),
        (t[a].Description = r.description),
        (t[a].ModifyTime = pubInter.getCurrentTime()),
        (t[a].Modifier = e),
        (t[a].ListenPort = r.listenPort == null ? t[a].ListenPort : Number(r.listenPort)),
        (o = !0));
    else {
      if (t[a].ProjectID && t[a].ProjectID != r.projectId && t[a].ProjectName == r.projectName)
        return "\u5B58\u5728\u4E0E\u8BE5\u5DE5\u7A0B\u540D\u79F0\u76F8\u540C\u7684\u5DE5\u7A0B";
      if (t[a].ProjectGroupID) {
        let n = editProject(t[a].ProjectObjectList, r);
        if (n == "OK") return n;
      }
    }
  return o ? "OK" : "\u8BE5\u5DE5\u7A0B\u4E0D\u5B58\u5728";
}
router.delete("/projects", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter delete/projects");
  let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  if (!t.body.projectIds) {
    (r.send(codeMessage.PARAM_NOT_COMPLETE),
      LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
    return;
  }
  let o = t.body.projectIds;
  typeof o == "string" && (o = JSON.parse(o));
  let a = global.sdbPath + "/ProjectGroupList.json",
    n = pubInter.readJson(a);
  if (n.Error) {
    ((e = codeMessage.PROJECT_DELETE_ERROR),
      (e.message = n.ErrorDesc),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  let d = n.data.ProjectGroupList;
  var s = [];
  for (let l = 0; l < o.length; l++) {
    let i = findProName(d, o[l]);
    if (i == "") {
      ((e = codeMessage.PROJECT_DELETE_ERROR),
        (e.message = "\u8BE5\u5DE5\u7A0B\u4E0D\u5B58\u5728"),
        r.send(e),
        LogManagerObj.errorLog(RestfulManagerName, e.message));
      return;
    }
    s.push({ ProjectName: i.ProjectName, ProjectID: o[l], ProjectVersion: i.ProjectVersion });
  }
  restfulInter.ProcessAsy(
    "post",
    "/Project/deletProject",
    { array: s, userInfo: JSON.stringify(dataobj) },
    function (l) {
      isHttpSuccess(l, r) &&
        (l != "OK"
          ? ((e = codeMessage.PROJECT_DELETE_ERROR),
            (e.message = l),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message))
          : ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC)));
    },
  );
});
function findProName(t, r) {
  for (let e = 0; e < t.length; e++) {
    if (t[e].ProjectID && t[e].ProjectID == r) return t[e];
    if (t[e].ProjectObjectList) {
      let o = findProName(t[e].ProjectObjectList, r);
      if (o != "") return o;
    }
  }
  return "";
}
function findProGroupName(t, r) {
  if (t == null) {
    let e = global.sdbPath + "/ProjectGroupList.json",
      o = pubInter.readJson(e);
    if (o.Error) return "";
    t = o.data.ProjectGroupList;
  }
  if (r == "root" || r == null) return "\u5DE5\u7A0B\u7BA1\u7406";
  for (let e = 0; e < t.length; e++) {
    if (t[e].ProjectGroupID && t[e].ProjectGroupID == r) return t[e].ProjectGroupName;
    if (t[e].ProjectObjectList) {
      let o = findProGroupName(t[e].ProjectObjectList, r);
      if (o != "") return o;
    }
  }
  return "";
}
(router.get("/devices", function (t, r) {
  const o = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
  var a = pathFunc.join(o, t.body.projectId, "project");
  LogManagerObj.traceLog(RestfulManagerName, "Enter get/devices");
  let n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  if (!t.body.projectId) {
    (r.send(codeMessage.PARAM_NOT_COMPLETE),
      LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
    return;
  }
  let d = pathFunc.join(a, "DeviceGroupInfo.json"),
    s = pubInter.readJson(d);
  if (s.Error) {
    ((n = codeMessage.DEVICE_DELETE_ERROR),
      (n.message = s.ErrorDesc),
      LogManagerObj.errorLog(RestfulManagerName, n.message),
      r.send(n));
    return;
  }
  let l = getDeviceGroupName(s.data.DeviceGroupList, t.body.deviceGroupId);
  restfulInter.ProcessAsy(
    "post",
    "/ProjectDev/getCollectDeviceProperty?ProjectID=" +
      t.body.projectId +
      "&ProjectEdition=" +
      t.body.projectVersion +
      "&DeviceGroup=" +
      l,
    {},
    function (i) {
      if (isHttpSuccess(i, r)) {
        if (typeof i == "string")
          try {
            i = JSON.parse(i);
          } catch {
            ((n = codeMessage.DEVICE_GET_ERROR),
              (n.message = i),
              r.send(n),
              LogManagerObj.errorLog(RestfulManagerName, n.message));
            return;
          }
        ((n = codeMessage.REQUEST_SUC),
          (n.data = []),
          (n.data = pubInter.convertObjToLowerCase(i.rows)),
          r.send(n));
      }
    },
    null,
    null,
    t.headers.tenant_id,
  );
}),
  router.post("/devices", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/devices");
    let e = t.headers.tenant_id,
      o = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    var a = [
      "projectId",
      "deviceGroup",
      "deviceName",
      "description",
      "active",
      "timeout",
      "deviceCollectTime",
      "reconnectInterval",
      "maxReconncetInterval",
      "devAddress",
      "driverName",
      "linkType",
      "serialName",
      "serialBaudRate",
      "serialParity",
      "serialDataBits",
      "serialStopBits",
      "frequencyControlMode",
      "frequencySwitchCondition",
      "devNumber",
      "deviceProvider",
      "systemPlatform",
      "company",
      "driverSeries",
      "clsid",
      "redundancyStyle",
      "redunDeviceName",
      "driverVersion",
      "OsType",
    ];
    for (let f = 0; f < a.length; f++)
      if (t.body[a[f]] == null) {
        ((o = codeMessage.PARAM_NOT_COMPLETE),
          (o.message = "\u7F3A\u5C11\u53C2\u6570" + a[f]),
          LogManagerObj.errorLog(RestfulManagerName, o.message),
          r.send(o));
        return;
      }
    let n = global.propertyPath + "/DeviceProperty.json",
      d = pubInter.readJson(n);
    if (d.Error) {
      ((o = codeMessage.DEVICE_ADD_ERROR),
        (o.message = d.ErrorDesc),
        r.send(o),
        LogManagerObj.errorLog(RestfulManagerName, o.message));
      return;
    }
    let s = d.data.rows;
    for (let f = 0; f < s.length; f++) {
      let p = 0;
      for (p = 0; p < a.length; p++)
        if (s[f].code == pubInter.convertObjToUpperCase(a[p])) {
          if (s[f].valueType == "string") s[f].value = t.body[a[p]];
          else if (s[f].valueType == "number" && s[f].editor.type == "combobox") {
            var l = s[f].editor.options.valueField;
            for (let D = 0; D < s[f].editor.options.data.length; D++)
              if (s[f].editor.options.data[D][l] == t.body[a[p]]) {
                s[f].value = s[f].editor.options.data[D][l];
                break;
              }
          } else (s[f].valueType == "object", (s[f].value = t.body[a[p]]));
          break;
        }
      p == a.length && console.log(s[f].code + ":" + s[f].name);
    }
    let c = pubInter.readJson("Driver/DriverInfo.json");
    if (c.Error) {
      ((o = codeMessage.DEVICE_ADD_ERROR),
        (o.message = c.ErrorDesc),
        r.send(o),
        LogManagerObj.errorLog(RestfulManagerName, o.message));
      return;
    }
    var u = c.data.DriverList.find(function (f) {
      return (
        f.SysPlatform == t.body.systemPlatform &&
        f.DriverName == t.body.driverName &&
        f.DriverVersion == t.body.driverVersion &&
        f.PlatformType == t.body.OsType
      );
    });
    if (u == null) {
      ((o = codeMessage.DEVICE_ADD_ERROR),
        (o.data = [{ 平台: strPlatFormType, 驱动名: t.body.driverName, 版本号: t.body.driverVersion }]),
        (o.message = "\u9A71\u52A8\u7EC4\u4EF6\u5E93\u4E2D\u4E0D\u5B58\u5728\u8BE5\u9A71\u52A8"),
        r.send(o));
      return;
    }
    restfulInter.ProcessAsy(
      "post",
      "/ProjectDev/addNewDevice?ProjectID=" +
        t.body.projectId +
        "&ProjectEdition=" +
        t.body.projectVersion +
        "&GroupName=" +
        t.body.deviceGroup +
        "&DriverVersion=" +
        t.body.driverVersion,
      {
        DeviceInfo: JSON.stringify({ total: s.length, rows: s }),
        DeviceDriverDependFile: u.DependFile,
        OsType: u.PlatformType,
      },
      function (f) {
        if (!isHttpSuccess(f, r)) return;
        let p = {};
        try {
          if (((p = JSON.parse(f)), typeof p == "object" && p.code == "OK")) {
            let D = { code: 0, message: "success", data: [p.DeviceID] };
            r.send(D);
          }
        } catch {
          ((o = codeMessage.DEVICE_ADD_ERROR),
            (o.data = []),
            (o.message = f),
            r.send(o),
            LogManagerObj.errorLog(RestfulManagerName, o.message));
        }
      },
      void 0,
      void 0,
      e,
    );
  }),
  router.delete("/devices", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter delete/devices");
    const o = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let a = pathFunc.join(o, t.body.projectId, "project"),
      n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    if (!t.body.projectId || !t.body.deviceIds || !t.body.deviceGroupId) {
      (r.send(codeMessage.PARAM_NOT_COMPLETE),
        LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
      return;
    }
    let d = getDeviceName(t.body.projectId, a, t.body.deviceIds);
    if (d.code != 0) {
      (r.send(d), LogManagerObj.errorLog(RestfulManagerName, d.message));
      return;
    }
    let s = [];
    for (let u = 0; u < d.data.length; u++) s.push(d.data[u].DeviceName);
    let l = pathFunc.join(a, "DeviceGroupInfo.json"),
      i = pubInter.readJson(l);
    if (i.Error) {
      ((n = codeMessage.DEVICE_DELETE_ERROR),
        (n.message = i.ErrorDesc),
        r.send(n),
        LogManagerObj.errorLog(RestfulManagerName, n.message));
      return;
    }
    let c = getDeviceGroupName(i.data.DeviceGroupList, t.body.deviceGroupId);
    restfulInter.ProcessAsy(
      "post",
      "/ProjectDev/deleteDevice?ProjectID=" +
        t.body.projectId +
        "&ProjectEdition=" +
        t.body.projectVersion +
        "&DeviceGroup=" +
        c,
      { DeviceName: JSON.stringify(s) },
      function (u) {
        isHttpSuccess(u, r) &&
          (u == "OK"
            ? ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC))
            : ((n = codeMessage.DEVICE_DELETE_ERROR),
              (n.data = []),
              (n.message = u),
              r.send(n),
              LogManagerObj.errorLog(RestfulManagerName, n.message)));
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }));
function getDeviceName(t, r, e) {
  let o = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  typeof e == "string" && (e = JSON.parse(e));
  let a = pathFunc.join(r, "DeviceInfo.json"),
    n = pubInter.readJson(a);
  if (n.Error) return ((o = codeMessage.DEVICE_DELETE_ERROR), (o.message = n.ErrorDesc), o);
  var d = n.data.DeviceList;
  for (let s = 0; s < d.length; s++)
    for (let l = 0; l < e.length; l++)
      if (d[s].DeviceID == e[l]) {
        o.data.push(d[s]);
        break;
      }
  return o;
}
function getDeviceGroupName(t, r) {
  if (r == null || r == "root" || r == 0) return "\u8BBE\u5907";
  for (let e = 0; e < t.length; e++) {
    if (t[e].DeviceGroupID && t[e].DeviceGroupID == r) return t[e].DeviceGroupName;
    if (t[e].DeviceObjectList && t[e].DeviceObjectList.length > 0) {
      let o = getDeviceGroupName(t[e].DeviceObjectList, r);
      if (o != "") return o;
    }
  }
  return "";
}
async function devAddressCheck(t, r, e, o, a, n) {
  return new Promise(async (d) => {
    let s = { code: 0, message: "ok", value: void 0 },
      l = t + "/Driver/" + e + ".xml",
      i;
    (a == "66.1.1.1" ? (i = t + "/Driver/lib" + e + ".so") : (i = t + "/Driver/lib" + e + ".so." + a),
      n == "Windows" && (i = t + "/Driver/" + e + ".dll"));
    let c = fs.existsSync(l),
      u = fs.existsSync(i);
    if (!c || !u) {
      ((s.code = -1),
        (s.message = "\u672A\u627E\u5230\u9A71\u52A8\u6587\u4EF6\uFF0C\u9519\u8BEF\u7684\u9A71\u52A8\u8DEF\u5F84"),
        d(s));
      return;
    }
    let f = new Object(),
      p = new Object(),
      D = r,
      m = "",
      g = [":", "/", "|", "_", ","];
    for (let O = 0; O < D.length; O++) {
      let _ = D[O];
      g.indexOf(_) != -1 ? (m += " ") : (m += _);
    }
    let y = o,
      v = "";
    if (y.indexOf("(") != -1 && y.indexOf(")") != -1)
      for (let O = 0; O < y.length; O++) {
        let _ = y[O];
        _ == "(" ? (v += "LB") : _ == ")" ? (v += "RB") : (v += _);
      }
    else v = y;
    let b = { value: 0 },
      R = { nDevAddr: -1, sDevAddr: "" };
    if (!driverConfig.LoadXmlFile(b, l, e, v))
      return (
        (ruseltObj.err = !0),
        (ruseltObj.des =
          "\u8BBE\u5907\u5730\u5740\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
          b.value +
          " " +
          objConfigErrMsg[b.value]),
        ruseltObj
      );
    let S = driverConfig.checkUserDevAddr(b, m, R, e, v);
    if (!S)
      return (
        (ruseltObj.err = !0),
        (ruseltObj.des =
          "\u8BBE\u5907\u5730\u5740\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
          b.value +
          " " +
          objConfigErrMsg[b.value]),
        ruseltObj
      );
    f.nDevAddr = R.nDevAddr;
    if (!(await KingConfigModuleJs.isStringFormat(l, e, !0, v)).isString) {
      if (!S) {
        var T = "";
        for (var h in objConfigErrMsg) h == p.nErrCode && (T = objConfigErrMsg[h]);
        ((s.code = -1),
          (s.message =
            "\u8BBE\u5907\u5730\u5740\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
            p.nErrCode +
            " " +
            T),
          d(s));
        return;
      }
      ((s.value = f.nDevAddr), d(s));
      return;
    }
  });
}
(router.put("/editDevices", async function (t, r) {
  let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
    o = t.query.ProjectID,
    a = t.query.ProjectVersion,
    n = t.body,
    d = pubInter.joinPath(o, a),
    s = [
      "active",
      "description",
      "deviceCollectTime",
      "maxReconncetInterval",
      "reconnectInterval",
      "serialBaudRate",
      "serialDataBits",
      "serialName",
      "serialParity",
      "serialStopBits",
      "timeout",
    ],
    l,
    i,
    c,
    u;
  for (let f = 0; f < n.length; f++) {
    let p = n[f];
    if (!l)
      if (((c = d + "/DeviceInfo.json"), (l = pubInter.readJson(c)), l.Error == !1)) l = l.data;
      else {
        (console.log(l.ErrorDesc),
          (e = codeMessage.DEVICE_EDIT_ERROR),
          (e.message = "\u8BBE\u5907\uFF1A" + p.deviceName + " \u5DF2\u5B58\u5728!"),
          r.send(e));
        return;
      }
    let D = l.DeviceList.find((m) => m.DeviceID === p.deviceId);
    if (!D) {
      ((e = codeMessage.DEVICE_EDIT_ERROR),
        (e.message = "\u8BBE\u5907ID: " + p.deviceId + " \u4E0D\u5B58\u5728!"),
        r.send(e));
      return;
    }
    if (p.deviceName && D.DeviceName != p.deviceName) {
      if (l.DeviceList.find((g) => g.DeviceName === p.deviceName)) {
        ((e = codeMessage.DEVICE_EDIT_ERROR),
          (e.message = "\u8BBE\u5907\uFF1A" + p.deviceName + " \u5DF2\u5B58\u5728!"),
          r.send(e));
        return;
      }
      if (((D.DeviceName = p.deviceName), p.maxReconncetInterval < 0 || p.maxReconncetInterval > 6048e5)) {
        ((e = codeMessage.DEVICE_EDIT_ERROR),
          (e.message =
            "\u8BBE\u5907\uFF1A" +
            p.deviceName +
            "\u6700\u5927\u91CD\u8FDE\u65F6\u95F4\u8303\u56F4\u4E3A0-604800000"),
          r.send(e));
        return;
      }
      if (!i) {
        if (((u = d + "/VarInfo.json"), (i = pubInter.readJson(u)), i.Error == !1)) i = i.data;
        else {
          (console.log(i.ErrorDesc), r.send(i.ErrorDesc));
          return;
        }
        i.TagList.forEach((g) => {
          g.DeviceID == p.deviceId &&
            ((g.DeviceName = p.deviceName),
            g.TagName.startsWith("$DeviceStatusOf")
              ? (g.TagName = "$DeviceStatusOf" + p.deviceName)
              : g.TagName.startsWith("$DeviceControlOf")
                ? (g.TagName = "$DeviceControlOf" + p.deviceName)
                : g.TagName.startsWith("$FrequencyValueOf") && (g.TagName = "$FrequencyValueOf" + p.deviceName));
        });
      }
    }
    if (p.devAddress && D.DevAddress != p.devAddress) {
      let m = await devAddressCheck(d, p.devAddress, D.DriverName, D.DriverSeries, D.DriverVersion, D.OsType);
      if (m.code != 0) {
        (console.log(m.message), (e = codeMessage.DEVICE_EDIT_ERROR), (e.message = m.message), r.send(e));
        return;
      }
      ((D.DevAddress = p.devAddress), (D.nDevNumber = m.value));
    }
    s.forEach((m) => {
      let g = m.charAt(0).toUpperCase() + m.slice(1);
      D[g] = p[m];
    });
  }
  if (l) {
    let f = pubInter.writeJson(c, l);
    if (f != "OK") {
      ((e = codeMessage.DEVICE_EDIT_ERROR), (e.message = f), r.send(e));
      return;
    }
  }
  if (i) {
    let f = pubInter.writeJson(u, i);
    if (f != "OK") {
      ((e = codeMessage.DEVICE_EDIT_ERROR), (e.message = f), r.send(e));
      return;
    }
  }
  r.send(e);
}),
  router.put("/devices", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter put/devices");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    var n = pathFunc.join(a, t.body.projectId, "project"),
      d = [
        "projectId",
        "deviceGroup",
        "deviceName",
        "description",
        "active",
        "timeout",
        "deviceCollectTime",
        "reconnectInterval",
        "maxReconncetInterval",
        "devAddress",
        "driverName",
        "linkType",
        "serialName",
        "serialBaudRate",
        "serialParity",
        "serialDataBits",
        "serialStopBits",
        "frequencyControlMode",
        "frequencySwitchCondition",
        "devNumber",
        "deviceProvider",
        "systemPlatform",
        "company",
        "driverSeries",
        "clsid",
        "redundancyStyle",
        "redunDeviceName",
        "deviceId",
      ];
    for (let v = 0; v < d.length; v++)
      if (t.body[d[v]] == null) {
        ((e = codeMessage.PARAM_NOT_COMPLETE),
          (e.message = "\u7F3A\u5C11\u53C2\u6570" + d[v]),
          r.send(e),
          LogManagerObj.errorLog(RestfulManagerName, e.message));
        return;
      }
    var s = JSON.parse(JSON.stringify(t.body));
    if (((s = pubInter.convertObjToUpperCase(s)), s.MaxReconncetInterval != null)) {
      let v = s.MaxReconncetInterval;
      if (v < 0 || v > 6048e5) {
        ((e = codeMessage.DEVICE_EDIT_ERROR),
          (e.message = "\u6700\u5927\u91CD\u8FDE\u65F6\u95F4\u8303\u56F4\u4E3A0-604800000"),
          r.send(e));
        return;
      }
    }
    let l = global.propertyPath + "/DeviceProperty.json",
      i = pubInter.readJson(l);
    if (i.Error) {
      ((e = codeMessage.DEVICE_ADD_ERROR),
        (e.message = i.ErrorDesc),
        r.send(e),
        LogManagerObj.errorLog(RestfulManagerName, e.message));
      return;
    }
    let c = i.data.rows,
      u = {},
      f = 0;
    for (f = 0; f < c.length; f++)
      if (
        ((u[pubInter.convertObjToUpperCase(c[f].code)] = c[f].valueType),
        c[f].valueType == "number" && c[f].editor.type == "combobox")
      ) {
        let v = 0;
        for (v = 0; v < d.length; v++)
          if (c[f].code == pubInter.convertObjToUpperCase(d[v])) {
            var p = c[f].editor.options.valueField,
              D = c[f].editor.options.textField;
            for (let b = 0; b < c[f].editor.options.data.length; b++)
              if (c[f].editor.options.data[b][D] == t.body[d[v]]) {
                s[pubInter.convertObjToUpperCase(d[v])] = c[f].editor.options.data[b][p];
                break;
              }
            break;
          }
        v == d.length && console.log(c[f].code + ":" + c[f].name);
      }
    let m = pathFunc.join(n, "DeviceInfo.json"),
      g = pubInter.readJson(m);
    if (g.Error) {
      ((e = codeMessage.DEVICE_EDIT_ERROR),
        (e.data = []),
        (e.message = g.ErrorDesc),
        r.send(e),
        LogManagerObj.errorLog(RestfulManagerName, e.message));
      return;
    }
    var y = g.data.DeviceList;
    editDevice(r, y, s, u, t.headers.tenant_id);
  }));
async function editDevice(t, r, e, o, a) {
  let n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
    d = 0;
  for (d = 0; d < r.length; d++)
    if (r[d].DeviceID == e.DeviceID) {
      ((e.RedunDeviceID = r[d].RedunDeviceID), (e.isConfig = r[d].isConfig));
      for (const s in r[d])
        if (r[d][s] != e[s] && s != "DevNumber") {
          let l = await httpEditDevice(e, s, o, a);
          if (!isHttpSuccess(l, t)) return;
          if (l != "OK") {
            ((n = codeMessage.DEVICE_EDIT_ERROR),
              (n.message = l),
              t.send(n),
              LogManagerObj.errorLog(RestfulManagerName, n.message));
            return;
          }
        }
      break;
    }
  d == r.length
    ? ((n = codeMessage.DEVICE_EDIT_ERROR),
      (n.message = "\u8BE5\u8BBE\u5907\u4E0D\u5B58\u5728"),
      t.send(n),
      LogManagerObj.errorLog(RestfulManagerName, n.message))
    : ((codeMessage.REQUEST_SUC.data = []), t.send(codeMessage.REQUEST_SUC));
}
async function httpEditDevice(t, r, e, o) {
  return new Promise((a, n) => {
    restfulInter.ProcessAsy(
      "post",
      "/ProjectDev/editDevice?ProjectID=" +
        t.ProjectID +
        "&ProjectEdition=" +
        t.ProjectVersion +
        "&ProjectName= &DeviceID=" +
        t.DeviceID +
        "&DeviceGroup=" +
        t.DeviceGroup +
        "&DriverDeviceSeries=" +
        t.DriverSeries +
        "&DriverName=" +
        t.DriverName +
        "&CompanyName=" +
        t.Company,
      { code: r, value: t[r], valueType: e[r] },
      function (d) {
        a(d);
      },
      null,
      null,
      o,
    );
  });
}
function isParaComplete(t, r, e) {
  let o = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  for (let a = 0; a < t.length; a++)
    if (r[t[a]] == null)
      if (["uaTrans", "daTrans", "mqTrans", "mqInter"].indexOf(t[a]) != -1) r[t[a]] = t[a] == "mqTrans" ? 1 : 0;
      else
        return (
          (o = codeMessage.PARAM_NOT_COMPLETE),
          (o.message = "\u8F93\u5165\u53C2\u6570\u7F3A\u5C11" + t[a]),
          e.send(o),
          LogManagerObj.errorLog(RestfulManagerName, o.message),
          !1
        );
  return !0;
}
function getVarGroupName(t, r) {
  if (r == null || r == "root" || r == "") return "root";
  for (let e = 0; e < t.length; e++) {
    if (t[e].TagGroupID == r) return t[e].TagGroupName;
    if (t[e].TagObjectList) {
      let o = getVarGroupName(t[e].TagObjectList, r);
      if (o != "") return o;
    }
  }
  return "";
}
(router.post("/variables", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter post/variables");
  let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
    o = [
      "projectId",
      "tagGroupId",
      "tagName",
      "description",
      "deviceName",
      "regName",
      "regAddress",
      "regDataType",
      "tagDataType",
      "accessType",
      "collectTimeInterval",
      "dataConvertType",
      "maxRawValue",
      "minRawValue",
      "maxValue",
      "minValue",
      "nonLinearName",
      "dataConvertCoefficient",
      "dataConvertDeviation",
      "dataCleaningType",
      "valueRangeType",
      "dataCleaningUpperLimit",
      "dataCleaningLowerLimit",
      "changeRate",
      "deadbandRate",
      "tagType",
      "deviceId",
      "channelDriver",
      "deviceSeries",
      "stepSize",
      "nameStepSize",
      "number",
      "storEnable",
      "storMode",
      "storCycle",
      "uaTrans",
      "daTrans",
      "mqTrans",
      "mqInter",
      "spaceTimeName",
      "spaceTimeTagName",
    ];
  if (!isParaComplete(o, t.body, r, !0)) return;
  const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
  let d = pathFunc.join(n, t.body.projectId, "project"),
    s = pathFunc.join(d, "VarGroupInfo.json"),
    l = pubInter.readJson(s);
  if (l.Error) {
    ((e = codeMessage.VARGROUP_ADD_ERROR),
      (e.message = l.ErrorDesc),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  ((t.body.tagGroup = getVarGroupName(l.data.TagGroupList, t.body.tagGroupId)), o.push("tagGroup"));
  let i = global.propertyPath + "/VarProperty.json";
  var c = pubInter.readJson(i);
  if (c.Error) {
    ((e = codeMessage.VAR_ADD_ERROR),
      (e.message = c.ErrorDesc),
      r.send(e),
      LogManagerObj.errorLog(RestfulManagerName, e.message));
    return;
  }
  var u = c.data.rows;
  for (let D = 0; D < u.length; D++) {
    let m = 0;
    for (m = 0; m < o.length; m++)
      if (u[D].key == pubInter.convertObjToUpperCase(o[m])) {
        if (u[D].valueType == "string") u[D].value = t.body[o[m]];
        else if (u[D].valueType == "number" && u[D].editor.type == "combobox") {
          var f = u[D].editor.options.valueField,
            p = u[D].editor.options.textField;
          let g = !1;
          for (let y = 0; y < u[D].editor.options.data.length; y++)
            if (u[D].editor.options.data[y][f] == t.body[o[m]]) {
              ((u[D].value = u[D].editor.options.data[y][f]), (g = !0));
              break;
            }
          if (!g && ["uaTrans", "daTrans", "mqTrans", "mqInter"].indexOf(o[m]) != -1) {
            ((e.code = -1), (e.message = o[m] + " value is wrong."), r.send(e));
            return;
          }
        } else u[D].valueType == "object" ? (u[D].value = JSON.parse(t.body[o[m]])) : (u[D].value = t.body[o[m]]);
        break;
      }
    m == o.length && console.log(u[D].key + ":" + u[D].name);
  }
  restfulInter.ProcessAsy(
    "post",
    "/ProjectVar/submitCollectTagProperty?ProjectID=" +
      t.body.projectId +
      "&ProjectVersion=" +
      t.body.projectVersion,
    { VarInfo: JSON.stringify(c.data) },
    function (D) {
      if (!isHttpSuccess(D, r)) return;
      let m = {};
      try {
        ((m = JSON.parse(D)), typeof m == "object" && m.code == "OK" && r.send(m));
      } catch {
        ((e = codeMessage.VAR_ADD_ERROR),
          (e.message = D),
          r.send(e),
          LogManagerObj.errorLog(RestfulManagerName, e.message));
      }
    },
    null,
    null,
    t.headers.tenant_id,
  );
}),
  router.put("/variables", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter put/variables");
    const o = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    var a = path.join(o, t.body.projectId, "project");
    let n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
      d = [
        "projectId",
        "tagGroupId",
        "tagName",
        "description",
        "deviceName",
        "regName",
        "regAddress",
        "regDataType",
        "tagDataType",
        "accessType",
        "collectTimeInterval",
        "dataConvertType",
        "maxRawValue",
        "minRawValue",
        "maxValue",
        "minValue",
        "nonLinearName",
        "dataConvertCoefficient",
        "dataConvertDeviation",
        "tagId",
        "dataCleaningType",
        "valueRangeType",
        "dataCleaningUpperLimit",
        "dataCleaningLowerLimit",
        "changeRate",
        "deadbandRate",
        "tagType",
        "deviceId",
        "channelDriver",
        "deviceSeries",
        "storEnable",
        "storMode",
        "storCycle",
        "uaTrans",
        "daTrans",
        "mqTrans",
        "mqInter",
        "spaceTimeName",
        "spaceTimeTagName",
      ];
    if (!isParaComplete(d, t.body, r, !1)) return;
    let s = pathFunc.join(a, "VarGroupInfo.json"),
      l = pubInter.readJson(s);
    if (l.Error) {
      ((n = codeMessage.VARGROUP_ADD_ERROR),
        (n.message = l.ErrorDesc),
        r.send(n),
        LogManagerObj.errorLog(RestfulManagerName, n.message));
      return;
    }
    ((t.body.tagGroup = getVarGroupName(l.data.TagGroupList, t.body.tagGroupId)), d.push("tagGroup"));
    let i = global.propertyPath + "/VarProperty.json";
    var c = pubInter.readJson(i);
    if (c.Error) {
      ((n = codeMessage.VAR_ADD_ERROR),
        (n.message = c.ErrorDesc),
        r.send(n),
        LogManagerObj.errorLog(RestfulManagerName, n.message));
      return;
    }
    // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
    if (t.body.preserveHiddenFields === true) {
      const hiddenFields = new Set([
        "SpaceTimeName", "SpaceTimeTagName", "NonLinearName", "DataCleaningType", "ValueRangeType",
        "DataCleaningUpperLimit", "DataCleaningLowerLimit", "ChangeRate", "DeadbandRate", "UaTrans", "DaTrans",
      ]);
      c.data.rows = c.data.rows.filter(row => !hiddenFields.has(row.key));
    }
    // end
    var u = c.data.rows;
    for (let D = 0; D < u.length; D++) {
      let m = 0;
      for (m = 0; m < d.length; m++)
        if (u[D].key == pubInter.convertObjToUpperCase(d[m])) {
          if (u[D].valueType == "string") u[D].value = t.body[d[m]];
          else if (u[D].valueType == "number" && u[D].editor.type == "combobox") {
            var f = u[D].editor.options.valueField,
              p = u[D].editor.options.textField;
            let g = !1;
            for (let y = 0; y < u[D].editor.options.data.length; y++)
              if (u[D].editor.options.data[y][f] == t.body[d[m]]) {
                ((u[D].value = u[D].editor.options.data[y][f]), (g = !0));
                break;
              }
            if (!g && ["uaTrans", "daTrans", "mqTrans", "mqInter"].indexOf(d[m]) != -1) {
              ((n.code = -1), (n.message = d[m] + " value is wrong."), r.send(n));
              return;
            }
          } else
            u[D].valueType == "object" ? (u[D].value = JSON.parse(t.body[d[m]])) : (u[D].value = t.body[d[m]]);
          break;
        }
      m == d.length && console.log(u[D].key + ":" + u[D].name);
    }
    (u.push({ key: "TagID", value: t.body.tagId, valueType: "number" }),
      restfulInter.ProcessAsy(
        "post",
        "/ProjectVar/editCollectTagProperty?ProjectID=" +
          t.body.projectId +
          "&ProjectVersion=" +
          t.body.projectVersion,
        { VarInfo: JSON.stringify(c.data) },
        function (D) {
          isHttpSuccess(D, r) &&
            (D != "OK"
              ? ((n = codeMessage.VAR_EDIT_ERROR),
                (n.message = D),
                r.send(n),
                LogManagerObj.errorLog(RestfulManagerName, n.message))
              : ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC)));
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.delete("/variables", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter delete/variables");
    const o = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let a = path.join(o, t.body.projectId, "project"),
      n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    if (isParaComplete(["projectId", "tagIds"], t.body, r)) {
      var s = getTagName(t.body.projectId, a, t.body.tagIds);
      if (s.code != 0) {
        (r.send(s), LogManagerObj.errorLog(RestfulManagerName, s.message));
        return;
      }
      var l = [];
      for (let i = 0; i < s.data.length; i++) l.push(s.data[i].TagName);
      restfulInter.ProcessAsy(
        "post",
        "/ProjectVar/deleteCollectVariableInfo?ProjectID=" +
          t.body.projectId +
          "&ProjectVersion=" +
          t.body.projectVersion,
        { TagNames: l },
        function (i) {
          if (isHttpSuccess(i, r))
            if (i != "OK") {
              ((n = codeMessage.VAR_DELETE_ERROR),
                (n.message = i),
                r.send(n),
                LogManagerObj.errorLog(RestfulManagerName, n.message));
              return;
            } else ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC));
        },
        null,
        null,
        t.headers.tenant_id,
      );
    }
  }));
function getTagName(t, r, e) {
  let o = { code: 0, message: "", data: [] },
    a = path.join(r, "VarInfo.json"),
    n = pubInter.readJson(a);
  if (n.Error) return ((o.code = codeMessage.VAR_DELETE_ERROR), (o.message = n.ErrorDesc), o);
  for (let d = 0; d < n.data.TagList.length; d++)
    for (let s = 0; s < e.length; s++)
      if (e[s] == n.data.TagList[d].TagID) {
        o.data.push(n.data.TagList[d]);
        break;
      }
  return o;
}
(router.get("/variables", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter get/variables");
  const o = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
  let a = pathFunc.join(o, t.body.projectId, "project"),
    n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
  if (t.body.projectId == null || t.body.tagGroupId == null) {
    (r.send(codeMessage.PARAM_NOT_COMPLETE),
      LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
    return;
  }
  let d = pathFunc.join(a, "VarGroupInfo.json"),
    s = pubInter.readJson(d);
  if (s.Error) {
    ((n = codeMessage.VARGROUP_ADD_ERROR),
      (n.message = s.ErrorDesc),
      r.send(n),
      LogManagerObj.errorLog(RestfulManagerName, n.message));
    return;
  }
  let l = getVarGroupName(s.data.TagGroupList, t.body.tagGroupId);
  restfulInter.ProcessAsy(
    "post",
    "/ProjectVar/getTagProperty?ProjectID=" +
      t.body.projectId +
      "&ProjectVersion=" +
      t.body.projectVersion +
      "&TagGroup=" +
      l,
    { restfulToken: "" },
    function (i) {
      isHttpSuccess(i, r) &&
        (typeof i == "string" && (i = JSON.parse(i)),
        i.Error
          ? ((n = codeMessage.VAR_GET_ERROR),
            (n.message = i.ErrorDesc),
            r.send(n),
            LogManagerObj.errorLog(RestfulManagerName, n.message))
          : ((n = codeMessage.REQUEST_SUC), (n.data = pubInter.convertObjToLowerCase(i.rows)), r.send(n)));
    },
    null,
    null,
    t.headers.tenant_id,
  );
}),
  router.post("/registers", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter get/registers");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    isParaComplete(["projectId", "deviceName"], t.body, r) &&
      restfulInter.ProcessAsy(
        "post",
        "/ProjectVar/getRegisterNames?ProjectID=" +
          t.body.projectId +
          "&ProjectVersion=" +
          t.body.projectVersion +
          "&DeviceName=" +
          t.body.deviceName,
        {},
        function (a) {
          if (isHttpSuccess(a, r))
            if ((typeof a == "string" && (a = JSON.parse(a)), a.Error)) {
              ((e = codeMessage.VAR_REG_ERROR),
                (e.message = a.ErrorDesc),
                r.send(e),
                LogManagerObj.errorLog(RestfulManagerName, e.message));
              return;
            } else {
              e.data = [];
              for (let n = 0; n < a.data.length; n++) e.data.push(a.data[n].text);
              r.send(e);
            }
        },
        null,
        null,
        t.headers.tenant_id,
      );
  }),
  router.post("/registerdatatypes", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter get/registerdatatypes");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    isParaComplete(["projectId", "deviceName", "regName"], t.body, r) &&
      restfulInter.ProcessAsy(
        "post",
        "/ProjectVar/getDataTypeByRegName?ProjectID=" +
          t.body.projectId +
          "&ProjectVersion=" +
          t.body.projectVersion +
          "&DeviceName=" +
          t.body.deviceName +
          "&RegName=" +
          t.body.regName,
        {},
        function (a) {
          if (isHttpSuccess(a, r))
            if ((typeof a == "string" && (a = JSON.parse(a)), a.Error)) {
              ((e = codeMessage.VAR_REG_DATATYPE_ERROR),
                (e.message = a.ErrorDesc),
                r.send(e),
                LogManagerObj.errorLog(RestfulManagerName, e.message));
              return;
            } else ((e = codeMessage.REQUEST_SUC), (e.data = []), (e.data = a.data), r.send(e));
        },
        null,
        null,
        t.headers.tenant_id,
      );
  }),
  router.post("/addStorageConfig", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/addStorageConfig");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] },
      o = ["body", "dbtype", "proID", "proName", "proVer", "tagGroup"];
    if (isParaComplete(o, t.body, r)) {
      for (var a = t.body.dbtype, n = JSON.parse(xss(t.body.body)), d = {}, s = 0; s < n.length; s++)
        d[n[s].field] = n[s].value;
      if (a == "6") {
        if (
          ((o = [
            "Active",
            "DataSourceName",
            "DeploymentMode",
            "Description",
            "HostName",
            "Port",
            "Password",
            "StorageInterval",
            "TimeOut",
          ]),
          !isParaComplete(o, d, r))
        )
          return;
      } else if (a == "12") {
        if (
          ((o = [
            "Active",
            "DBName",
            "Description",
            "HostName",
            "Port",
            "UserName",
            "Password",
            "ConnectInterval",
            "Cache",
            "CachePath",
            "CacheFileSize",
          ]),
          !isParaComplete(o, d, r))
        )
          return;
      } else {
        if (
          ((o = [
            "Active",
            "Cache",
            "CacheFileSize",
            "CachePath",
            "DBName",
            "Description",
            "DockerHostName",
            "HostName",
            "Model",
            "Password",
            "Port",
            "StorageInterval",
            "TableNames",
            "TableStructrue",
            "TagGroup",
            "TagGroupActive",
            "UserName",
          ]),
          !isParaComplete(o, d, r) || ((o = ["tabName", "tabStrc"]), !isParaComplete(o, t.body, r)))
        )
          return;
        var l = JSON.parse(xss(t.body.tabName));
        if (
          (l.length == 0 &&
            ((e = codeMessage.STORAGE_ADD_OTHER_ERROR),
            (e.message = "\u8868\u540D\u79F0\u53C2\u6570\u9519\u8BEF"),
            (e.data = []),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message)),
          (o = ["bool", "int", "float", "double", "char"]),
          !isParaComplete(o, l[0], r))
        )
          return;
        var i = JSON.parse(xss(t.body.tabStrc));
        if (
          (i.length == 0 &&
            ((e = codeMessage.STORAGE_ADD_OTHER_ERROR),
            (e.message = "\u8868\u7ED3\u6784\u53C2\u6570\u9519\u8BEF"),
            (e.data = []),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message)),
          (o = ["DataVersion", "ProjectName", "GroupName", "AlarmGroupName"]),
          !isParaComplete(o, i[0], r))
        )
          return;
      }
      restfulInter.ProcessAsy("post", "/Project/addStorageConfig", t.body, function (c) {
        isHttpSuccess(c, r) &&
          (c == "OK"
            ? ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC))
            : ((e = codeMessage.STORAGE_ADD_OTHER_ERROR),
              (e.message = c),
              (e.data = []),
              r.send(e),
              LogManagerObj.errorLog(RestfulManagerName, e.message)));
      });
    }
  }),
  router.post("/editStorageConfig", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/editStorageConfig");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    isParaComplete(["proID", "proVer", "proName", "changeValue", "StorageID", "field", "valueType"], t.body, r) &&
      restfulInter.ProcessAsy(
        "post",
        "/Project/editStorageConfig?proID=" +
          t.body.proID +
          "&proVer=" +
          t.body.proVer +
          "&proName=" +
          t.body.proName +
          "&changeValue=" +
          t.body.changeValue +
          "&StorageID=" +
          t.body.StorageID,
        t.body,
        function (a) {
          isHttpSuccess(a, r) &&
            (a == "OK"
              ? r.send(codeMessage.REQUEST_SUC)
              : ((e = codeMessage.STORAGE_EDIT_OTHER_ERROR),
                (e.message = a),
                (e.data = []),
                r.send(e),
                LogManagerObj.errorLog(RestfulManagerName, e.message)));
        },
      );
  }),
  router.post("/editPropertyTable", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/editPropertyTable");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    restfulInter.ProcessAsy(
      "post",
      "/Project/editPropertyTable?proID=" +
        t.query.proID +
        "&proVer=" +
        t.query.proVer +
        "&proName=" +
        t.query.proName +
        "&tabType=" +
        t.query.tabType +
        "&StorageID=" +
        t.query.StorageID,
      t.body,
      function (o) {
        isHttpSuccess(o, r) &&
          (o == "OK"
            ? r.send(codeMessage.REQUEST_SUC)
            : ((e = codeMessage.STORAGE_EDIT_OTHER_ERROR),
              (e.message = o),
              (e.data = []),
              r.send(e),
              LogManagerObj.errorLog(RestfulManagerName, e.message)));
      },
    );
  }),
  router.post("/publishProjectInfo", function (t, r) {
    (LogManagerObj.traceLog(RestfulManagerName, "Enter post/publishProjectInfo"),
      isParaComplete(
        [
          "CreateTime",
          "Creator",
          "Description",
          "GroupName",
          "Modifier",
          "ModifyTime",
          "ProjectID",
          "ProjectName",
          "ProjectTypeVersion",
          "ProjectVersion",
          "ProState",
          "SysPlatform",
        ],
        t.body,
        r,
      ) &&
        restfulInter.ProcessAsy(
          "post",
          "/Project/publishProjectInfo?proGroupName=" +
            t.query.proGroupName +
            "&token=" +
            t.query.token +
            "&userInfo=" +
            t.query.userInfo,
          t.body,
          function (o) {
            isHttpSuccess(o, r) && (r.send(o), LogManagerObj.errorLog(RestfulManagerName, o));
          },
        ));
  }),
  router.post("/updateProjectToApp", function (t, r) {
    (LogManagerObj.traceLog(RestfulManagerName, "Enter post/updateProjectToApp"),
      restfulInter.ProcessAsy(
        "post",
        "/Project/updateProjectToApp?userName=" + t.query.userName + "&token=" + t.query.token,
        t.body,
        function (e) {
          isHttpSuccess(e, r) && (r.send(e), LogManagerObj.errorLog(RestfulManagerName, e));
        },
      ));
  }),
  router.post("/getRunProjectExam", function (t, r) {
    (LogManagerObj.traceLog(RestfulManagerName, "Enter post/getRunProjectExam"),
      restfulInter.ProcessAsy("post", "/Project/getRunProjectExam?token=" + t.query.token, t.body, function (e) {
        isHttpSuccess(e, r) &&
          (typeof e == "string" && (e = JSON.parse(e)), r.send(e), LogManagerObj.errorLog(RestfulManagerName, e));
      }));
  }),
  router.post("/getStorageList", function (t, r) {
    (LogManagerObj.traceLog(RestfulManagerName, "Enter post/getStorageList"),
      restfulInter.ProcessAsy(
        "post",
        "/Project/getStorageList?proID=" + t.query.proID + "&proVer=" + t.query.proVer,
        t.body,
        function (e) {
          isHttpSuccess(e, r) &&
            (typeof e == "string" && (e = JSON.parse(e)),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e));
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.post("/getDBAPPpropety", function (t, r) {
    (LogManagerObj.traceLog(RestfulManagerName, "Enter post/getDBAPPpropety"),
      restfulInter.ProcessAsy(
        "post",
        "/Project/getDBAPPpropety?proID=" +
          t.query.proID +
          "&proVer=" +
          t.query.proVer +
          "&dbtype=" +
          t.query.dbtype,
        t.body,
        function (e) {
          isHttpSuccess(e, r) &&
            (typeof e == "string" && (e = JSON.parse(e)),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e));
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.delete("/storages", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter delete/storages");
    let e = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
    isParaComplete(["projectId", "projectVersion", "storageId"], t.body, r) &&
      restfulInter.ProcessAsy(
        "post",
        "/Project/reduceStroage?proID=" +
          t.body.projectId +
          "&proVer=" +
          t.body.projectVersion +
          "&configID=" +
          t.body.storageId,
        {},
        function (a) {
          isHttpSuccess(a, r) &&
            (a == "OK"
              ? r.send(codeMessage.REQUEST_SUC)
              : ((e = codeMessage.STORAGE_DELETE_ERROR),
                (e.message = a),
                r.send(e),
                LogManagerObj.errorLog(RestfulManagerName, e.message)));
        },
      );
  }));
function isParaCompleteResult(t, r) {
  for (let e = 0; e < t.length; e++)
    if (r[t[e]] == null)
      return {
        noerr: !1,
        objReturn: {
          code: codeMessage.PARAM_NOT_COMPLETE.code,
          data: [],
          message: "\u8F93\u5165\u53C2\u6570\u7F3A\u5C11" + t[e],
        },
      };
  return { noerr: !0 };
}
function checkFromDriver(t, r) {
  return new Promise((e, o) => {
    let a = [
      "accessType",
      "tagDataType",
      "regName",
      "regAddress",
      "regDataType",
      "driverName",
      "deviceSeries",
      "driverVersion",
      "sysPlatform",
      "driverCompany",
      "OsType",
    ];
    var n = isParaCompleteResult(a, t);
    if (!n.noerr) {
      e(n.objReturn);
      return;
    }
    var d = {};
    for (let s = 0; s < a.length; s++) {
      let l = pubInter.convertObjToUpperCase(a[s]),
        i = t[a[s]];
      d[l] = i;
    }
    restfulInter.ProcessAsy(
      "post",
      "/ProjectVar/submitCollectTagPropertyFromDriver",
      d,
      function (s) {
        s != "OK"
          ? e({ code: codeMessage.VAR_ADD_ERROR.code, data: [], message: s })
          : ((codeMessage.REQUEST_SUC.data = []), e(codeMessage.REQUEST_SUC));
      },
      null,
      null,
      r,
    );
  });
}
router.post("/submitCollectTagPropertyFromDriver", async function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter post/submitCollectTagPropertyFromDriver");
  var e = [];
  for (let a = 0; a < t.body.length; a++) {
    var o = await checkFromDriver(t.body[a], t.headers.tenant_id);
    e.push(o);
  }
  r.send(e);
});
let checkTransConfigObj = {
  ipprotCheck: {
    validator: function (t, r) {
      var e =
        /^(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\:([0-9]|[1-9]\d{1,3}|[1-5]\d{4}|6[0-5]{2}[0-3][0-5])$/;
      return e.test(t);
    },
    message: "\u8BF7\u8F93\u5165\u6B63\u786E\u7684IP:port,\u5982:127.0.0.1:1883",
  },
  tranTime: {
    validator: function (t, r) {
      return /^([5-9]\d{2}|[1-9]\d{3}|[1-5]\d{4}|60000)$/.test(t);
    },
    message: "\u8BF7\u8F93\u5165[500ms-1min]\u7684\u6574\u6570",
  },
  integer: {
    validator: function (t, r) {
      return /^[0-9]\d*$/.test(t);
    },
    message: "\u8BF7\u8F93\u5165\u6B63\u786E\u7684\u6574\u6570",
  },
  timeNum: {
    validator: function (t, r) {
      return !!(/^[1-9]\d*$/.test(t) && 1 <= 1 * parseInt(t) && 1 * parseInt(t) <= 24);
    },
    message: "\u8BF7\u8F93\u5165[1-24]\u7684\u6574\u6570",
  },
  IPCheck: {
    validator: function (t, r) {
      return /^(25[0-5]|2[0-4]\d|[0-1]\d{2}|[1-9]?\d)\.(25[0-5]|2[0-4]\d|[0-1]\d{2}|[1-9]?\d)\.(25[0-5]|2[0-4]\d|[0-1]\d{2}|[1-9]?\d)\.(25[0-5]|2[0-4]\d|[0-1]\d{2}|[1-9]?\d)$/.test(
        t,
      );
    },
    message: "\u8BF7\u8F93\u5165\u6B63\u786E\u7684IP\u5730\u5740",
  },
  portNum: {
    validator: function (t, r) {
      return !!(/^[1-9]\d*$/.test(t) && 1 <= 1 * parseInt(t) && 1 * parseInt(t) <= 65535);
    },
    message: "\u8BF7\u8F93\u5165[0-65535]\u7AEF\u53E3\u53F7",
  },
  errNUm: {
    validator: function (t, r) {
      return !!(/^[1-9]\d*$/.test(t) && 1 <= 1 * parseInt(t) && 1 * parseInt(t) <= 100);
    },
    message: "\u8BF7\u8F93\u5165[0-100]\u6574\u6570",
  },
  awsAddr: {
    validator: function (t, r) {
      return !(t.indexOf("<") != -1 || t.indexOf(">") != -1);
    },
    message: "\u8BF7\u8F93\u5165\u6B63\u786E\u7684AWS\u5730\u5740",
  },
  LetterCharacter: {
    validator: function (t, r) {
      var e = t.search(/^[\w\u4e00-\u9fa5]+$/);
      return e != -1;
    },
    message:
      "\u8BF7\u8F93\u5165\u6570\u5B57\u3001\u5B57\u6BCD\u3001\u6C49\u5B57\u4E0E\u4E0B\u5212\u7EBF\u4E4B\u95F4\u7684\u7EC4\u5408",
  },
  maxVolum: {
    validator: function (t, r) {
      return !!(/^[1-9]\d*$/.test(t) && 100 <= 1 * parseInt(t) && 1 * parseInt(t) <= 10240);
    },
    message: "\u8BF7\u8F93\u5165[100-10240]\u6574\u6570",
  },
};
function checkTransConfigPropertyValue(t) {
  let r = { code: 0, message: "OK", data: [] };
  if (t.editor != null && t.editor.options != null && t.editor.options.data != null) {
    let e = t.editor.options.data,
      o = !1;
    for (let a = 0; a < e.length; a++) {
      let n = e[a].id;
      if (t.value + "" == n + "") {
        o = !0;
        break;
      }
    }
    if (!o) return ((r.code = -1), (r.message = "The value of '" + t.field + "' is wrong."), r);
  }
  if (t.editor != null && t.editor.options != null && t.editor.options.required && t.value == "")
    return ((r.code = -1), (r.message = "The value of '" + t.field + "' is required."), r);
  if (t.editor != null && t.editor.options != null && t.editor.options.validType && t.value != "") {
    let e = !1,
      o = "",
      a = t.editor.options.validType.length;
    if (t.editor.options.validType.length == 2)
      ((e = checkTransConfigObj[t.editor.options.validType[1]].validator(t.value)),
        (o = checkTransConfigObj[t.editor.options.validType[1]].message));
    else if (a == 1) {
      let n;
      (checkTransConfigObj[t.editor.options.validType[0]] == null
        ? (n = "maxVolum")
        : (n = t.editor.options.validType[0]),
        (e = checkTransConfigObj[n].validator(t.value)),
        (o = checkTransConfigObj[n].message));
    }
    if (!e) return ((r.code = -1), (r.message = "The value of " + t.field + " is wrong." + o), r);
  }
  return r;
}
(router.post("/getRegisterNamesFromDriver", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter get/getRegisterNamesFromDriver");
  let e = ["driverName", "deviceSeries", "driverVersion", "sysPlatform", "driverCompany", "OsType"];
  if (isParaComplete(e, t.body, r)) {
    var o = {};
    for (j = 0; j < e.length; j++) {
      let a = pubInter.convertObjToUpperCase(e[j]),
        n = t.body[e[j]];
      o[a] = n;
    }
    restfulInter.ProcessAsy(
      "post",
      "/ProjectVar/getRegisterNamesFromDriver",
      o,
      function (a) {
        let n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
        if (isHttpSuccess(a, r))
          if ((typeof a == "string" && (a = JSON.parse(a)), a.Error)) {
            ((n = codeMessage.VAR_REG_ERROR),
              (n.message = a.ErrorDesc),
              r.send(n),
              LogManagerObj.errorLog(RestfulManagerName, n.message));
            return;
          } else {
            ((n = codeMessage.REQUEST_SUC), (n.data = []));
            for (let d = 0; d < a.data.length; d++) n.data.push(a.data[d].text);
            r.send(n);
          }
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }
}),
  router.post("/getDataTypeByRegNameFromDriver", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter get/getDataTypeByRegNameFromDriver");
    let e = ["regName", "driverName", "deviceSeries", "driverVersion", "sysPlatform", "driverCompany", "OsType"];
    if (isParaComplete(e, t.body, r)) {
      var o = {};
      for (j = 0; j < e.length; j++) {
        let a = pubInter.convertObjToUpperCase(e[j]),
          n = t.body[e[j]];
        o[a] = n;
      }
      restfulInter.ProcessAsy("post", "/ProjectVar/getDataTypeByRegNameFromDriver", o, function (a) {
        let n = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
        if (isHttpSuccess(a, r))
          if ((typeof a == "string" && (a = JSON.parse(a)), a.Error)) {
            ((n.code = codeMessage.VAR_REG_DATATYPE_ERROR.code),
              (n.message = a.ErrorDesc),
              r.send(n),
              LogManagerObj.errorLog(RestfulManagerName, n.message));
            return;
          } else {
            for (let d = 0; d < a.data.length; d++) n.data.push(a.data[d].text);
            r.send(n);
          }
      });
    }
  }),
  router.post("/addTransConfig", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/addTransConfig");
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.transType,
      a = pubInter.readJson(global.propertyPath + "/selectConfig.json");
    if (a.Error) {
      ((e.code = -1), (e.message = a), r.send(e));
      return;
    }
    let n = a.data.transConfig;
    var d = {
      name: "\u4E91\u5E73\u53F0\u7C7B\u578B",
      field: "transType",
      value: o,
      group: "\u9009\u62E9",
      editor: {
        type: "combobox",
        options: { data: n, editable: !1, valueField: "id", textField: "text", panelHeight: "auto" },
      },
    };
    let s = pubInter.readJson(global.propertyPath + "/transConfig.json"),
      l;
    for (let g = 0; g < n.length; g++) o + "" == n[g].id + "" && (l = n[g].text);
    let i = { "WellinTech-MQTT": "MQTTInterface", 亚马逊: "Amazon", DataCenter: "DataCenter" };
    if (l == null || i[l] == null) {
      ((e.code = -1), (e.message = "The transType is not wrong"), r.send(e));
      return;
    }
    let c = t.body,
      u = s.data[i[l]].rows,
      f = [],
      p = [];
    (Object.keys(c).forEach((g) => {
      f.push(g);
    }),
      u.forEach((g) => {
        p.push(g.field);
      }));
    let D = ["CACertificate", "ClientCert", "ClientPrivateKey"];
    for (let g = 0; g < p.length; g++) {
      let y = p[g];
      if (f.indexOf(y) == -1 && D.indexOf(y) == -1) {
        ((e.code = -1), (e.message = "The field of '" + p[g] + "' is not found."), r.send(e));
        return;
      }
      u.forEach((v) => {
        v.field == y && (v.value = c[y]);
      });
    }
    for (let g = 0; g < u.length; g++) {
      let y = u[g],
        v = checkTransConfigPropertyValue(y);
      if (v.code == -1) {
        r.send(v);
        return;
      }
    }
    let m = {
      _restfulInerface: "true",
      proID: t.query.proID,
      transType: JSON.stringify(d),
      body: JSON.stringify(u),
    };
    restfulInter.ProcessAsy(
      "post",
      "/Project/addTransConfig",
      {},
      function (g) {
        (g != "OK" && ((e.code = -1), (e.message = g)), r.send(e));
      },
      "multipart/form-data",
      m,
      t.headers.tenant_id,
    );
  }),
  router.get("/findTransConfigs", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/findTransConfig");
    let e = t.query.proID,
      o = t.query.proVer;
    restfulInter.ProcessAsy("post", "/Project/getTransDBConfig?proID=" + e + "&proVer=" + o, t.body, function (a) {
      let n = {};
      ((n.code = 0), (n.message = "OK"), (n.data = JSON.parse(a)), r.send(n));
    });
  }),
  router.get("/findOneTransConfig", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/findOneTransConfig");
    let e = t.query.proID,
      o = t.query.proVer,
      a = t.query.StorageID,
      n = t.query.ProjectName;
    restfulInter.ProcessAsy(
      "post",
      "/Project/queryOneTrans?proID=" + e + "&proVer=" + o + "&StorageID=" + a + "&ProjectName=" + n,
      t.body,
      function (d) {
        let s = {},
          l = [],
          i = JSON.parse(d);
        if (i.code == -1) {
          r.send(i);
          return;
        }
        (i.map((c, u) => {
          "name" in c && "value" in c && l.push({ field: c.field, name: c.name, value: c.value });
        }),
          (s.code = 0),
          (s.message = "OK"),
          (s.data = l),
          r.send(s));
      },
    );
  }),
  router.delete("/deleteTransConfig", function (t, r) {
    LogManagerObj.traceLog(RestfulManagerName, "Enter post/deleteTransConfig");
    let e = t.query.proID,
      o = t.query.proVer,
      a = t.query.configID,
      n = t.query.ProjectName;
    restfulInter.ProcessAsy(
      "post",
      "/Project/reduceTrans?proID=" + e + "&proVer=" + o + "&configID=" + a + "&ProjectName=" + n,
      t.body,
      function (d) {
        let s = {};
        (d != "OK" && (s.code = -1), (s.code = 0), (s.message = d), (s.data = []), r.send(s));
      },
    );
  }));
function checkField(t, r) {
  if (t.editor != null && t.editor.options != null && t.editor.options.data != null) {
    for (var e = 0; e < t.editor.options.data.length; e++) if (t.editor.options.data[e].id == r) return !0;
    return !1;
  }
  return !0;
}
(router.post("/updateTransConfig", function (t, r) {
  LogManagerObj.traceLog(RestfulManagerName, "Enter post/updateTransConfig");
  let e = { code: 0, message: "OK", data: [] },
    o = t.query.proID,
    a = t.query.proVer,
    n = t.query.StorageID,
    d = t.query.ProjectName,
    s = t.body,
    l = Object.keys(s),
    i = [],
    c = ["CAFile", "PublicKeyFile", "PrivateKeyFile", "CACertificate", "ClientCert", "ClientPrivateKey"];
  for (let u = 0; u < c.length; u++) {
    let f = c[u];
    if (f in s) {
      ((e.code = -1), (e.message = "The key of '" + f + "' is unsupported."), r.send(e));
      return;
    }
  }
  restfulInter.ProcessAsy(
    "post",
    "/Project/queryOneTrans?proID=" + o + "&proVer=" + a + "&StorageID=" + n + "&ProjectName=" + d,
    t.body,
    function (u) {
      let f = JSON.parse(u);
      for (let p = 0; p < l.length; p++) {
        let D = l[p],
          m;
        for (let g = 0; g < f.length; g++)
          if (((m = f[g]), m.field == D)) {
            if (!checkField(m, s[D])) {
              ((e.code = -1), (e.message = "The value of " + D + " is wrong."), r.send(e));
              return;
            }
            m.value = s[D];
            let y = checkTransConfigPropertyValue(m);
            if (y.code == -1) {
              r.send(y);
              return;
            }
            i.push(m);
            break;
          }
      }
      ((t.body = i),
        restfulInter.ProcessAsy(
          "post",
          "/Project/editTransConfig?proID=" + o + "&proVer=" + a + "&StorageID=" + n + "&ProjectName=" + d,
          t.body,
          function (p) {
            if (p != "OK") {
              try {
                p = JSON.parse(p);
              } catch {
                ((e.code = -1), (e.message = p), r.send(e));
                return;
              }
              p.code == -1 && r.send(p);
            } else ((e.message = p), r.send(e));
          },
          null,
          null,
          t.headers.tenant_id,
        ));
    },
    null,
    null,
    t.headers.tenant_id,
  );
}),
  router.post("/updateCATransConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.proID,
      a = t.query.proVer,
      n = t.query.StorageID,
      d = t.query.ProjectName;
    const s = new formidable.IncomingForm();
    ((s.keepExtensions = !0),
      (s.maxFieldsSize = 500 * 1024 * 1024),
      s.parse(t, (l, i, c) => {
        if (l) {
          ((e.code = -1),
            (e.message = l.message),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message));
          return;
        }
        let u = typeof c.modyCAFile,
          f = ["modyCAFile", "modyPublicKeyFile", "modyPrivateKeyFile"],
          p = Object.keys(c);
        for (let m = 0; m < p.length; m++) {
          let g = p[m];
          if (f.indexOf(g) == -1) {
            ((e.code = -1), (e.message = "The key of " + g + " is wrong."), r.send(e));
            return;
          }
        }
        let D = {
          _restfulInerface: "true",
          modyCAFile: c.modyCAFile == null || c.modyCAFile.name == "" ? "" : c.modyCAFile,
          modyCAFile_filename: c.modyCAFile == null ? "" : c.modyCAFile.name,
          modyPublicKeyFile:
            c.modyPublicKeyFile == null || c.modyPublicKeyFile.name == "" ? "" : c.modyPublicKeyFile,
          modyPublicKeyFile_filename: c.modyPublicKeyFile == null ? "" : c.modyPublicKeyFile.name,
          modyPrivateKeyFile:
            c.modyPrivateKeyFile == null || c.modyPrivateKeyFile.name == "" ? "" : c.modyPrivateKeyFile,
          modyPrivateKeyFile_filename: c.modyPrivateKeyFile == null ? "" : c.modyPrivateKeyFile.name,
          id: n,
          proID: o,
          proVer: a,
        };
        restfulInter.ProcessAsy(
          "post",
          "/Project/queryOneTrans?proID=" + o + "&proVer=" + a + "&StorageID=" + n + "&ProjectName=" + d,
          t.body,
          function (m) {
            let g = JSON.parse(m);
            if (g.code == -1) {
              ((e.code = -1), (e.message = g.message), r.send(e));
              return;
            }
            ((D.body = m),
              restfulInter.ProcessAsy(
                "post",
                "/Project/editTransCAFile?ProjectName=" + d,
                {},
                function (y) {
                  y == "OK" && r.send(e);
                },
                "multipart/form-data",
                D,
              ));
          },
        );
      }));
  }),
  router.post("/exportTags", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.ProjectID,
      a = t.query.ProjectVersion,
      n = t.query.SystemType + "",
      d = t.query.Type,
      s = t.query.ProjectName,
      l = t.query.AllExportFlag;
    if (n.trim() != "1" && n.trim() != "2") {
      ((e.code = -1), (e.message = "The param of SystemType is wrong. 1 if windows, 2 if Liunx."), r.send(e));
      return;
    }
    if (d != "json" && d != "csv") {
      ((e.code = -1), (e.message = "The param of Type is wrong. Type is json or csv."), r.send(e));
      return;
    }
    if (l != "true" && l != "false") {
      ((e.code = -1), (e.message = "The param of AllExportFlag is wrong. Type is true or false."), r.send(e));
      return;
    }
    if (l != "true" && (t.body == null || t.body.ExportTagList == null || t.body.ExportTagList.length == 0)) {
      ((e.code = -1), (e.message = "The param of body is wrong."), r.send(e));
      return;
    }
    restfulInter.ProcessAsy(
      "post",
      "/ProjectVar/exportCollectTag?ProjectID=" +
        o +
        "&ProjectVersion=" +
        a +
        "&SystemType=" +
        n +
        "&Type=" +
        d +
        "&ProjectName=" +
        s +
        "&AllExportFlag=" +
        l,
      t.body,
      function (i) {
        (typeof i == "string" && (i = JSON.parse(i)),
          i.Error ? ((e.code = -1), (e.message = i.data)) : (e.data = "/kingioserver/export/" + i.data),
          r.send(e));
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }),
  router.post("/importTags", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const o = new formidable.IncomingForm();
    ((o.keepExtensions = !0),
      (o.maxFieldsSize = 500 * 1024 * 1024),
      o.parse(t, (a, n, d) => {
        if (a) {
          ((e.code = -1),
            (e.message = a.message),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message));
          return;
        }
        if (d.uploadDatas == null) {
          ((e.code = -1), (e.message = "The property of 'uploadDatas' is not found."), r.send(e));
          return;
        }
        if (d.uploadDatas.name == "") {
          ((e.code = -1), (e.message = "File is not found."), r.send(e));
          return;
        }
        var s = { file: d.uploadDatas, fileKeyName: "uploadDatas" };
        restfulInter.ProcessAsy(
          "post",
          "/ProjectVar/ImportCollectTag?ProjectID=" +
            t.query.ProjectID +
            "&SystemPlatform=" +
            t.query.SystemPlatform +
            "&ProjectVersion=" +
            t.query.ProjectVersion +
            "&SystemType=" +
            t.query.SystemType +
            "&Type=" +
            t.query.Type +
            "&TagGroup=" +
            t.query.TagGroup +
            "&ProjectName=" +
            t.query.ProjectName,
          t.body,
          function (l) {
            try {
              let i = JSON.parse(l);
              (i.code == "OK" || ((e.code = -1), (e.message = i.code)), (e.data = i.ids));
            } catch {
              ((e.code = -1), (e.message = l));
            }
            r.send(e);
          },
          "multipart/form-data",
          s,
          t.headers.tenant_id,
        );
      }));
  }),
  router.post("/addVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    restfulInter.ProcessAsy(
      "post",
      "/ProjectVar/submitCollectTagPropertyMultiple?ProjectID=" +
        t.query.ProjectID +
        "&ProjectVersion=" +
        t.query.ProjectVersion +
        "&ProjectName=" +
        t.query.ProjectName,
      t.body,
      function (o) {
        let a = JSON.parse(o);
        (a.code != 0 ? ((e.code = -1), (e.message = a.message)) : (e.data = a.data), r.send(e));
      },
    );
  }),
  router.post("/addDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    typeof t.body == "string" && (t.body = JSON.parse(t.body));
    let o = ["DeviceName"];
    for (let a = 0; a < o.length; a++)
      for (let n = 0; n < t.body.length; n++) {
        let d = t.body[n];
        if (d[o[a]] == null || d[o[a]] == "") {
          ((e.code = -1), (e.message = "The field of '" + o[a] + "' is not found."), r.send(e));
          return;
        }
      }
    restfulInter.ProcessAsy(
      "post",
      "/ProjectDev/addMultipleNewDevices?ProjectID=" +
        t.query.ProjectID +
        "&ProjectEdition=" +
        t.query.ProjectVersion +
        "&ProjectName=" +
        t.query.ProjectName,
      t.body,
      function (a) {
        ((a = JSON.parse(a)), r.send(a));
      },
    );
  }),
  router.post("/importPros", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.groupName || "\u5DE5\u7A0B\u7BA1\u7406";
    const a = new formidable.IncomingForm();
    ((a.keepExtensions = !0),
      (a.maxFieldsSize = 500 * 1024 * 1024),
      a.parse(t, (n, d, s) => {
        if (s.projects_zip == null || !s.projects_zip.name.endsWith("zip")) {
          ((e.code = -1), (e.message = "Only support zip"), r.send(e));
          return;
        }
        var l = { file: s.projects_zip, fileKeyName: "uploadDatas" };
        restfulInter.ProcessAsy(
          "post",
          "/Project/importProject?Type=ZIP&groupName=" + o,
          t.body,
          function (i) {
            (typeof i == "string" && (i = JSON.parse(i)),
              i.err && ((e.code = -1), (e.message = i.data[0])),
              r.send(e));
          },
          "multipart/form-data",
          l,
        );
      }));
  }),
  router.post("/exportPros", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body;
    ((t.body = { array: o }),
      restfulInter.ProcessAsy("post", "/Project/exportProject?Type=json", t.body, function (a) {
        (a != "Pro/project.zip" && ((e.code = -1), (e.message = a)), r.send(e));
      }));
  }),
  router.post("/importDevs", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (!t.query.Type || (t.query.Type.toLowerCase() != "json" && t.query.Type.toLowerCase() != "csv")) {
      ((e.code = -1), (e.message = "the param of Type is not supported"), r.send(e));
      return;
    }
    const o = new formidable.IncomingForm();
    ((o.keepExtensions = !0),
      (o.maxFieldsSize = 500 * 1024 * 1024),
      o.parse(t, (a, n, d) => {
        if (!d.devicesFile || !d.devicesFile.name.toLowerCase().endsWith(t.query.Type.toLowerCase())) {
          ((e.code = -1), (e.message = "the file type is wrong"), r.send(e));
          return;
        }
        var s = { file: d.devicesFile, fileKeyName: "DeviceInfo" };
        restfulInter.ProcessAsy(
          "post",
          "/ProjectDev/importDevice?ProjectID=" +
            t.query.ProjectID +
            "&ProjectEdition=" +
            t.query.ProjectVersion +
            "&ProjectName=" +
            t.query.ProjectName +
            "&DeviceGroup=\u8BBE\u5907&SystemType=" +
            t.query.SystemType +
            "&Type=" +
            t.query.Type,
          {},
          function (l) {
            (typeof l == "string" && (l = JSON.parse(l)),
              l.Error && ((e.code = -1), (e.message = l.data)),
              r.send(e));
          },
          "multipart/form-data",
          s,
          t.headers.tenant_id,
        );
      }));
  }),
  router.post("/exportDevs", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body;
    typeof o == "string" && (o = JSON.parse(o));
    let a = "";
    for (let d = 0; d < o.length; d++) ((a += o[d]), d < o.length - 1 && (a += ","));
    let n = t.body;
    ((t.body = { array: n }),
      restfulInter.ProcessAsy(
        "post",
        "/ProjectDev/exportDevice?ProjectID=" +
          t.query.ProjectID +
          "&ProjectEdition=" +
          t.query.ProjectVersion +
          "&ProjectName=" +
          t.query.ProjectName +
          "&DeviceName=" +
          a +
          "&SystemType=" +
          t.query.SystemType +
          "&Type=" +
          t.query.Type,
        {},
        function (d) {
          (typeof d == "string" && (d = JSON.parse(d)),
            d.Error
              ? ((e.code = -1), (e.message = d.data))
              : ((e.code = 0), (e.data = "/kingioserver/export/" + d.data)),
            r.send(e));
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.put("/drivers", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (
      (LogManagerObj.traceLog(RestfulManagerName, "Enter post/drivers"),
      t.body.sysPlatform == null && (t.body.sysPlatform = ""),
      !t.body.projectId == null || t.body.driverVersion == null || t.body.driverName == null)
    ) {
      (r.send(codeMessage.PARAM_NOT_COMPLETE),
        LogManagerObj.errorLog(RestfulManagerName, codeMessage.PARAM_NOT_COMPLETE.message));
      return;
    }
    let o = t.body.projectId,
      a = t.body.projectVersion,
      n = t.body.driverName,
      d = t.body.driverVersion;
    try {
      if (global.productType == 1) var s = global.sdbPath + "/" + o + "/" + a + "/project/Driver";
      else var s = global.sdbPath + "/" + o + "/Driver";
      var l = pubInter.readJson(s + "/DriverInfo.json").data;
      if (l.DriverList.length == 0) {
        ((e.code = -1),
          (e.message = "\u8F93\u5165\u7684\u5DE5\u7A0B\u4E0B\u4E0D\u5B58\u5728\u8BE5\u9A71\u52A8"),
          r.send(e));
        return;
      }
      platformType = l.DriverList[0].PlatformType;
    } catch {
      ((e.code = -1), (e.message = "\u5DE5\u7A0BID\u6216\u5DE5\u7A0B\u7248\u672C\u4E0D\u5B58\u5728"), r.send(e));
      return;
    }
    restfulInter.ProcessAsy(
      "post",
      "/DriverManage/getDriverList?ProSysPlatform=" + t.body.sysPlatform,
      { restfulToken: "" },
      function (i) {
        let c = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
        if (typeof i == "string") {
          i = JSON.parse(i);
          let u = 0;
          for (let f = 0; f < i.total; f++)
            if (
              i.rows[f].DriverName == n &&
              i.rows[f].DriverVersion == d &&
              i.rows[f].PlatformType == platformType
            ) {
              u = 1;
              let p = pubInter.joinPath(o, a, "") + "/DeviceGroupInfo.json",
                D = pubInter.readJson(p);
              if (D.Error) {
                ((c = codeMessage.DEVICE_DELETE_ERROR),
                  (c.message = D.ErrorDesc),
                  LogManagerObj.errorLog(RestfulManagerName, c.message),
                  r.send(c));
                return;
              }
              let m = getDeviceGroupName(D.data.DeviceGroupList, t.body.deviceGroupId);
              restfulInter.ProcessAsy(
                "post",
                "/ProjectDev/getCollectDeviceProperty?ProjectID=" +
                  o +
                  "&ProjectEdition=" +
                  a +
                  "&DeviceGroup=" +
                  m,
                {},
                function (g) {
                  if (isHttpSuccess(g, r) && typeof g == "string")
                    try {
                      g = JSON.parse(g);
                      let h = 0;
                      for (let O = 0; O < g.total; O++)
                        if (g.rows[O].DriverName == n)
                          if (((h = 1), g.rows[O].DriverVersion != d)) {
                            if (global.productType == 1) {
                              let I = fs.readdirSync(global.sdbPath + "/" + o)[0];
                              var y = global.sdbPath + "/" + o + "/" + I + "/project/Driver";
                            } else var y = global.sdbPath + "/" + o + "/Driver";
                            var v = pubInter.readJson(y + "/DriverInfo.json").data,
                              b,
                              R,
                              E,
                              S;
                            for (let I = 0; I < v.DriverList.length; I++)
                              if (
                                ((b = void 0),
                                (R = void 0),
                                (E = void 0),
                                (S = void 0),
                                v.DriverList[I].DriverName == i.rows[f].DriverName)
                              ) {
                                ((S = v.DriverList[I].DependFile),
                                  (v.DriverList[I].DependFile = i.rows[f].DependFile),
                                  v.DriverList[I].PlatformType == "Windows"
                                    ? (b = i.rows[f].DriverName + ".dll")
                                    : v.DriverList[I].DriverVersion == "66.1.1.1"
                                      ? (b = "lib" + i.rows[f].DriverName + ".so")
                                      : (b =
                                          "lib" + i.rows[f].DriverName + ".so." + v.DriverList[I].DriverVersion),
                                  (R = i.rows[f].DriverName + ".xml"),
                                  (E = i.rows[f].DriverName + ".des"),
                                  (v.DriverList[I].DriverUpdate = 0),
                                  (v.DriverList[I].DriverVersion = i.rows[f].DriverVersion),
                                  (v.DriverList[I].CLSID = i.rows[f].CLSID),
                                  (v.DriverList[I].SysPlatform = i.rows[f].SysPlatform),
                                  (v.DriverList[I].PlatformType = i.rows[f].PlatformType),
                                  (v.DriverList[I].DriverDesc = i.rows[f].DriverDesc),
                                  (v.DriverList[I].DriverCreator = i.rows[f].DriverCreator),
                                  (v.DriverList[I].DriverDevelopmentVersion = i.rows[f].DriverDevelopmentVersion));
                                break;
                              }
                            if (b == null && (R == null || E == null)) continue;
                            if (b != null && (R != null || E != null)) {
                              (fs.existsSync(y + "/" + R) == !0 && fs.unlinkSync(y + "/" + R),
                                fs.existsSync(y + "/" + E) == !0 && fs.unlinkSync(y + "/" + E));
                              let I = [];
                              S != "" && (I = S.split("|"));
                              for (let U = 0; U < I.length; U++)
                                fs.existsSync(y + "/" + I[U])
                                  ? fs.unlinkSync(y + "/" + I[U])
                                  : e.data.push({ 依赖文件: I[U] + " \u4E0D\u5B58\u5728" });
                              fs.existsSync(y + "/" + b) && fs.unlinkSync(y + "/" + b);
                            }
                            let _ = "";
                            i.rows[f].PlatformType == "Windows"
                              ? (_ =
                                  strDataPath +
                                  "/Driver/" +
                                  i.rows[f].SysPlatform +
                                  "/Windows/" +
                                  i.rows[f].DriverCompany +
                                  "/" +
                                  i.rows[f].DriverName +
                                  "/" +
                                  i.rows[f].DriverVersion)
                              : (_ =
                                  strDataPath +
                                  "/Driver/" +
                                  i.rows[f].SysPlatform +
                                  "/" +
                                  i.rows[f].DriverCompany +
                                  "/" +
                                  i.rows[f].DriverName +
                                  "/" +
                                  i.rows[f].DriverVersion);
                            let C = fs.readdirSync(_);
                            for (let I = 0; I < C.length; I++) fs.copyFileSync(_ + "/" + C[I], y + "/" + C[I]);
                            pubInter.writeJson(y + "/DriverInfo.json", v);
                            var A = path.resolve(y, "../");
                            A = A + "/DeviceInfo.json";
                            var T = pubInter.readJson(A).data;
                            for (let I = 0; I < T.DeviceList.length; I++)
                              T.DeviceList[I].DriverName == n &&
                                ((T.DeviceList[I].DriverVersion = i.rows[f].DriverVersion),
                                (T.DeviceList[I].CLSID = i.rows[f].CLSID));
                            pubInter.writeJson(A, T);
                          } else {
                            ((e.code = 0),
                              (e.message =
                                "\u5F53\u524D\u9A71\u52A8\u7248\u672C\u548C\u8F93\u5165\u4E00\u81F4\uFF0C\u65E0\u9700\u66F4\u65B0"),
                              e.data.push({ 工程ID: o, 驱动名称: n, 驱动版本: d }),
                              r.send(e));
                            return;
                          }
                      if (h == 0) {
                        ((e.code = -1),
                          (e.message = "\u8F93\u5165\u7684\u5DE5\u7A0B\u4E0B\u4E0D\u5B58\u5728\u8BE5\u9A71\u52A8"),
                          r.send(e));
                        return;
                      }
                      ((e.code = 0),
                        (e.message = "\u66F4\u65B0\u9A71\u52A8\u6210\u529F"),
                        e.data.push({ 工程ID: o, 驱动名称: n, 驱动版本: d }),
                        r.send(e));
                      return;
                    } catch {
                      ((c = codeMessage.DEVICE_GET_ERROR),
                        (c.message = g),
                        r.send(c),
                        LogManagerObj.errorLog(RestfulManagerName, c.message));
                      return;
                    }
                },
              );
              break;
            }
          if (u == 0) {
            ((e.code = -1),
              (e.message = "\u9A71\u52A8\u7EC4\u4EF6\u5E93\u4E0D\u5B58\u5728\u8BE5\u9A71\u52A8"),
              r.send(e));
            return;
          }
        }
      },
    );
  }),
  router.post("/addExternalConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (!t.query.ProjectID || !t.query.ProjectVersion || !t.query.ProjectName) {
      ((e.code = -1),
        (e.message = "\u7F3A\u5C11\u53C2\u6570ProjectID\u3001ProjectVersion \u6216 ProjectName"),
        r.send(e));
      return;
    }
    let a =
        pubInter.joinPath(t.query.ProjectID, t.query.ProjectVersion, t.query.ProjectName) + "/externalconfig.json",
      n = t.body;
    (typeof n == "object" && (n = JSON.stringify(n, "", "	")),
      fs.writeFile(a, n, function (d) {
        if (d)
          return (
            (e.code = -1),
            (e.message = d.message),
            r.send(e),
            LogManagerObj.errorLog(projectManagerName, d.message),
            console.error(d)
          );
        r.send(e);
      }));
  }),
  router.get("/findExternalConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (!t.query.ProjectID || !t.query.ProjectVersion || !t.query.ProjectName) {
      ((e.code = -1),
        (e.message = "\u7F3A\u5C11\u53C2\u6570ProjectID\u3001ProjectVersion \u6216 ProjectName"),
        r.send(e));
      return;
    }
    let a =
        pubInter.joinPath(t.query.ProjectID, t.query.ProjectVersion, t.query.ProjectName) + "/externalconfig.json",
      n = pubInter.readJson(a);
    (n.Error &&
      ((e.code = -1),
      (e.message = "\u8DEF\u5F84\uFF1A" + a + " \u4E0B\u672A\u627E\u5230externalconfig.json\u6587\u4EF6")),
      n.data && e.data.push(n.data),
      r.send(e));
  }),
  router.get("/findRedunceConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (!t.query.ProjectID || !t.query.ProjectVersion || !t.query.ProjectName) {
      ((e.code = -1),
        (e.message = "\u7F3A\u5C11\u53C2\u6570ProjectID\u3001ProjectVersion \u6216 ProjectName"),
        r.send(e));
      return;
    }
    let a =
        pubInter.joinPath(t.query.ProjectID, t.query.ProjectVersion, t.query.ProjectName) +
        "/HighAvailabilityConfig.json",
      n = pubInter.readJson(a);
    (n.Error &&
      ((e.code = -1),
      (e.message = "\u8DEF\u5F84\uFF1A" + a + " \u4E0B\u672A\u627E\u5230HighAvailabilityConfig.json\u6587\u4EF6")),
      n.data && e.data.push(n.data),
      r.send(e));
  }),
  router.post("/addRedunceConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (!t.query.ProjectID || !t.query.ProjectVersion || !t.query.ProjectName) {
      ((e.code = -1),
        (e.message = "\u7F3A\u5C11\u53C2\u6570ProjectID\u3001ProjectVersion \u6216 ProjectName"),
        r.send(e));
      return;
    }
    let a =
        pubInter.joinPath(t.query.ProjectID, t.query.ProjectVersion, t.query.ProjectName) +
        "/HighAvailabilityConfig.json",
      n = t.body;
    (typeof n == "object" && (n = JSON.stringify(n, "", "	")),
      fs.writeFile(a, n, function (d) {
        if (d)
          return (
            (e.code = -1),
            (e.message = d.message),
            r.send(e),
            LogManagerObj.errorLog(projectManagerName, d.message),
            console.error(d)
          );
        r.send(e);
      }));
  }));
function convertUAInfo(t, r) {
  Object.keys(t).forEach((e) => {
    let o = "";
    switch (e) {
      case "opcServerName":
        o = "OPCServerName";
        break;
      case "url":
        o = "URL";
        break;
      case "recoverTime":
        o = "RecoveryTime";
        break;
      default:
        o = e;
    }
    r.push({ field: o, value: t[e] });
  });
}
function convertUAInfoForEdit(t, r) {
  Object.keys(t).forEach((e) => {
    let o = "";
    switch (e) {
      case "opcServerName":
        o = "DeviceName";
        break;
      case "url":
        o = "DevAddress";
        break;
      case "username":
        o = "UserName";
        break;
      case "password":
        o = "PassWord";
        break;
      case "recoverTime":
        o = "MaxReconncetInterval";
        break;
      case "reconnectTime":
        o = "ReconnectInterval";
        break;
      default:
        o = e.slice(0, 1).toUpperCase() + e.slice(1);
    }
    r.push({ field: o, value: t[e] });
  });
}
(router.post("/uaConnect", function (t, r) {
  let e = { code: 0, message: "OK", data: [] },
    o = { rows: [] },
    a = t.body;
  (convertUAInfo(a, o.rows),
    restfulInter.ProcessAsy(
      "post",
      "/Project/testConnect?ProID=" + t.query.projectID,
      o,
      function (n) {
        ((n = JSON.parse(n)), n.err && ((e.code = -1), (e.message = "faild")), r.send(e));
      },
      null,
      null,
      t.headers.tenant_id,
    ));
}),
  router.get("/uaDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    t.query = pubInter.EscapeAllData(t.query);
    const o = t.headers.tenant_id,
      a = tenantManager.getProjectGroupService(o).dataStore.tenantDir;
    var n = t.query.ProjectID,
      d = pathFunc.join(a, n, "project");
    let s = d + "/DeviceInfo.json";
    if (!fs.existsSync(s)) {
      ((e.code = -1), (e.message = "\u6CA1\u6709\u627E\u5230\u8BBE\u5907\u6587\u4EF6"), r.send(e));
      return;
    }
    let l = pubInter.readJson(s);
    if (l.Error) {
      ((e.code = -1), (e.message = l.ErrorDesc), r.send(e));
      return;
    }
    if (!l.data || !l.data.DeviceList) {
      r.send(e);
      return;
    }
    (l.data.DeviceList.forEach((i) => {
      i && i.DriverName == "OPCUA" && e.data.push(i);
    }),
      r.send(e));
  }),
  router.post("/uaAddDevice", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = { _restfulInerface: "true", submitDatas: { rows: [] } };
    (convertUAInfo(t.body, o.submitDatas.rows),
      (o.submitDatas = JSON.stringify(o.submitDatas)),
      restfulInter.ProcessAsy(
        "post",
        "/Project/submitOPCUAServer?ProjectID=" +
          t.query.projectID +
          "&ProjectEdition=" +
          t.query.projectVersion +
          "&ProjectName=" +
          t.query.projectName +
          "&GroupName=OPCUA",
        {},
        function (a) {
          ((a = JSON.parse(a)), a.err ? ((e.code = -1), (e.message = a.data)) : (e.data = a.data), r.send(e));
        },
        "multipart/form-data",
        o,
        t.headers.tenant_id,
      ));
  }),
  router.put("/uaEditDevice", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = [];
    (convertUAInfoForEdit(t.body, o),
      o.forEach((a) => {
        ((a.id = t.body.deviceID),
          (a.ProjectID = t.query.projectID),
          (a.ProjectName = t.query.projectName),
          (a.ProjectEdition = t.query.projectVersion));
      }),
      restfulInter.ProcessAsy(
        "post",
        "/ProjectDev/editOPC",
        o,
        function (a) {
          (a != "OK" && ((e.code = -1), (e.message = a)), r.send(e));
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.delete("/uaDelDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    if (!t.body.length) {
      ((e.code = -1), (e.message = "body is []"), r.send(e));
      return;
    }
    let o = [];
    for (let a = 0; a < t.body.length; a++) o.push(t.body[a]);
    restfulInter.ProcessAsy(
      "post",
      "/Project/deleteOPC?ProjectID=" + t.query.projectID,
      o,
      function (a) {
        (a.err && ((e.code = -1), (e.message = a.data)), r.send(e));
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }),
  router.post("/uaExportDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    (LogManagerObj.traceLog(ManagerName, "Enter post exportUADevice"),
      LogManagerObj.traceLog(ManagerName + "_query:", t.query),
      LogManagerObj.traceLog(ManagerName + "_body:", t.body));
    var o = global.exportPath + "/Dev";
    pubInter.delFileAndDir(o);
    let a = pubInter.recursiveMakeDir(o);
    t.query = pubInter.EscapeAllData(t.query);
    const d = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let l = path.join(d, t.query.projectID, "project") + "/DeviceInfo.json";
    if (!fs.existsSync(l)) {
      ((e.code = -1), (e.message = "\u672A\u627E\u5230\u8BBE\u5907\u6587\u4EF6"), r.send(e));
      return;
    }
    let i = pubInter.readJson(l);
    if (i.Error) {
      ((e.code = -1), (e.message = i.ErrorDesc), r.send(e));
      return;
    }
    let c = i.data,
      u = t.body,
      f = new Array();
    for (var p = 0; p < c.DeviceList.length; p++) {
      for (var D = !1, m = 0; m < u.length; m++)
        if (u[m] == c.DeviceList[p].DeviceName) {
          ((f[m] = c.DeviceList[p].DriverName), (D = !0));
          break;
        }
      D == !1 && (c.DeviceList.splice(p, 1), p--);
    }
    if (c.DeviceList.length == 0 || c.DeviceList.length != u.length) {
      ((e.code = -1),
        (e.message = "The number of project devices is 0 Or one of target devices is not found in project."),
        r.send(e));
      return;
    }
    var g = new Array();
    if (c.DeviceList.length > 0) for (var y in c.DeviceList[0]) g.push(y);
    if (t.query.type == "csv") {
      const E = new Json2csvParser({ fieldsDevice: g }).parse(c.DeviceList);
      if (t.query.systemType == 1) {
        var v = iconv.encode(E, "GBK");
        try {
          fs.writeFileSync(o + "/DeviceInfo.csv", v);
        } catch (S) {
          ((e.code = -1), (e.message = S.message), r.send(e));
          return;
        }
      } else
        try {
          fs.writeFileSync(o + "/DeviceInfo.csv", E);
        } catch (S) {
          ((e.code = -1), (e.message = S.message), t.send(e));
          return;
        }
    } else if (t.query.type == "json") {
      var b = JSON.stringify(c, "", "	");
      try {
        (fs.writeFileSync(o + "/DeviceInfo.json", b), (e.data = "/kingioserver/export/dev/DeviceInfo.json"));
      } catch (R) {
        ((e.code = -1), (e.message = R.message), r.send(e));
        return;
      }
    } else {
      ((e.code = -1), (e.message = "\u53EA\u652F\u6301csv\u3001json"), r.send(e));
      return;
    }
    (r.send(e), LogManagerObj.traceLog(ManagerName, "Leave post exportUADevice"));
  }));
function addDeviceInfoToJSON(t, r) {
  let e = t + "/DeviceInfo.json",
    o = pubInter.readJson(e);
  if (o.Error) return o.ErrorDesc;
  let a = o.data;
  for (let s = 0; s < r.length; s++) {
    let l = r[s].DeviceName;
    for (let i = 0; i < a.DeviceList.length; i++)
      if (i != s && l == a.DeviceList[i].DeviceName)
        return "\u5931\u8D25\uFF0C\u6587\u4EF6\u4E2D\u542B\u6709\u540D\u79F0\u91CD\u590D\u8BBE\u5907\uFF0C\u8BF7\u4FEE\u6539\uFF01";
  }
  var n = 0;
  n = pubInter.generateDeviceID(a, !0);
  for (let s = 0; s < r.length; s++) {
    let l = r[s];
    ((l.DeviceID = n), a.DeviceList.push(l));
  }
  let d = pubInter.writeJson(e, a);
  return d != "OK" ? d : "OK";
}
(router.post("/uaImportDevices", function (t, r) {
  let e = { code: 0, message: "OK", data: [] };
  (LogManagerObj.traceLog(ManagerName, "Enter post importDevice"),
    LogManagerObj.traceLog(ManagerName + "_query:", t.query),
    LogManagerObj.traceLog(ManagerName + "_body:", t.body));
  const o = new formidable.IncomingForm();
  ((o.keepExtensions = !0),
    (o.maxFieldsSize = 500 * 1024 * 1024),
    (t.query = pubInter.EscapeAllData(t.query)),
    o.parse(t, (a, n, d) => {
      if (a) throw a;
      pubInter.delFileAndDir(global.importPath + "/Dev");
      let s = new Object();
      if (((s.Error = !1), (s.data = ""), t.query.type != "csv" && t.query.type != "json")) {
        ((e.code = -1),
          (e.message = "\u6682\u4E0D\u652F\u6301" + t.query.type + "\u7C7B\u578B\u6587\u4EF6"),
          r.send(e));
        return;
      } else if (d.devicesFile.name.indexOf(t.query.type) == -1) {
        ((e.code = -1),
          (e.message =
            "\u53C2\u6570\u7C7B\u578Btype\uFF1A" +
            t.query.type +
            " \u4E0E\u6587\u4EF6\u7C7B\u578B\uFF1A" +
            d.devicesFile.name +
            "\u4E0D\u5339\u914D\uFF01"),
          r.send(e));
        return;
      }
      if (t.query.type == "json") {
        let u = pubInter.readJson(d.devicesFile.path);
        if (u.Error) {
          ((e.code = -1), (e.message = u.ErrorDesc), r.send(e));
          return;
        }
        let f = u.data;
        if (f.DeviceList == null) {
          ((e.code = -1), (e.message = "\u9519\u8BEF\uFF1A\u4E0D\u662F\u8BBE\u5907\u6587\u4EF6"), r.send(e));
          return;
        }
        const D = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
        let m = path.join(D, t.query.projectID, "project");
        var l = addDeviceInfoToJSON(m, f.DeviceList);
        (l != "OK" && ((e.code = -1), (e.message = l)),
          LogManagerObj.traceLog(ManagerName, "Async Leave post importDevice"),
          r.send(e));
        return;
      } else if (t.query.type == "csv") {
        var i = global.importPath + "/Dev";
        let u = pubInter.recursiveMakeDir(i),
          f = global.importPath + "/Dev/" + d.devicesFile.name;
        try {
          var c = fs.readFileSync(d.devicesFile.path);
        } catch (p) {
          ((e.code = -1), (e.massage = p.message), r.send(e));
          return;
        }
        if (t.query.systemType == "1") {
          let p = iconv.decode(c, "GBK");
          try {
            fs.writeFileSync(f, p);
          } catch (D) {
            ((e.code = -1), (e.message = D.message), r.send(e));
            return;
          }
        } else
          try {
            fs.writeFileSync(f, c);
          } catch (p) {
            ((e.code = -1), (e.message = p.message), r.send(e));
            return;
          }
        csv2Json()
          .fromFile(f)
          .then((p) => {
            var D = JSON.stringify(p),
              m = pubInter.joinPath(t.query.projectID, t.query.projectVersion, t.query.projectName),
              g = addDeviceInfoToJSON(m, p);
            if (g != "OK") {
              ((e.code = -1), (e.message = g), r.send(e));
              return;
            }
            (r.send(e),
              LogManagerObj.traceLog(ManagerName, "Async Leave post importDevice"),
              pubInter.delFileAndDir(i));
          })
          .error((p) => {
            ((e.code = -1), (e.message = "reason"), r.send(e));
          });
      }
    }),
    LogManagerObj.traceLog(ManagerName, "Leave post importDevice"));
}),
  router.get("/uaVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    restfulInter.ProcessAsy(
      "post",
      "/Project/getOPCTagList?ProjectID=" +
        t.query.projectID +
        "&ProjectEdition=" +
        t.query.projectVersion +
        "&ProjectName=" +
        t.query.projectName +
        "&DeviceID=" +
        t.query.deviceID,
      {},
      function (o) {
        ((o = JSON.parse(o)), o.Error && ((e.code = -1), (e.message = o.ErrorDesc)), (e.data = o.rows), r.send(e));
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }),
  router.post("/uaAddVariables", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = ["RegAddress", "text", "name"];
    for (let a = 0; a < o.length; a++)
      for (let n = 0; n < t.body.length; n++)
        if (t.body[n][o[a]] == null) {
          ((e.code = -1), (e.message = o[a] + " not found."), r.send(e));
          return;
        }
    restfulInter.ProcessAsy(
      "post",
      "/Project/subVar?ProjectID=" +
        t.query.projectID +
        "&ProjectName=" +
        t.query.projectName +
        "&DeviceID=" +
        t.query.deviceID +
        "&DeviceName=" +
        t.query.deviceName +
        "&restful=true",
      { data: JSON.stringify(t.body) },
      function (a) {
        try {
          ((a = JSON.parse(a)), a.err ? ((e.code = -1), (e.message = a.ErrorDesc)) : (e.data = a.data), r.send(e));
        } catch {
          ((e.code = -1), (e.message = a), r.send(e));
        }
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }),
  router.put("/uaEditVariables", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    restfulInter.ProcessAsy(
      "post",
      "/Project/editCollectTime?ProjectID=" + t.query.projectID,
      t.body,
      function (o) {
        (o != "OK" && ((e.code = -1), (e.message = o)), r.send(e));
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }),
  router.delete("/uaDelVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.projectID;
    const a = t.headers.tenant_id,
      n = tenantManager.getProjectGroupService(a).dataStore.tenantDir;
    var d = path.join(n, o, "project");
    let s = t.query.deviceName;
    var l = path.join(d, "VarInfo.json"),
      i = pubInter.readJson(l).data,
      c = t.body;
    if (c.length == 0) {
      r.send(e);
      return;
    }
    for (let u = 0; u < i.OPCVAR.length; u++) {
      let f = i.OPCVAR[u],
        p = f.DeviceName,
        D = c.indexOf(f.TagName);
      s == p && D != -1 && (i.OPCVAR.splice(u, 1), u--);
    }
    (pubInter.writeJson(l, i), r.send(e));
  }),
  router.post("/uaExportVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    ((t.query.allExportFlag = t.query.allExportFlag ? "true" : "false"),
      restfulInter.ProcessAsy(
        "post",
        "/Project/exportCollectTag?ProjectID=" +
          t.query.projectID +
          "&ProjectVersion=" +
          t.query.projectVersion +
          "&ProjectName" +
          t.query.projectName +
          "&SystemType=" +
          t.query.systemType +
          "&Type=" +
          t.query.type +
          "&AllExportFlag" +
          t.query.allExportFlag,
        { ExportTagList: t.body },
        function (o) {
          ((o = JSON.parse(o)), o.Error ? ((e.code = -1), (e.message = o.data)) : (e.data = o.data), r.send(e));
        },
        null,
        null,
        t.headers.tenant_id,
      ));
  }),
  router.post("/uaImportVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const o = new formidable.IncomingForm();
    ((o.keepExtensions = !0),
      (o.maxFieldsSize = 500 * 1024 * 1024),
      o.parse(t, (a, n, d) => {
        if (a) {
          ((e.code = -1),
            (e.message = a.message),
            r.send(e),
            LogManagerObj.errorLog(RestfulManagerName, e.message));
          return;
        }
        if (d.uploadDatas == null) {
          ((e.code = -1), (e.message = "The property of 'uploadDatas' is not found."), r.send(e));
          return;
        }
        if (d.uploadDatas.name == "") {
          ((e.code = -1), (e.message = "File is not found."), r.send(e));
          return;
        }
        var s = { file: d.uploadDatas, fileKeyName: "uploadDatas" };
        restfulInter.ProcessAsy(
          "post",
          "/Project/ImportCollectTag?ProjectID=" +
            t.query.projectID +
            "&ProjectVersion=" +
            t.query.projectVersion +
            "&SystemType=" +
            t.query.systemType +
            "&Type=" +
            t.query.type +
            "&ProjectName=" +
            t.query.projectName +
            "&DeviceName=" +
            t.query.projectName +
            "&DeviceID=" +
            t.query.deviceID,
          t.body,
          function (l) {
            (l != "OK" && ((e.code = -1), (e.message = l)), r.send(e));
          },
          "multipart/form-data",
          s,
          t.headers.tenant_id,
        );
      }));
  }),
  router.get("/uaRootSources", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    restfulInter.ProcessAsy(
      "post",
      "/Project/InitOPCTree?projectID=" + t.query.projectID + "&OPCnode=" + t.query.deviceName,
      {},
      function (o) {
        if (((o = JSON.parse(o)), o.err)) ((e.code = -1), (e.message = o.resDesc));
        else {
          let a = [];
          (o.forEach((n) => {
            let { RegAddress: d, nodeID: s, text: l, type: i, state: c } = n;
            a.push({ RegAddress: d, nodeID: s, text: l, type: i, state: c });
          }),
            (e.data = a));
        }
        r.send(e);
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }),
  router.get("/uaChildSources", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = encodeURIComponent(t.query.nodeID);
    restfulInter.ProcessAsy(
      "post",
      "/Project/getNodeList?displayName=" + o,
      {},
      function (a) {
        try {
          a = JSON.parse(a);
          let n = [];
          (a.forEach((d) => {
            let { RegAddress: s, nodeID: l, text: i, type: c, state: u } = d;
            n.push({ RegAddress: s, nodeID: l, text: i, type: c, state: u });
          }),
            (e.data = n));
        } catch {
          ((e.code = -1), (e.message = a));
        }
        r.send(e);
      },
      null,
      null,
      t.headers.tenant_id,
    );
  }));
let DAServerTemplate = {
    DeviceGeneral1: 5,
    DeviceGeneral2: 1e3,
    DeviceGeneral11: "",
    DeviceGeneral13: "",
    DeviceGeneral12: "",
    CLSID: "625C49A1-BE1C-45D7-9A8A-14BEDCF5CE6C",
  },
  DADeviceTemplate = {
    DeviceGeneral11: "",
    DeviceGeneral12: "",
    Active: 1,
    DeviceGeneral1: 0,
    DeviceGeneral2: 0,
    DeviceGeneral3: 1e3,
    DeviceGeneral5: 1033,
    DeviceGeneral6: 250,
    DeviceGeneral7: 200,
    DeviceGeneral4: 500,
    DeviceGeneral14: "",
    ReconnectInterval: 5e3,
    MaxReconncetInterval: 5e3,
  },
  DAVarTemplate = {
    TagName: "",
    Description: "",
    TagGroup: "",
    DeviceName: "",
    RegName: "",
    RegDataType: 0,
    TagDataType: 0,
    AccessType: 0,
    CollectTimeInterval: 1e3,
    DataConvertType: 0,
    MaxRawValue: 0,
    MinRawValue: 0,
    MaxValue: 0,
    MinValue: 0,
    NonLinearName: "",
    DataConvertCoefficient: 1,
    DataConvertDeviation: 0,
    DataCleaningType: 0,
    ValueRangeType: 0,
    DataCleaningUpperLimit: 0,
    DataCleaningLowerLimit: 0,
    ChangeRate: 0,
    DeadbandRate: 0,
    TagType: 2,
    DeviceID: 0,
    ChannelDriver: "",
    DeviceSeries: "OPCDA",
    RedunDeviceID: 0,
    StorEnable: 0,
    StorMode: 0,
    StorCycle: 1e3,
    ChannelName: "",
    UaTrans: 0,
    DaTrans: 0,
    MqTrans: 0,
    MqInter: 1e3,
  },
  numberField = [
    "RegDataType",
    "TagDataType",
    "AccessType",
    "DataConvertType",
    "MaxRawValue",
    "MinRawValue",
    "MaxValue",
    "MinValue",
    "DataConvertCoefficient",
    "DataConvertDeviation",
    "DataCleaningType",
    "ValueRangeType",
    "DataCleaningUpperLimit",
    "DataCleaningLowerLimit",
    "ChangeRate",
    "DeadbandRate",
    "TagType",
    "DeviceID",
    "RedunDeviceID",
    "StorEnable",
    "StorMode",
    "UaTrans",
    "DaTrans",
    "MqTrans",
    "MqInter",
    "CollectTimeInterval",
    "StorCycle",
  ];
function delRelateDev(t, r) {
  let e = path.join(r, "DeviceInfo.json"),
    o = pubInter.readJson(e).data;
  o.DADevices = o.DADevices || [];
  let a = [];
  for (let n = 0; n < o.DADevices.length; n++) {
    let d = o.DADevices[n];
    t == d.DeviceGeneral14 && (a.push(d.DeviceID), o.DADevices.splice(n, 1), n--);
  }
  (delRelateTag(a, r), pubInter.writeJson(e, o));
}
function delRelateTag(t, r) {
  let e = path.join(r, "VarInfo.json"),
    o = pubInter.readJson(e).data;
  o.DAVAR = o.DAVAR || [];
  for (let a = 0; a < o.DAVAR.length; a++) {
    let n = o.DAVAR[a];
    t.indexOf(n.DeviceID) != -1 && (o.DAVAR.splice(a, 1), a--);
  }
  pubInter.writeJson(e, o);
}
const DA_REDUN_DEVICE_PREFIX = "Redun_";
function _toInt(t, r) {
  let e = Number(t);
  return Number.isFinite(e) ? e : r;
}
function _normDAGroupRedunFields(t) {
  !t ||
    typeof t != "object" ||
    ((t.redundancyStyle = _toInt(t.redundancyStyle, 0)),
    (t.redunDeviceName = t.redunDeviceName == null ? "" : String(t.redunDeviceName)));
}
function _findDAGroupByName(t, r) {
  if (!(!t || !t.length)) return t.find((e) => e && e.DeviceGeneral11 === r);
}
function _findMasterGroupForSlave(t, r) {
  if (!(!t || !t.length))
    return t.find((e) => (_normDAGroupRedunFields(e), e.redundancyStyle === 1 && e.redunDeviceName === r));
}
function _isSlaveGroupByList(t, r) {
  if (!t || !t.length) return !1;
  let e = _findDAGroupByName(t, r);
  return e ? (_normDAGroupRedunFields(e), e.redundancyStyle === 2) : !1;
}
function _isSlaveGroup(t, r) {
  let e = path.join(t, "DeviceGroupInfo.json"),
    o = pubInter.readJson(e);
  if (o.Error) return !1;
  let a = o.data;
  return ((a.DAGroupList = a.DAGroupList || []), _isSlaveGroupByList(a.DAGroupList, r));
}
function _getNextDADeviceID(t, r) {
  ((t.DAGroupList = t.DAGroupList || []), (r.DADevices = r.DADevices || []));
  let e = 0;
  return (
    t.DAGroupList.forEach((o) => {
      o && o.DeviceGroupID != null && (e = Math.max(e, Number(o.DeviceGroupID)));
    }),
    r.DADevices.forEach((o) => {
      o && o.DeviceID != null && (e = Math.max(e, Number(o.DeviceID)));
    }),
    e + 1
  );
}
function _clearDAGroupChildrenInMem(t, r, e) {
  ((t.DADevices = t.DADevices || []), (r.DAVAR = r.DAVAR || []));
  let o = [];
  for (let a = 0; a < t.DADevices.length; a++) {
    let n = t.DADevices[a];
    n && n.DeviceGeneral14 === e && (o.push(n.DeviceID), t.DADevices.splice(a, 1), a--);
  }
  if (o.length)
    for (let a = 0; a < r.DAVAR.length; a++) {
      let n = r.DAVAR[a];
      n && (o.indexOf(n.DeviceID) !== -1 || n.ChannelName === e) && (r.DAVAR.splice(a, 1), a--);
    }
  else
    for (let a = 0; a < r.DAVAR.length; a++) {
      let n = r.DAVAR[a];
      n && n.ChannelName === e && (r.DAVAR.splice(a, 1), a--);
    }
  return "OK";
}
function _clearDAGroupChildren(t, r) {
  let e = path.join(t, "DeviceInfo.json"),
    o = path.join(t, "VarInfo.json"),
    a = pubInter.readJson(e);
  if (a.Error) return "\u8BFB\u53D6DeviceInfo.json\u5931\u8D25:" + a.ErrorDesc;
  let n = pubInter.readJson(o);
  if (n.Error) return "\u8BFB\u53D6VarInfo.json\u5931\u8D25:" + n.ErrorDesc;
  let d = a.data,
    s = n.data,
    l = _clearDAGroupChildrenInMem(d, s, r);
  if (l !== "OK") return l;
  let i = pubInter.writeJson(e, d);
  if (i !== "OK") return "\u5199\u5165DeviceInfo.json\u5931\u8D25:" + i;
  let c = pubInter.writeJson(o, s);
  return c !== "OK" ? "\u5199\u5165VarInfo.json\u5931\u8D25:" + c : "OK";
}
function _syncDAGroupChildrenInMem(t, r, e, o, a) {
  let n = _clearDAGroupChildrenInMem(r, e, a);
  if (n !== "OK") return n;
  ((t.DAGroupList = t.DAGroupList || []), (r.DADevices = r.DADevices || []));
  let d = r.DADevices.filter((c) => c && c.DeviceGeneral14 === o),
    s = _getNextDADeviceID(t, r),
    l = new Set(r.DADevices.map((c) => c && c.DeviceGeneral11).filter(Boolean)),
    i = new Set();
  for (let c = 0; c < d.length; c++) {
    let u = d[c],
      f = DA_REDUN_DEVICE_PREFIX + String(u.DeviceGeneral11 || "");
    if (!f || f === DA_REDUN_DEVICE_PREFIX)
      return "\u751F\u6210\u4ECE\u5197\u4F59\u8BBE\u5907\u540D\u79F0\u5931\u8D25\uFF1A\u4E3B\u8BBE\u5907\u540D\u4E3A\u7A7A";
    if (l.has(f) || i.has(f)) return "\u4ECE\u5197\u4F59\u8BBE\u5907\u540D\u79F0\u91CD\u590D\uFF1A" + f;
    i.add(f);
  }
  return (
    d.forEach((c) => {
      let u = JSON.parse(JSON.stringify(c));
      u.DeviceGeneral14 = a;
      let f = DA_REDUN_DEVICE_PREFIX + String(c.DeviceGeneral11 || "");
      ((u.DeviceGeneral11 = f), (u.DeviceID = s++), l.add(f), r.DADevices.push(u));
    }),
    "OK"
  );
}
function _syncDAGroupChildren(t, r, e) {
  let o = path.join(t, "DeviceGroupInfo.json"),
    a = path.join(t, "DeviceInfo.json"),
    n = path.join(t, "VarInfo.json"),
    d = pubInter.readJson(o);
  if (d.Error) return "\u8BFB\u53D6DeviceGroupInfo.json\u5931\u8D25:" + d.ErrorDesc;
  let s = pubInter.readJson(a);
  if (s.Error) return "\u8BFB\u53D6DeviceInfo.json\u5931\u8D25:" + s.ErrorDesc;
  let l = pubInter.readJson(n);
  if (l.Error) return "\u8BFB\u53D6VarInfo.json\u5931\u8D25:" + l.ErrorDesc;
  let i = d.data,
    c = s.data,
    u = l.data,
    f = _syncDAGroupChildrenInMem(i, c, u, r, e);
  if (f !== "OK") return f;
  let p = pubInter.writeJson(a, c);
  if (p !== "OK") return "\u5199\u5165DeviceInfo.json\u5931\u8D25:" + p;
  let D = pubInter.writeJson(n, u);
  return D !== "OK" ? "\u5199\u5165VarInfo.json\u5931\u8D25:" + D : "OK";
}
function _autoSyncIfMasterInMem(t, r, e, o, a) {
  let n = _findDAGroupByName(t, a);
  if (!n || (_normDAGroupRedunFields(n), n.redundancyStyle !== 1 || !n.redunDeviceName)) return "OK";
  if (n.redunDeviceName === a)
    return "\u81EA\u52A8\u540C\u6B65\u5931\u8D25\uFF1AredunDeviceName\u6307\u5411\u81EA\u8EAB(" + a + ")";
  let d = _findDAGroupByName(t, n.redunDeviceName);
  return d
    ? (_normDAGroupRedunFields(d),
      d.redundancyStyle !== 2
        ? "\u81EA\u52A8\u540C\u6B65\u5931\u8D25\uFF1A\u4ECE\u7EC4 " +
          n.redunDeviceName +
          " \u72B6\u6001\u975E\u4ECE\u5197\u4F59(style=" +
          d.redundancyStyle +
          ")"
        : _syncDAGroupChildrenInMem(r, e, o, a, n.redunDeviceName))
    : "\u81EA\u52A8\u540C\u6B65\u5931\u8D25\uFF1A\u4ECE\u7EC4 " + n.redunDeviceName + " \u4E0D\u5B58\u5728";
}
function _autoSyncIfMaster(t, r) {
  let e = path.join(t, "DeviceGroupInfo.json"),
    o = path.join(t, "DeviceInfo.json"),
    a = path.join(t, "VarInfo.json"),
    n = pubInter.readJson(e);
  if (n.Error) return "OK";
  let d = pubInter.readJson(o);
  if (d.Error) return "OK";
  let s = pubInter.readJson(a);
  if (s.Error) return "OK";
  let l = n.data,
    i = d.data,
    c = s.data;
  l.DAGroupList = l.DAGroupList || [];
  let u = _autoSyncIfMasterInMem(l.DAGroupList, l, i, c, r);
  if (u !== "OK") return u;
  let f = pubInter.writeJson(o, i);
  if (f !== "OK") return "\u5199\u5165DeviceInfo.json\u5931\u8D25:" + f;
  let p = pubInter.writeJson(a, c);
  return p !== "OK" ? "\u5199\u5165VarInfo.json\u5931\u8D25:" + p : "OK";
}
(router.get("/daDevices", function (t, r) {
  let e = { code: 0, message: "OK", data: [] };
  const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
  let n = t.query.projectID,
    d = t.query.deviceGroupName;
  var s = path.join(a, n, "project");
  let l = path.join(s, "DeviceInfo.json"),
    i = pubInter.readJson(l).data;
  ((i.DADevices = i.DADevices || []),
    i.DADevices.forEach((c) => {
      c.DeviceGeneral14 == d && e.data.push(c);
    }),
    r.send(e));
}),
  router.post("/daAddDevice", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID,
      d = t.body;
    var s = path.join(a, n, "project");
    let l = path.join(s, "DeviceInfo.json"),
      i = pubInter.readJson(l).data;
    i.DADevices = i.DADevices || [];
    let c = {},
      u = Object.keys(DADeviceTemplate);
    for (let A = 0; A < u.length; A++) {
      let T = u[A];
      if (d[T] == null) {
        ((e.code = -1), (e.message = "\u7F3A\u5C11\u5B57\u6BB5\uFF1A" + T), r.send(e));
        return;
      } else if (T == "MaxReconncetInterval" && (d[T] < 0 || d[T] > 6048e5)) {
        ((e.code = -1),
          (e.message = "\u6700\u5927\u91CD\u8FDE\u65F6\u95F4\u8303\u56F4\u4E3A0-604800000"),
          r.send(e));
        return;
      }
      c[T] = d[T];
    }
    c.IsOptimize = 1;
    let f = path.join(s, "DeviceGroupInfo.json"),
      p = pubInter.readJson(f).data;
    p.DAGroupList = p.DAGroupList || [];
    let D = p.DAGroupList.find((A) => A.DeviceGeneral11 == c.DeviceGeneral14);
    if (D == null) {
      ((e.code = -1),
        (e.message = "\u8BBE\u5907\u7EC4\uFF1A" + c.DeviceGeneral14 + " \u4E0D\u5B58\u5728\uFF01"),
        r.send(e));
      return;
    }
    if ((_normDAGroupRedunFields(D), D.redundancyStyle === 2)) {
      ((e.code = -1),
        (e.message =
          "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\u4E0D\u5141\u8BB8\u76F4\u63A5\u6DFB\u52A0\u8BBE\u5907\uFF0C\u8BF7\u5728\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u4E0B\u64CD\u4F5C"),
        r.send(e));
      return;
    }
    let m = i.DADevices.find((A) => A.DeviceGeneral11 == c.DeviceGeneral11);
    if (m) {
      ((e.code = -1),
        (e.message = "\u8BBE\u5907\u540D\u79F0\uFF1A" + m.DeviceGeneral11 + " \u91CD\u590D\uFF01"),
        r.send(e));
      return;
    }
    if (D.redundancyStyle === 1 && D.redunDeviceName) {
      let A = String(D.redunDeviceName),
        T = DA_REDUN_DEVICE_PREFIX + String(c.DeviceGeneral11 || "");
      if (i.DADevices.find((O) => O && O.DeviceGeneral11 === T && O.DeviceGeneral14 !== A)) {
        ((e.code = -1),
          (e.message = "\u5197\u4F59\u4ECE\u8BBE\u5907\u540D\u79F0\u51B2\u7A81\uFF1A" + T),
          r.send(e));
        return;
      }
    }
    let g = 1,
      y = p.DAGroupList.length ? p.DAGroupList[p.DAGroupList.length - 1].DeviceGroupID + 1 : g,
      v = i.DADevices.length ? i.DADevices[i.DADevices.length - 1].DeviceID + 1 : g;
    ((g = Math.max(y, v)), (c.DeviceID = g), i.DADevices.push(c));
    let b = path.join(s, "VarInfo.json"),
      R = pubInter.readJson(b),
      E = R && !R.Error ? R.data : { DAVAR: [] };
    E.DAVAR = E.DAVAR || [];
    let S = _autoSyncIfMasterInMem(p.DAGroupList, p, i, E, c.DeviceGeneral14);
    (pubInter.writeJson(l, i),
      S === "OK" && pubInter.writeJson(b, E),
      e.data.push(c.DeviceID),
      S !== "OK" &&
        ((e.code = 1),
        (e.message = "\u8BBE\u5907\u65B0\u589E\u6210\u529F\u4F46\u5197\u4F59\u540C\u6B65\u5931\u8D25\uFF1A" + S)),
      r.send(e));
  }),
  router.put("/daEditDevice", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body.DeviceID;
    if (o == null) {
      ((e.code = -1), (e.message = "\u7F3A\u5C11\u5B57\u6BB5\uFF1ADeviceID"), r.send(e));
      return;
    }
    const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let d = t.query.projectID,
      s = t.body,
      l = path.join(n, d, "project"),
      i = path.join(l, "DeviceInfo.json"),
      c = pubInter.readJson(i).data,
      u = pubInter.readJson(path.join(l, "DeviceGroupInfo.json")).data;
    ((u = u.DAGroupList || []), (c.DADevices = c.DADevices || []));
    let f = c.DADevices.find((E) => E.DeviceID == o);
    if (f == null) {
      ((e.code = -1), (e.message = "\u8BBE\u5907ID\uFF1A" + o + "\u4E0D\u5B58\u5728!"), r.send(e));
      return;
    }
    let p = path.join(l, "DeviceGroupInfo.json"),
      D = pubInter.readJson(p);
    if (D.Error) {
      ((e.code = -1), (e.message = "\u8BFB\u53D6DeviceGroupInfo.json\u5931\u8D25:" + D.ErrorDesc), r.send(e));
      return;
    }
    let m = D.data;
    if (((m.DAGroupList = m.DAGroupList || []), _isSlaveGroupByList(m.DAGroupList, f.DeviceGeneral14))) {
      ((e.code = -1),
        (e.message =
          "\u8BE5\u8BBE\u5907\u6240\u5C5E\u7EC4\u4E3A\u4ECE\u5197\u4F59\u7EC4\uFF0C\u4E0D\u5141\u8BB8\u7F16\u8F91\u8BBE\u5907!"),
        r.send(e));
      return;
    }
    if (s.DeviceGeneral14 != null && s.DeviceGeneral14 !== f.DeviceGeneral14) {
      ((e.code = -1),
        (e.message =
          "\u4E0D\u5141\u8BB8\u901A\u8FC7\u7F16\u8F91\u4FEE\u6539\u8BBE\u5907\u6240\u5C5E\u7EC4\uFF0C\u8BF7\u5220\u9664\u540E\u5728\u76EE\u6807\u7EC4\u91CD\u65B0\u521B\u5EFA"),
        r.send(e));
      return;
    }
    if (c.DADevices.find((E) => E.DeviceGeneral11 == s.DeviceGeneral11 && E.DeviceID != o)) {
      ((e.code = -1), (e.message = "\u8BBE\u5907\u540D\uFF1A" + s.DeviceGeneral11 + " \u91CD\u590D!"), r.send(e));
      return;
    }
    if (s.DeviceGeneral11 != null && f.DeviceGeneral11 != s.DeviceGeneral11) {
      let E = m.DAGroupList.find((S) => S && S.DeviceGeneral11 == f.DeviceGeneral14);
      if (E && (_normDAGroupRedunFields(E), E.redundancyStyle === 1 && E.redunDeviceName)) {
        let S = String(E.redunDeviceName),
          A = DA_REDUN_DEVICE_PREFIX + String(s.DeviceGeneral11 || "");
        if (c.DADevices.find((h) => h && h.DeviceGeneral11 === A && h.DeviceGeneral14 !== S)) {
          ((e.code = -1),
            (e.message = "\u5197\u4F59\u4ECE\u8BBE\u5907\u540D\u79F0\u51B2\u7A81\uFF1A" + A),
            r.send(e));
          return;
        }
      }
    }
    if (s.MaxReconncetInterval != null) {
      let E = s.MaxReconncetInterval;
      if (E < 0 || E > 6048e5) {
        ((e.code = -1),
          (e.message = "\u6700\u5927\u91CD\u8FDE\u65F6\u95F4\u8303\u56F4\u4E3A0-168\u5C0F\u65F6"),
          r.send(e));
        return;
      }
    }
    let y = path.join(l, "VarInfo.json"),
      v = pubInter.readJson(y),
      b = v && !v.Error ? v.data : { DAVAR: [] };
    ((b.DAVAR = b.DAVAR || []),
      f.DeviceGeneral11 != s.DeviceGeneral11 &&
        b.DAVAR.forEach((E) => {
          E.DeviceName = E.DeviceID == f.DeviceID ? s.DeviceGeneral11 : E.DeviceName;
        }),
      Object.keys(f).forEach((E) => {
        f[E] = s[E] == null ? f[E] : s[E];
      }));
    let R = _autoSyncIfMasterInMem(m.DAGroupList, m, c, b, f.DeviceGeneral14);
    (pubInter.writeJson(i, c),
      pubInter.writeJson(y, b),
      R !== "OK" &&
        ((e.code = 1),
        (e.message = "\u8BBE\u5907\u7F16\u8F91\u6210\u529F\u4F46\u5197\u4F59\u540C\u6B65\u5931\u8D25\uFF1A" + R)),
      r.send(e));
  }),
  router.delete("/daDelDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body;
    if (!o || !o.length) {
      ((e.code = -1), (e.message = "\u8BBE\u5907id\u6570\u7EC4\u4E3A\u7A7A!"), r.send(e));
      return;
    }
    const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let d = t.query.projectID,
      s = path.join(n, d, "project"),
      l = path.join(s, "DeviceInfo.json"),
      i = pubInter.readJson(l).data;
    i.DADevices = i.DADevices || [];
    let c = path.join(s, "DeviceGroupInfo.json"),
      u = pubInter.readJson(c);
    if (u.Error) {
      ((e.code = -1), (e.message = "\u8BFB\u53D6DeviceGroupInfo.json\u5931\u8D25:" + u.ErrorDesc), r.send(e));
      return;
    }
    let f = u.data;
    f.DAGroupList = f.DAGroupList || [];
    for (let b = 0; b < i.DADevices.length; b++) {
      let R = i.DADevices[b];
      if (o.indexOf(R.DeviceID) != -1 && _isSlaveGroupByList(f.DAGroupList, R.DeviceGeneral14)) {
        ((e.code = -1),
          (e.message =
            "\u8BBE\u5907 " +
            R.DeviceGeneral11 +
            " \u6240\u5C5E\u7EC4\u4E3A\u4ECE\u5197\u4F59\u7EC4\uFF0C\u4E0D\u5141\u8BB8\u5220\u9664\u8BBE\u5907!"),
          r.send(e));
        return;
      }
    }
    let p = path.join(s, "VarInfo.json"),
      D = pubInter.readJson(p),
      m = D && !D.Error ? D.data : { DAVAR: [] };
    m.DAVAR = m.DAVAR || [];
    let g = new Set(),
      y = [];
    for (let b = 0; b < i.DADevices.length; b++) {
      let R = i.DADevices[b];
      o.indexOf(R.DeviceID) != -1 && (g.add(R.DeviceGeneral14), y.push(R.DeviceID), i.DADevices.splice(b, 1), b--);
    }
    if (y.length)
      for (let b = 0; b < m.DAVAR.length; b++) {
        let R = m.DAVAR[b];
        y.indexOf(R.DeviceID) != -1 && (m.DAVAR.splice(b, 1), b--);
      }
    let v = [];
    (g.forEach(function (b) {
      let R = _autoSyncIfMasterInMem(f.DAGroupList, f, i, m, b);
      R !== "OK" && v.push(b + ": " + R);
    }),
      pubInter.writeJson(l, i),
      pubInter.writeJson(p, m),
      v.length &&
        ((e.code = 1),
        (e.message =
          "\u8BBE\u5907\u5220\u9664\u6210\u529F\u4F46\u5197\u4F59\u540C\u6B65\u5931\u8D25\uFF1A" + v.join("; "))),
      r.send(e));
  }),
  router.get("/daExportDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
  }),
  router.get("/daImportDevices", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
  }));
function GetDataTypeString1(t) {
  var r = "";
  switch (t) {
    case 1:
      r = "Bool";
      break;
    case 2:
      r = "Byte";
      break;
    case 4:
      r = "Int16";
      break;
    case 8:
      r = "Uint16";
      break;
    case 16:
      r = "BCD";
      break;
    case 32:
      r = "Int32";
      break;
    case 64:
      r = "LongBCD";
      break;
    case 128:
      r = "Float";
      break;
    case 256:
      r = "String";
      break;
    case 512:
      r = "Double";
      break;
    case 1024:
      r = "BLOB";
      break;
    case 2048:
      r = "Int64";
      break;
    case 4096:
      r = "Char";
      break;
    case 8192:
      r = "Uint32";
      break;
    case 16384:
      r = "Uint64";
      break;
  }
  return r;
}
(router.get("/daVars", function (t, r) {
  let e = { code: 0, message: "OK", data: [] };
  const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
  let n = t.query.projectID,
    d = t.query.projectVersion,
    s = t.query.deviceID,
    l = path.join(a, n, "project"),
    i = path.join(l, "VarInfo.json"),
    c = pubInter.readJson(i).data;
  ((c.DAVAR = c.DAVAR || []),
    c.DAVAR.forEach((u) => {
      (u.DeviceID == s || s == "-1" || (s.startsWith("conn") && u.ChannelName == s.split("-").slice(-1)[0])) &&
        ((u.tagDataType = u.TagDataType), (u.TagDataType = GetDataTypeString1(u.TagDataType)), e.data.push(u));
    }),
    r.send(e));
}),
  router.post("/daAddVariables", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID,
      d = t.query.deviceID,
      s = t.body,
      l,
      i = path.join(a, n, "project"),
      c = ["tagName", "regName", "accessMode", "tagDataType"];
    for (let y = 0; y < c.length; y++)
      for (let v = 0; v < s.length; v++)
        if (s[v][c[y]] == null) {
          ((e.code = -1), (e.message = "\u7F3A\u5C11\u5B57\u6BB5\uFF1A" + c[y]), r.send(e));
          return;
        }
    let u = path.join(i, "DeviceInfo.json"),
      f = pubInter.readJson(u).data;
    f.DADevices = f.DADevices || [];
    let p = f.DADevices.find((y) => y.DeviceID == d);
    if (p == null) {
      ((e.code = -1), (e.message = "\u8BBE\u5907ID\uFF1A" + d + "\u4E0D\u5B58\u5728!"), r.send(e));
      return;
    }
    if (((l = p.DeviceGeneral11), _isSlaveGroup(i, p.DeviceGeneral14))) {
      ((e.code = -1),
        (e.message =
          "\u8BE5\u8BBE\u5907\u6240\u5C5E\u7EC4\u4E3A\u4ECE\u5197\u4F59\u7EC4\uFF0C\u4E0D\u5141\u8BB8\u6DFB\u52A0\u53D8\u91CF!"),
        r.send(e));
      return;
    }
    let D = path.join(i, "VarInfo.json"),
      m = pubInter.readJson(D).data;
    m.DAVAR = m.DAVAR || [];
    for (let y = 0; y < s.length; y++) {
      let v = s[y],
        b = m.DAVAR.find((h) => h.TagName == v.tagName);
      if (b) {
        ((e.code = -1),
          (e.message = "\u53D8\u91CF\uFF1A" + b.TagName + "\u5DF2\u5B58\u5728!"),
          (e.data = []),
          r.send(e));
        return;
      }
      let R = {};
      Object.keys(DAVarTemplate).forEach((h) => {
        switch (h) {
          case "TagName":
            R.TagName = v.tagName;
            break;
          case "RegName":
            R.RegName = v.regName;
            break;
          case "AccessType":
            R.AccessType = Number(v.accessMode);
            break;
          case "TagDataType":
            R.TagDataType = Number(v.tagDataType);
            break;
          case "RegDataType":
            R.RegDataType = Number(v.tagDataType);
            break;
          case "ChannelName":
            R.ChannelName = p.DeviceGeneral14;
            break;
          case "DeviceName":
            R.DeviceName = p.DeviceGeneral11;
            break;
          case "DeviceID":
            R.DeviceID = p.DeviceID;
            break;
          case "UaTrans":
            R.UaTrans = Number(v.UaTrans) ? Number(v.UaTrans) : 0;
            break;
          case "DaTrans":
            R.DaTrans = Number(v.DaTrans) ? Number(v.DaTrans) : 0;
            break;
          case "MqTrans":
            R.MqTrans = Number(v.MqTrans) ? Number(v.MqTrans) : 0;
            break;
          case "MqInter":
            R.MqInter = Number(v.MqInter) ? Number(v.MqInter) : 1e3;
            break;
          case "UaTrans":
            R.UaTrans = Number(v.UaTrans) ? 1 : 0;
            break;
          case "DaTrans":
            R.DaTrans = Number(v.DaTrans) ? 1 : 0;
            break;
          case "MqTrans":
            R.MqTrans = Number(v.MqTrans) ? 1 : 0;
            break;
          case "StorMode":
            R.StorMode = Number(v.StorMode) ? Number(v.StorMode) : 0;
            break;
          case "StorCycle":
            R.StorCycle = Number(v.StorCycle) ? Number(v.StorCycle) : 3e3;
            break;
          case "StorEnable":
            R.StorEnable = Number(v.StorEnable) ? 1 : 0;
            break;
          case "CollectTimeInterval":
            R.CollectTimeInterval = Number(v.CollectTimeInterval) ? Number(v.CollectTimeInterval) : 1e3;
            break;
          default:
            R[h] = DAVarTemplate[h];
        }
      });
      let E = 1,
        S = m.TagList.length ? m.TagList[m.TagList.length - 1].TagID + 1 : E,
        A = m.OPCVAR.length ? m.OPCVAR[m.OPCVAR.length - 1].TagID + 1 : E,
        T = m.DAVAR.length ? m.DAVAR[m.DAVAR.length - 1].TagID + 1 : E;
      ((E = Math.max(S, A, T)), (R.TagID = E), m.DAVAR.push(R), e.data.push(R));
    }
    if (m.DAVAR.length + m.OPCVAR.length + m.TagList.length + s.length > 2e4)
      return r.send({
        code: -1,
        message: "\u5DE5\u7A0B\u53D8\u91CF\u6570\u91CF\u8D85\u51FA\u70B9\u6570\u9650\u5236",
      });
    (pubInter.writeJson(D, m), r.send(e));
  }),
  router.put("/daEditVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body.TagID;
    if (o == null) {
      ((e.code = -1), (e.message = "\u7F3A\u5C11\u5B57\u6BB5\uFF1ATagID"), r.send(e));
      return;
    }
    const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let d = t.query.projectID,
      s = t.body,
      l = path.join(n, d, "project"),
      i = path.join(l, "VarInfo.json"),
      c = pubInter.readJson(i).data;
    c.DAVAR = c.DAVAR || [];
    let u = c.DAVAR.find((D) => D.TagID == o);
    if (u == null) {
      ((e.code = -1), (e.message = "\u53D8\u91CFID\uFF1A" + o + "\u4E0D\u5B58\u5728!"), r.send(e));
      return;
    }
    if (_isSlaveGroup(l, u.ChannelName)) {
      ((e.code = -1),
        (e.message =
          "\u8BE5\u53D8\u91CF\u6240\u5C5E\u7EC4\u4E3A\u4ECE\u5197\u4F59\u7EC4\uFF0C\u4E0D\u5141\u8BB8\u7F16\u8F91\u53D8\u91CF!"),
        r.send(e));
      return;
    }
    let f = ["ChannelName", "DeviceID", "DeviceName"];
    for (let D of f)
      if (s[D] != null && s[D] !== u[D]) {
        ((e.code = -1),
          (e.message =
            "\u4E0D\u5141\u8BB8\u901A\u8FC7\u7F16\u8F91\u4FEE\u6539\u53D8\u91CF\u7684" +
            D +
            "\uFF0C\u8BF7\u5220\u9664\u540E\u5728\u76EE\u6807\u8BBE\u5907\u91CD\u65B0\u521B\u5EFA"),
          r.send(e));
        return;
      }
    let p = c.DAVAR.find((D) => D.TagName == s.TagName);
    if (p && p.TagID != o) {
      ((e.code = -1), (e.message = "\u53D8\u91CF\u540D\uFF1A" + p.TagName + " \u91CD\u590D!"), r.send(e));
      return;
    }
    (Object.keys(u).forEach((D) => {
      u[D] = s[D] == null ? u[D] : s[D];
    }),
      pubInter.writeJson(i, c),
      r.send(e));
  }),
  router.delete("/daDelVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body;
    if (!o || !o.length) {
      ((e.code = -1), (e.message = "\u53D8\u91CFid\u6570\u7EC4\u4E3A\u7A7A!"), r.send(e));
      return;
    }
    const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let d = t.query.projectID,
      s = path.join(n, d, "project"),
      l = path.join(s, "VarInfo.json"),
      i = pubInter.readJson(l).data;
    i.DAVAR = i.DAVAR || [];
    for (let c = 0; c < i.DAVAR.length; c++) {
      let u = i.DAVAR[c];
      o.indexOf(u.TagID) != -1 && (i.DAVAR.splice(c, 1), c--);
    }
    (pubInter.writeJson(l, i), r.send(e));
  }),
  router.post("/daExportVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    (LogManagerObj.traceLog(ManagerName, "Enter post daExportVars"), (t.query = pubInter.EscapeAllData(t.query)));
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID,
      d = path.join(a, n, "project"),
      s = path.join(d, "VarInfo.json"),
      l = t.query.systemType,
      i = t.query.type;
    pubInter.delFileAndDir(global.exportPath + "/var");
    let c = global.exportPath + "/var";
    if (!pubInter.recursiveMakeDir(c)) {
      ((e.code = -1),
        (e.message = "\u521B\u5EFA" + c + "\u76EE\u5F55\u5931\u8D25"),
        r.send(e),
        LogManagerObj.errorLog(ManagerName, e.message));
      return;
    }
    var f = [],
      p = pubInter.readJson(s);
    if (p.Error) {
      ((e.code = -1),
        (e.message = "\u8BFB\u53D6" + s + "\u5931\u8D25\u3002\u9519\u8BEF\u539F\u56E0\uFF1A" + p.ErrorDesc),
        r.send(e),
        LogManagerObj.errorLog(ManagerName, e.message));
      return;
    }
    if (((p = p.data), (p.DAVAR = p.DAVAR || []), t.query.allExportFlag == "true")) {
      var D = [];
      for (let g = 0; g < p.TagList.length; g++) D.push(p.DAVAR[g].TagID);
    } else var D = pubInter.EscapeAllData(t.body);
    if (
      (p.DAVAR.forEach((g) => {
        D.indexOf(g.TagID) != -1 && f.push(g);
      }),
      i == "csv")
    ) {
      if (!pubInter.writeCsv(f, c + "/DaTag.csv", l)) {
        ((e.code = -1),
          (e.message = "\u5199\u5165csv\u51FA\u9519"),
          r.send(e),
          LogManagerObj.errorLog(ManagerName, e.message));
        return;
      }
      e.data = "/kingioserver/export/var/DaTag.csv";
    } else {
      var m = {};
      m.DAVAR = f;
      let g = pubInter.writeJson(c + "/DaTag.json", m);
      if (g != "OK") {
        ((e.code = -1),
          (e.message = "\u5199\u5165json\u51FA\u9519,\u9519\u8BEF\u539F\u56E0\uFF1A" + g),
          r.send(e),
          LogManagerObj.errorLog(VarManagerName, e.message));
        return;
      }
      e.data = "/kingioserver/export/var/DaTag.json";
    }
    (LogManagerObj.traceLog(ManagerName, "Leave post daExportVars"), r.send(e));
  }),
  router.post("/daImportVars", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const o = new formidable.IncomingForm();
    ((o.keepExtensions = !0),
      (o.maxFieldsSize = 500 * 1024 * 1024),
      (t.query = pubInter.EscapeAllData(t.query)),
      o.parse(t, (a, n, d) => {
        if (a) throw a;
        let s = d.uploadDatas.path,
          l = fs.readFileSync(s),
          i = t.query.projectID,
          c = "";
        const f = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
        let p = path.join(f, i, "project");
        c = path.join(p, "VarInfo.json");
        var D = pubInter.readJson(c);
        if (D.Error) {
          ((e.code = -1),
            (e.message = c + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u539F\u56E0\uFF1A" + D.ErrorDesc),
            r.send(e));
          return;
        }
        ((D = D.data), (D.DAVAR = D.DAVAR || []));
        let m = D.DAVAR.length + D.OPCVAR.length + D.TagList.length;
        var g = {};
        if (t.query.type == "csv") {
          if (((g.DAVAR = []), t.query.systemType == 1)) {
            let L = l;
            l = iconv.decode(L, "gbk");
          } else l = l.toString();
          let P = `
`;
          l.indexOf(`\r
`) != -1 &&
            (P = `\r
`);
          let N = l.split(P);
          var y = [];
          for (let L = 0; L < N.length; L++) {
            let G = N[L].split(","),
              w = {};
            if (G[0] != "") {
              for (let V = 0; V < G.length; V++)
                if (L == 0) {
                  if (
                    (G[V].charAt(0) == '"' &&
                      G[V].charAt(G[V].length - 1) == '"' &&
                      (G[V] = G[V].substring(1, G[V].length - 1)),
                    G[V].trim() == "")
                  ) {
                    r.send(
                      "\u6570\u636E\u683C\u5F0F\u6821\u9A8C\u9519\u8BEF\uFF0C\u4E0D\u5141\u8BB8\u5217\u6807\u9898\u4E3A\u7A7A",
                    );
                    return;
                  }
                  y.push(G[V]);
                } else
                  (G[V].charAt(0) == '"' &&
                    G[V].charAt(G[V].length - 1) == '"' &&
                    (G[V] = G[V].substring(1, G[V].length - 1)),
                    (w[y[V]] = G[V]));
              L > 0 && g.DAVAR.push(w);
            }
          }
        } else if (((g = JSON.parse(l.toString())), g.DAVAR == null)) {
          ((e.code = -1),
            (e.message = '\u5BFC\u5165\u6587\u4EF6\u7684\u683C\u5F0F\u4E0D\u6B63\u786E\uFF0C\u7F3A\u5C11"DAVAR"'),
            r.send(e));
          return;
        }
        if (m + g.DAVAR.length > 2e4)
          return r.send("\u5DE5\u7A0B\u53D8\u91CF\u6570\u91CF\u8D85\u51FA\u70B9\u6570\u9650\u5236");
        for (let P = 0; P < g.DAVAR.length; P++) {
          let N = g.DAVAR[P].TagName;
          for (let L = 0; L < g.DAVAR.length; L++)
            if (L != P && N == g.DAVAR[L].TagName) {
              ((e.code = -1),
                (e.message =
                  "\u5931\u8D25\uFF0C\u6587\u4EF6\u4E2D\u542B\u6709\u540D\u79F0\u91CD\u590D\u53D8\u91CF\uFF0C\u8BF7\u4FEE\u6539\uFF01"),
                r.send(e));
              return;
            }
        }
        let v = "";
        v = path.join(p, "DeviceInfo.json");
        var b = pubInter.readJson(v);
        if (b.Error) {
          ((e.code = -1),
            (e.message = v + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + b.ErrorDesc),
            r.send(e));
          return;
        }
        b = b.data;
        var R = "";
        let E = path.join(p, "DeviceGroupInfo.json"),
          S = pubInter.readJson(E),
          A = S && !S.Error && S.data ? S.data.DAGroupList || [] : [],
          T = 1,
          h = D.TagList.length ? D.TagList[D.TagList.length - 1].TagID + 1 : T,
          O = D.OPCVAR.length ? D.OPCVAR[D.OPCVAR.length - 1].TagID + 1 : T,
          _ = D.DAVAR.length ? D.DAVAR[D.DAVAR.length - 1].TagID + 1 : T;
        T = Math.max(h, O, _);
        var C = Object.keys(DAVarTemplate);
        for (let P = 0; P < g.DAVAR.length; P++) {
          let N = 0;
          for (N = 0; N < C.length; N++) {
            if (g.DAVAR[P][C[N]] == null)
              if (["UaTrans", "DaTrans", "MqTrans", "MqInter"].indexOf(C[N]) != -1) g.DAVAR[P][C[N]] = 0;
              else {
                R += g.DAVAR[P].TagName + "\u5B57\u6BB5\u4E0D\u5168\uFF0C\u7F3A\u5C11" + C[N] + "; ";
                break;
              }
            (numberField.indexOf(C[N]) != -1 && (g.DAVAR[P][C[N]] = Number(g.DAVAR[P][C[N]])),
              typeof g.DAVAR[P][C[N]] == "string" &&
                g.DAVAR[P][C[N]].charAt(0) == '"' &&
                g.DAVAR[P][C[N]].charAt(g.DAVAR[P][C[N]].length - 1) == '"' &&
                (g.DAVAR[P][C[N]] = g.DAVAR[P][C[N]].substring(1, g.DAVAR[P][C[N]].length - 1)));
          }
          if (N < C.length && t.query.type == "csv") break;
          if (g.DAVAR[P].DeviceSeries != "OPCDA") {
            R +=
              g.DAVAR[P].TagName +
              `\u7684DeviceSeries\u5B57\u6BB5\u5E94\u4E3AOPCDA
`;
            continue;
          }
          if (/[,::+*\%&!~|^<>={\[\]().'"\\?`]/.test(g.DAVAR[P].TagName)) {
            R += g.DAVAR[P].TagName + " \u53D8\u91CF\u540D\u79F0\u542B\u6709\u975E\u6CD5\u5B57\u7B26; ";
            continue;
          }
          let G = g.DAVAR[P].DeviceName,
            w = g.DAVAR[P].DeviceID,
            V = g.DAVAR[P].ChannelName;
          var I = b.DADevices.find(function (J) {
            return J.DeviceGeneral11 == G && J.DeviceID == w && J.DeviceGeneral14 == V;
          });
          if (I == null) {
            R +=
              g.DAVAR[P].TagName +
              `\u7684\u8BBE\u5907\u4E0D\u5B58\u5728
`;
            continue;
          }
          if (_isSlaveGroupByList(A, I.DeviceGeneral14)) {
            R +=
              g.DAVAR[P].TagName +
              " \u6240\u5C5E\u7EC4\u4E3A\u4ECE\u5197\u4F59\u7EC4\uFF0C\u4E0D\u5141\u8BB8\u5BFC\u5165\u53D8\u91CF; ";
            continue;
          }
          var U = D.DAVAR.find(function (J) {
            return J.TagName == g.DAVAR[P].TagName;
          });
          if (U != null) {
            R += g.DAVAR[P].TagName + "\u5DF2\u7ECF\u5B58\u5728; ";
            continue;
          }
          ((g.DAVAR[P].TagID = T + P),
            D.DAVAR.push(g.DAVAR[P]),
            console.log("\u5DF2\u7ECF\u5BFC\u5165" + (P + 1) + "\u4E2A\u53D8\u91CF"));
        }
        if (pubInter.writeJson(c, D) != "OK") {
          ((e.code = -1), (e.message = "\u5199\u5165\u6587\u4EF6\u5931\u8D25\uFF01"), r.send(e));
          return;
        }
        if (R != "") {
          ((e.code = -1), (e.message = R), r.send(e));
          return;
        }
        r.send(e);
      }));
  }),
  router.get("/daRootSources", async function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID;
    var d = path.join(a, n, "project");
    let s = path.join(d, "DeviceGroupInfo.json"),
      c = (pubInter.readJson(s).data.DAGroupList || []).find((D) => D.DeviceGroupID == t.query.connectId);
    if (!c) return ((e.code = -1), (e.message = "\u8FDE\u63A5\u672A\u627E\u5230"), r.send(e));
    let u = `http://${c.DeviceGeneral12}:14000/api/v1/daRootSources?progID=${c.DeviceGeneral13}&serverIP=${c.DeviceGeneral12}`,
      p = await (await fetch(u)).json();
    r.send(p);
  }),
  router.get("/daTestConnect", async function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = `http://${t.query.ip}:14000/api/v1/daRootSources?progID=${t.query.progID}&serverIP=${t.query.ip}`,
      n = await (await fetch(o)).json();
    n.code !== 0 ? ((e.code = -1), (e.message = "\u6D4B\u8BD5\u8FDE\u63A5\u5931\u8D25"), r.send(e)) : r.send(n);
  }),
  router.get("/daChildSources", async function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID;
    var d = path.join(a, n, "project");
    let s = path.join(d, "DeviceGroupInfo.json"),
      u = `http://${(pubInter.readJson(s).data.DAGroupList || []).find((D) => D.DeviceGroupID == t.query.connectId).DeviceGeneral12}:14000/api/v1/daChildSources?nodeName=${t.query.nodeName}`,
      p = await (await fetch(u)).json();
    (p.hasOwnProperty("data") ? (e.data = p.data) : ((e.code = -1), (e.message = "\u67E5\u8BE2\u5931\u8D25")),
      r.send(e));
  }),
  router.get("/daTagProperty", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
  }),
  router.get("/daDeviceGroups", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID;
    var d = path.join(a, n, "project");
    let s = path.join(d, "DeviceGroupInfo.json"),
      l = pubInter.readJson(s).data;
    ((e.data = l.DAGroupList || []), r.send(e));
  }),
  router.post("/daAddDeviceGroup", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID,
      d = t.body;
    var s = path.join(a, n, "project");
    let l = path.join(s, "DeviceGroupInfo.json"),
      i = pubInter.readJson(l).data;
    i.DAGroupList = i.DAGroupList || [];
    let c = {},
      u = Object.keys(DAServerTemplate);
    for (let v = 0; v < u.length; v++) {
      let b = u[v];
      if (d[b] == null) {
        ((e.code = -1), (e.message = "\u7F3A\u5C11\u5B57\u6BB5\uFF1A" + b), r.send(e));
        return;
      }
      c[b] = d[b];
    }
    ((c.redundancyStyle = _toInt(d.redundancyStyle, 0)),
      (c.redunDeviceName = d.redunDeviceName == null ? "" : String(d.redunDeviceName)));
    let f = i.DAGroupList.find((v) => v.DeviceGeneral11 == c.DeviceGeneral11);
    if (f) {
      ((e.code = -1),
        (e.message = "\u8BBE\u5907\u7EC4\u522B\u540D\uFF1A" + f.DeviceGeneral11 + " \u91CD\u590D\uFF01"),
        r.send(e));
      return;
    }
    if (c.redundancyStyle === 2) {
      ((e.code = -1),
        (e.message =
          "\u65B0\u5EFA\u8BBE\u5907\u7EC4\u4E0D\u5141\u8BB8\u76F4\u63A5\u8BBE\u7F6E\u4E3A\u4ECE\u5197\u4F59(redundancyStyle=2)"),
        r.send(e));
      return;
    }
    if (c.redundancyStyle === 1) {
      if (!c.redunDeviceName) {
        ((e.code = -1),
          (e.message = "\u4E3B\u5197\u4F59(redundancyStyle=1)\u65F6\u5FC5\u987B\u586B\u5199redunDeviceName"),
          r.send(e));
        return;
      }
      if (c.redunDeviceName === c.DeviceGeneral11) {
        ((e.code = -1),
          (e.message = "redunDeviceName\u4E0D\u80FD\u7B49\u4E8E\u81EA\u8EAB\u8BBE\u5907\u7EC4\u540D\u79F0"),
          r.send(e));
        return;
      }
      i.DAGroupList.forEach((R) => _normDAGroupRedunFields(R));
      let v = i.DAGroupList.find((R) => R.redundancyStyle === 1 && R.redunDeviceName === c.redunDeviceName);
      if (v) {
        ((e.code = -1),
          (e.message =
            "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" +
            c.redunDeviceName +
            " \u5DF2\u88AB\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u7ED1\u5B9A\uFF1A" +
            v.DeviceGeneral11),
          r.send(e));
        return;
      }
      let b = _findDAGroupByName(i.DAGroupList, c.redunDeviceName);
      if (!b) {
        ((e.code = -1),
          (e.message = "\u672A\u627E\u5230\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" + c.redunDeviceName),
          r.send(e));
        return;
      }
      if ((_normDAGroupRedunFields(b), b.redundancyStyle !== 0)) {
        ((e.code = -1),
          (e.message =
            "\u8BBE\u5907\u7EC4\uFF1A" +
            b.DeviceGeneral11 +
            " \u5F53\u524D\u72B6\u6001(redundancyStyle=" +
            b.redundancyStyle +
            ")\u4E0D\u5141\u8BB8\u88AB\u7ED1\u5B9A\u4E3A\u4ECE\u5197\u4F59"),
          r.send(e));
        return;
      }
      ((b.redundancyStyle = 2), (b.redunDeviceName = c.DeviceGeneral11));
    }
    let p = path.join(s, "DeviceInfo.json"),
      D = pubInter.readJson(p).data;
    D.DADevices = D.DADevices || [];
    let m = 1,
      g = i.DAGroupList.length ? i.DAGroupList[i.DAGroupList.length - 1].DeviceGroupID + 1 : m,
      y = D.DADevices.length ? D.DADevices[D.DADevices.length - 1].DeviceID + 1 : m;
    if (
      ((m = Math.max(g, y)),
      (c.DeviceGroupID = m),
      i.DAGroupList.push(c),
      pubInter.writeJson(l, i),
      c.redundancyStyle === 1)
    ) {
      let v = _syncDAGroupChildren(s, c.DeviceGeneral11, c.redunDeviceName);
      if (v !== "OK") {
        i.DAGroupList = i.DAGroupList.filter((R) => R.DeviceGroupID !== m);
        let b = _findDAGroupByName(i.DAGroupList, c.redunDeviceName);
        (b && ((b.redundancyStyle = 0), (b.redunDeviceName = "")),
          pubInter.writeJson(l, i),
          (e.code = -1),
          (e.message = "\u5197\u4F59\u540C\u6B65\u5931\u8D25\uFF0C\u5DF2\u56DE\u6EDA\uFF1A" + v),
          r.send(e));
        return;
      }
    }
    (e.data.push(c.DeviceGroupID), r.send(e));
  }),
  router.put("/daEditDeviceGroup", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body.DeviceGroupID;
    if (o == null) {
      ((e.code = -1), (e.message = "\u7F3A\u5C11\u5B57\u6BB5\uFF1ADeviceGroupID"), r.send(e));
      return;
    }
    const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let d = t.query.projectID,
      s = t.body;
    var l = path.join(n, d, "project");
    let i = path.join(l, "DeviceGroupInfo.json"),
      c = pubInter.readJson(i).data;
    if (((c.DAGroupList = c.DAGroupList || []), !c.DAGroupList.length)) {
      ((e.code = -1), (e.message = "DA\u8BBE\u5907\u7EC4\u4E3A\u7A7A\uFF01"), r.send(e));
      return;
    }
    c.DAGroupList.forEach((g) => _normDAGroupRedunFields(g));
    let u = c.DAGroupList.find((g) => g.DeviceGroupID == o);
    if (u == null) {
      ((e.code = -1), (e.message = "\u8BBE\u5907\u7EC4ID\uFF1A" + o + "\u4E0D\u5B58\u5728!"), r.send(e));
      return;
    }
    if (u.redundancyStyle === 2) {
      ((e.code = -1),
        (e.message =
          "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\u4E0D\u5141\u8BB8\u76F4\u63A5\u7F16\u8F91\uFF0C\u8BF7\u901A\u8FC7\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u64CD\u4F5C"),
        r.send(e));
      return;
    }
    if (s.DeviceGeneral11 != null && s.DeviceGeneral11 !== u.DeviceGeneral11) {
      if (u.redundancyStyle !== 0) {
        ((e.code = -1),
          (e.message = "\u5197\u4F59\u72B6\u6001\u4E0B\u7981\u6B62\u4FEE\u6539\u8BBE\u5907\u7EC4\u540D\u79F0"),
          r.send(e));
        return;
      }
      let g = _findMasterGroupForSlave(c.DAGroupList, u.DeviceGeneral11);
      if (g) {
        ((e.code = -1),
          (e.message =
            "\u8BBE\u5907\u7EC4\u88AB\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" +
            g.DeviceGeneral11 +
            " \u5F15\u7528\uFF0C\u4E0D\u5141\u8BB8\u6539\u540D"),
          r.send(e));
        return;
      }
    }
    if (
      s.DeviceGeneral11 != null &&
      c.DAGroupList.find((y) => y.DeviceGeneral11 == s.DeviceGeneral11 && y.DeviceGroupID != o)
    ) {
      ((e.code = -1),
        (e.message = "\u8BBE\u5907\u7EC4\u522B\u540D\uFF1A" + s.DeviceGeneral11 + " \u91CD\u590D!"),
        r.send(e));
      return;
    }
    let f = u.redundancyStyle,
      p = u.redunDeviceName,
      D = s.redundancyStyle == null ? f : _toInt(s.redundancyStyle, f),
      m = s.redunDeviceName == null ? u.redunDeviceName : String(s.redunDeviceName);
    if (f === 1 && D === 2) {
      ((e.code = -1),
        (e.message =
          "redundancyStyle\u4E0D\u5141\u8BB8\u4ECE(\u4E3B\u5197\u4F59)\u53D8\u66F4\u4E3A(\u4ECE\u5197\u4F59)"),
        r.send(e));
      return;
    }
    if (f === 2 && D === 1) {
      ((e.code = -1),
        (e.message =
          "redundancyStyle\u4E0D\u5141\u8BB8\u4ECE(\u4ECE\u5197\u4F59)\u53D8\u66F4\u4E3A(\u4E3B\u5197\u4F59)\uFF0C\u8BF7\u5148\u7531\u4E3B\u7EC4\u89E3\u7ED1"),
        r.send(e));
      return;
    }
    if (f === 2 && D === 0) {
      ((e.code = -1),
        (e.message =
          "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\u4E0D\u5141\u8BB8\u76F4\u63A5\u4FEE\u6539\u72B6\u6001\uFF0C\u8BF7\u901A\u8FC7\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u89E3\u7ED1"),
        r.send(e));
      return;
    }
    if (f === 0 && D === 2) {
      ((e.code = -1),
        (e.message =
          "\u4E0D\u5141\u8BB8\u76F4\u63A5\u8BBE\u7F6E\u4E3A\u4ECE\u5197\u4F59\uFF0C\u4ECE\u5197\u4F59\u53EA\u80FD\u7531\u4E3B\u5197\u4F59\u7ED1\u5B9A\u4EA7\u751F"),
        r.send(e));
      return;
    }
    if (f === 0 && D === 1) {
      if (!m) {
        ((e.code = -1),
          (e.message = "\u4E3B\u5197\u4F59\u65F6\u5FC5\u987B\u586B\u5199redunDeviceName"),
          r.send(e));
        return;
      }
      if (m === u.DeviceGeneral11) {
        ((e.code = -1),
          (e.message = "redunDeviceName\u4E0D\u80FD\u7B49\u4E8E\u81EA\u8EAB\u8BBE\u5907\u7EC4\u540D\u79F0"),
          r.send(e));
        return;
      }
      let g = c.DAGroupList.find((R) =>
        !R || R.DeviceGroupID == o ? !1 : R.redundancyStyle === 1 && R.redunDeviceName === m,
      );
      if (g) {
        ((e.code = -1),
          (e.message =
            "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" +
            m +
            " \u5DF2\u88AB\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u7ED1\u5B9A\uFF1A" +
            g.DeviceGeneral11),
          r.send(e));
        return;
      }
      let y = _findDAGroupByName(c.DAGroupList, m);
      if (!y) {
        ((e.code = -1),
          (e.message = "\u672A\u627E\u5230\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" + m),
          r.send(e));
        return;
      }
      if (y.redundancyStyle !== 0) {
        ((e.code = -1),
          (e.message =
            "\u8BBE\u5907\u7EC4\uFF1A" +
            y.DeviceGeneral11 +
            " \u5F53\u524D\u72B6\u6001(redundancyStyle=" +
            y.redundancyStyle +
            ")\u4E0D\u5141\u8BB8\u88AB\u7ED1\u5B9A\u4E3A\u4ECE\u5197\u4F59"),
          r.send(e));
        return;
      }
      ((u.redundancyStyle = 1),
        (u.redunDeviceName = m),
        (y.redundancyStyle = 2),
        (y.redunDeviceName = u.DeviceGeneral11),
        Object.keys(u).forEach((R) => {
          R === "redundancyStyle" ||
            R === "redunDeviceName" ||
            R === "DeviceGroupID" ||
            (u[R] = s[R] == null ? u[R] : s[R]);
        }));
      let v = JSON.parse(JSON.stringify(c));
      pubInter.writeJson(i, c);
      let b = _syncDAGroupChildren(l, u.DeviceGeneral11, m);
      if (b !== "OK") {
        let R = v.DAGroupList.find((S) => S.DeviceGroupID == o);
        R && ((R.redundancyStyle = 0), (R.redunDeviceName = ""));
        let E = _findDAGroupByName(v.DAGroupList, m);
        (E && ((E.redundancyStyle = 0), (E.redunDeviceName = "")),
          pubInter.writeJson(i, v),
          (e.code = -1),
          (e.message = "\u5197\u4F59\u540C\u6B65\u5931\u8D25\uFF0C\u5DF2\u56DE\u6EDA\uFF1A" + b),
          r.send(e));
        return;
      }
      r.send(e);
      return;
    }
    if (f === 1 && D === 1 && m !== p) {
      if (!m) {
        ((e.code = -1),
          (e.message = "\u4E3B\u5197\u4F59\u65F6\u5FC5\u987B\u586B\u5199redunDeviceName"),
          r.send(e));
        return;
      }
      if (m === u.DeviceGeneral11) {
        ((e.code = -1),
          (e.message = "redunDeviceName\u4E0D\u80FD\u7B49\u4E8E\u81EA\u8EAB\u8BBE\u5907\u7EC4\u540D\u79F0"),
          r.send(e));
        return;
      }
      let g = c.DAGroupList.find((T) =>
        !T || T.DeviceGroupID == o ? !1 : T.redundancyStyle === 1 && T.redunDeviceName === m,
      );
      if (g) {
        ((e.code = -1),
          (e.message =
            "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" +
            m +
            " \u5DF2\u88AB\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u7ED1\u5B9A\uFF1A" +
            g.DeviceGeneral11),
          r.send(e));
        return;
      }
      let y = _findDAGroupByName(c.DAGroupList, m);
      if (!y) {
        ((e.code = -1),
          (e.message = "\u672A\u627E\u5230\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" + m),
          r.send(e));
        return;
      }
      if (y.redundancyStyle !== 0) {
        ((e.code = -1),
          (e.message =
            "\u8BBE\u5907\u7EC4\uFF1A" +
            y.DeviceGeneral11 +
            " \u5F53\u524D\u72B6\u6001(redundancyStyle=" +
            y.redundancyStyle +
            ")\u4E0D\u5141\u8BB8\u88AB\u7ED1\u5B9A\u4E3A\u4ECE\u5197\u4F59"),
          r.send(e));
        return;
      }
      let v = path.join(l, "DeviceInfo.json"),
        b = path.join(l, "VarInfo.json"),
        R = JSON.parse(JSON.stringify(pubInter.readJson(v).data)),
        E = JSON.parse(JSON.stringify(pubInter.readJson(b).data));
      if (p) {
        let T = _findDAGroupByName(c.DAGroupList, p);
        T && ((T.redundancyStyle = 0), (T.redunDeviceName = ""));
        let h = _clearDAGroupChildren(l, p);
        if (h !== "OK") {
          ((e.code = -1),
            (e.message = "\u6539\u7ED1\u65F6\u6E05\u7A7A\u539F\u4ECE\u7EC4\u5931\u8D25\uFF1A" + h),
            r.send(e));
          return;
        }
      }
      ((u.redunDeviceName = m), (y.redundancyStyle = 2), (y.redunDeviceName = u.DeviceGeneral11));
      let S = JSON.parse(JSON.stringify(c));
      pubInter.writeJson(i, c);
      let A = _syncDAGroupChildren(l, u.DeviceGeneral11, m);
      if (A !== "OK") {
        let T = S.DAGroupList.find((_) => _.DeviceGroupID == o);
        T && (T.redunDeviceName = p);
        let h = _findDAGroupByName(S.DAGroupList, m);
        h && ((h.redundancyStyle = 0), (h.redunDeviceName = ""));
        let O = _findDAGroupByName(S.DAGroupList, p);
        (O && ((O.redundancyStyle = 2), (O.redunDeviceName = u.DeviceGeneral11)),
          pubInter.writeJson(i, S),
          pubInter.writeJson(v, R),
          pubInter.writeJson(b, E),
          (e.code = -1),
          (e.message =
            "\u6539\u7ED1\u540C\u6B65\u5931\u8D25\uFF0C\u5DF2\u56DE\u6EDA\u5230\u539F\u7ED1\u5B9A\u5173\u7CFB\uFF1A" +
            A),
          r.send(e));
        return;
      }
      r.send(e);
      return;
    }
    if (f === 1 && D === 0) {
      if (p) {
        let g = _findDAGroupByName(c.DAGroupList, p);
        g && ((g.redundancyStyle = 0), (g.redunDeviceName = ""));
        let y = _clearDAGroupChildren(l, p);
        if (y !== "OK") {
          ((e.code = -1),
            (e.message = "\u5173\u95ED\u5197\u4F59\u65F6\u6E05\u7A7A\u4ECE\u7EC4\u5931\u8D25\uFF1A" + y),
            r.send(e));
          return;
        }
      }
      ((u.redundancyStyle = 0), (u.redunDeviceName = ""));
    }
    (Object.keys(u).forEach((g) => {
      g === "redundancyStyle" || g === "redunDeviceName" || (u[g] = s[g] == null ? u[g] : s[g]);
    }),
      pubInter.writeJson(i, c),
      r.send(e));
  }),
  router.delete("/daDelDeviceGroups", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.body;
    if (!o || !o.length) {
      ((e.code = -1), (e.message = "\u8BBE\u5907\u7EC4id\u6570\u7EC4\u4E3A\u7A7A!"), r.send(e));
      return;
    }
    const n = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let d = t.query.projectID;
    var s = path.join(n, d, "project");
    let l = path.join(s, "DeviceGroupInfo.json"),
      i = pubInter.readJson(l).data;
    ((i.DAGroupList = i.DAGroupList || []), i.DAGroupList.forEach((g) => _normDAGroupRedunFields(g)));
    for (let g = 0; g < i.DAGroupList.length; g++) {
      let y = i.DAGroupList[g];
      if (o.indexOf(y.DeviceGroupID) != -1 && y.redundancyStyle === 2) {
        let v = _findMasterGroupForSlave(i.DAGroupList, y.DeviceGeneral11);
        if (v && o.indexOf(v.DeviceGroupID) === -1) {
          ((e.code = -1),
            (e.message =
              "\u4ECE\u5197\u4F59\u8BBE\u5907\u7EC4\uFF1A" +
              y.DeviceGeneral11 +
              " \u4E0D\u5141\u8BB8\u5355\u72EC\u5220\u9664\uFF0C\u8BF7\u5148\u901A\u8FC7\u4E3B\u5197\u4F59\u8BBE\u5907\u7EC4\u89E3\u7ED1"),
            r.send(e));
          return;
        }
      }
    }
    let c = path.join(s, "DeviceInfo.json"),
      u = path.join(s, "VarInfo.json"),
      f = pubInter.readJson(c);
    if (f.Error) {
      ((e.code = -1), (e.message = "\u8BFB\u53D6DeviceInfo.json\u5931\u8D25:" + f.ErrorDesc), r.send(e));
      return;
    }
    let p = pubInter.readJson(u);
    if (p.Error) {
      ((e.code = -1), (e.message = "\u8BFB\u53D6VarInfo.json\u5931\u8D25:" + p.ErrorDesc), r.send(e));
      return;
    }
    let D = f.data,
      m = p.data;
    ((D.DADevices = D.DADevices || []), (m.DAVAR = m.DAVAR || []));
    for (let g = 0; g < i.DAGroupList.length; g++) {
      let y = i.DAGroupList[g];
      if (o.indexOf(y.DeviceGroupID) != -1) {
        if (y.redundancyStyle === 1 && y.redunDeviceName) {
          let v = _findDAGroupByName(i.DAGroupList, y.redunDeviceName);
          v &&
            o.indexOf(v.DeviceGroupID) === -1 &&
            ((v.redundancyStyle = 0),
            (v.redunDeviceName = ""),
            _clearDAGroupChildrenInMem(D, m, v.DeviceGeneral11));
        }
        (_clearDAGroupChildrenInMem(D, m, y.DeviceGeneral11), i.DAGroupList.splice(g, 1), g--);
      }
    }
    (pubInter.writeJson(c, D), pubInter.writeJson(u, m), pubInter.writeJson(l, i), r.send(e));
  }),
  router.get("/getDriverIni", function (t, r) {
    let e = { code: 0, message: "OK", data: [] };
    const a = tenantManager.getProjectGroupService(t.headers.tenant_id).dataStore.tenantDir;
    let n = t.query.projectID,
      d = t.query.driverName;
    var s = path.join(a, n, "project");
    let l = d + ".ini",
      i = pathFunc.join(s, "Driver"),
      c = i + "/" + l;
    if (!fs.existsSync(c)) {
      let u = i + "DriverInfo.json";
      if (!fs.existsSync(u)) {
        ((e.code = -1), (e.message = "ini File Not Found!"), r.send(e));
        return;
      }
      let f = fs.readFileSync(u),
        p = JSON.parse(f);
      p.DriverList == null && (p.DriverList = []);
      for (let D = 0; D < p.DriverList.length; D++)
        if (p.DriverList[D].DriverName == d) {
          let m = p.DriverList[D].DependFile.split("|"),
            g = !1;
          for (let y = 0; y < m.length; y++)
            if (m[y].endsWith(".ini") || m[y].endsWith(".INI")) {
              ((c = i + m[y]), (g = !0));
              break;
            }
          if (g) break;
        }
    }
    if (!fs.existsSync(c)) {
      ((e.code = -1), (e.message = "ini File Not Found!"), r.send(e));
      return;
    }
    fs.readFile(c, "utf-8", (u, f) => {
      (console.log(), f ? (e.data = f) : ((e.code = -1), (e.message = "Read File Faild.")), r.send(e));
    });
  }),
  router.post("/saveDriverIni", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.projectID,
      a = t.query.projectVersion,
      n = t.query.driverName,
      d = n + ".ini",
      s = global.sdbPath + "/" + o + "/" + a + "/project/Driver/",
      l = s + d;
    if (!fs.existsSync(l)) {
      let c = s + "DriverInfo.json";
      if (!fs.existsSync(c)) {
        ((e.code = -1), (e.message = "ini File Not Found!"), r.send(e));
        return;
      }
      let u = fs.readFileSync(c),
        f = JSON.parse(u);
      f.DriverList == null && (f.DriverList = []);
      for (let p = 0; p < f.DriverList.length; p++)
        if (f.DriverList[p].DriverName == n) {
          let D = f.DriverList[p].DependFile.split("|"),
            m = !1;
          for (let g = 0; g < D.length; g++)
            if (D[g].endsWith(".ini") || D[g].endsWith(".INI")) {
              ((l = s + D[g]), (m = !0));
              break;
            }
          if (m) break;
        }
    }
    if (!fs.existsSync(l)) {
      ((e.code = -1), (e.message = "ini File Not Found!"), r.send(e));
      return;
    }
    let i = t.body;
    try {
      (fs.accessSync(l, fs.constants.F_OK),
        fs.writeFile(l, i.data, (c) => {
          r.send(e);
        }));
    } catch {
      ((e.code = -1), (e.message = "Write File Faild."), r.send(e));
    }
  }),
  router.post("/wosAddConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.proID,
      a = t.query.proVer,
      n = t.body,
      d = global.sdbPath + "/" + o + "/" + a + "/project/WosTransConfig.json";
    try {
      (fs.writeFileSync(d, ""), console.log("\u521B\u5EFA\u6210\u529F\uFF1A " + d));
    } catch (l) {
      (console.log("\u521B\u5EFA\u5931\u8D25\uFF1A " + d),
        console.log(l),
        (e.code = -1),
        (e.message = "WosTransConfig.json \u521B\u5EFA\u5931\u8D25\uFF01"),
        r.send(e));
      return;
    }
    let s = { Configs: n };
    (pubInter.writeJson(d, s), r.send(e));
  }),
  router.put("/wosEditConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.proID,
      a = t.query.proVer,
      n = t.body,
      d = global.sdbPath + "/" + o + "/" + a + "/project/WosTransConfig.json";
    if (!fs.existsSync(d)) {
      ((e.code = -1), (e.message = "WosTransConfig.json \u6587\u4EF6\u4E0D\u5B58\u5728!"), r.send(e));
      return;
    }
    try {
      (fs.writeFileSync(d, ""), console.log("\u7F16\u8F91\u6210\u529F\uFF1A " + d));
    } catch (l) {
      (console.log("\u7F16\u8F91\u5931\u8D25\uFF1A " + d),
        console.log(l),
        (e.code = -1),
        (e.message = "WosTransConfig.json \u7F16\u8F91\u5931\u8D25\uFF01"),
        r.send(e));
      return;
    }
    let s = { Configs: n };
    (pubInter.writeJson(d, s), r.send(e));
  }),
  router.delete("/wosDelConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.proID,
      a = t.query.proVer,
      n = t.body,
      d = global.sdbPath + "/" + o + "/" + a + "/project/WosTransConfig.json";
    if (!fs.existsSync(d)) {
      r.send(e);
      return;
    }
    fs.unlink(d, (s) => {
      (s && (console.error("\u5220\u9664\u5931\u8D25:", s), (e.message = "\u5220\u9664\u5931\u8D25\uFF0C" + s)),
        r.send(e));
    });
  }),
  router.get("/wosGetConfig", function (t, r) {
    let e = { code: 0, message: "OK", data: [] },
      o = t.query.proID,
      a = t.query.proVer,
      n = global.sdbPath + "/" + o + "/" + a + "/project/WosTransConfig.json";
    if (!fs.existsSync(n)) {
      r.send(e);
      return;
    }
    fs.readFile(n, "utf-8", (d, s) => {
      (s ? (e.data = JSON.parse(s)) : ((e.code = -1), (e.message = "Read WosTransConfig.json Faild. path:" + n)),
        r.send(e));
    });
  }),
  router.put("/editVariables", function (t, r) {
    let e = t.query.ProjectID,
      o = t.query.ProjectVersion,
      a = pubInter.EscapeAllData(t.body),
      n = [
        "tagGroupId",
        "tagName",
        "description",
        "deviceName",
        "regName",
        "regAddress",
        "regDataType",
        "tagDataType",
        "accessType",
        "collectTimeInterval",
        "dataConvertType",
        "maxRawValue",
        "minRawValue",
        "maxValue",
        "minValue",
        "nonLinearName",
        "dataConvertCoefficient",
        "dataConvertDeviation",
        "tagId",
        "dataCleaningType",
        "valueRangeType",
        "dataCleaningUpperLimit",
        "dataCleaningLowerLimit",
        "changeRate",
        "deadbandRate",
        "tagType",
        "deviceId",
        "channelDriver",
        "deviceSeries",
        "storEnable",
        "storMode",
        "storCycle",
        "uaTrans",
        "daTrans",
        "mqTrans",
        "mqInter",
        "spaceTimeName",
        "spaceTimeTagName",
      ],
      d = [];
    for (let u = 0; u < a.length; u++) {
      let f = a[u],
        p = { code: codeMessage.REQUEST_SUC.code, message: codeMessage.REQUEST_SUC.message, data: [] };
      if (!isParaComplete(n, f, r, !1)) return;
      let D = pubInter.joinPath(e, o, "") + "/VarGroupInfo.json",
        m = pubInter.readJson(D);
      if (m.Error) {
        ((p = codeMessage.VARGROUP_ADD_ERROR),
          (p.message = m.ErrorDesc),
          r.send(p),
          LogManagerObj.errorLog(RestfulManagerName, p.message));
        return;
      }
      ((f.tagGroup = getVarGroupName(m.data.TagGroupList, f.tagGroupId)), n.push("tagGroup"));
      let g = global.propertyPath + "/VarProperty.json";
      var s = pubInter.readJson(g);
      if (s.Error) {
        ((p = codeMessage.VAR_ADD_ERROR),
          (p.message = s.ErrorDesc),
          r.send(p),
          LogManagerObj.errorLog(RestfulManagerName, p.message));
        return;
      }
      var l = s.data.rows;
      for (let y = 0; y < l.length; y++) {
        let v = 0;
        for (v = 0; v < n.length; v++)
          if (l[y].key == pubInter.convertObjToUpperCase(n[v])) {
            if (l[y].valueType == "string") l[y].value = f[n[v]];
            else if (l[y].valueType == "number" && l[y].editor.type == "combobox") {
              var i = l[y].editor.options.valueField,
                c = l[y].editor.options.textField;
              let b = !1;
              for (let R = 0; R < l[y].editor.options.data.length; R++)
                if (l[y].editor.options.data[R][i] == f[n[v]]) {
                  ((l[y].value = l[y].editor.options.data[R][i]), (b = !0));
                  break;
                }
              if (!b && ["uaTrans", "daTrans", "mqTrans", "mqInter"].indexOf(n[v]) != -1) {
                ((p.code = -1), (p.message = n[v] + " value is wrong."), r.send(p));
                return;
              }
            } else l[y].valueType == "object" ? (l[y].value = JSON.parse(f[n[v]])) : (l[y].value = f[n[v]]);
            break;
          }
        v == n.length && console.log(l[y].key + ":" + l[y].name);
      }
      (l.push({ key: "TagID", value: f.tagId, valueType: "number" }), d.push(s.data));
    }
    restfulInter.ProcessAsy(
      "post",
      "/ProjectVar/editCollectTagPropertyMutiple?ProjectID=" + e + "&ProjectVersion=" + o,
      { VarInfos: JSON.stringify(d) },
      function (u) {
        isHttpSuccess(u, r) &&
          (u != "OK"
            ? ((objReturn = codeMessage.VAR_EDIT_ERROR),
              (objReturn.message = u),
              r.send(objReturn),
              LogManagerObj.errorLog(RestfulManagerName, objReturn.message))
            : ((codeMessage.REQUEST_SUC.data = []), r.send(codeMessage.REQUEST_SUC)));
      },
    );
  }),
  (module.exports = router));
