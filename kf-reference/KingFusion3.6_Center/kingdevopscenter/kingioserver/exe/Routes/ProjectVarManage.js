var fs = require("fs"),
  bodyParser = require("body-parser"),
  express = require("express"),
  router = express.Router();
let formidable = require("formidable");
var path = require("path");
let pathFunc = require("path");
var zipper = require("zip-local"),
  xml2js = require("xml2js"),
  strPlatFormType,
  CheckModuleClass = require("./CheckModule"),
  nanoid = require("nanoid"),
  KingConfigModule,
  os = require("os"),
  platform = os.platform(),
  drivernode,
  checknode;
let tenantManager = require("../lib/services/TenantManager");
((KingConfigModule = new CheckModuleClass()), (strPlatFormType = "Linux"));
const xss = require("xss");
var LogManager = require("./LogInterface"),
  VarLogManagerObj = new LogManager(),
  VarManagerName = "VarManager",
  varCheckClass = require("./ObjectCheckInterface"),
  varCheckObj = new varCheckClass();
const Json2csvParser = require("json2csv").Parser;
var iconv = require("iconv-lite"),
  publicClass = require("./PublicInterface"),
  pubInter = new publicClass(),
  kingConfigModuleClass = require("./KingConfigModule"),
  KingConfigModuleJs = new kingConfigModuleClass();
const {
  isMainThread,
  parentPort,
  workerData,
  threadId,
  MessageChannel,
  MessagePort,
  Worker,
} = require("worker_threads");
(router.use(bodyParser.json()), router.use(bodyParser.urlencoded({ extended: !0 })));
var PRODUCTKF36 = 1,
  PRODUCTKF40 = 2;
if (global.productType == PRODUCTKF36)
  var KVIO_TAG_TYPE_SYSTEM = 0,
    KVIO_TAG_TYPE_ACCOUNT = 1,
    KVIO_TAG_TYPE_USER = 2;
else
  var KVIO_TAG_TYPE_SYSTEM = 1,
    KVIO_TAG_TYPE_CHANNEL = 2,
    KVIO_TAG_TYPE_DEVICE = 3,
    KVIO_TAG_TYPE_USER = 4;
var pathSep;
platform == "linux" ? (pathSep = "/") : platform == "win32" ? (pathSep = "\\") : (pathSep = "/");
var objConfigErrMsg = KingConfigModule.Errcode_decode,
  nSchedule = 0;
function ReadJson(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function ReadJson");
  let e = {},
    o = pubInter.getFileName(r);
  if (fs.existsSync(r)) {
    let s = "";
    try {
      s = fs.readFileSync(r);
    } catch {
      return (
        (e.Error = !0),
        (e.ErrorDesc = "\u8BFB\u53D6" + o + "\u5931\u8D25"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave function ReadJson"),
        e
      );
    }
    try {
      ((e = JSON.parse(s)), (e.Error = !1));
    } catch (t) {
      return (
        (e.Error = !0),
        (e.ErrorDesc = t.message),
        console.log(t.message),
        VarLogManagerObj.traceLog(VarManagerName, "Leave function ReadJson"),
        e
      );
    }
  } else
    return (
      (e.Error = !0),
      (e.ErrorDesc = o + " \u4E0D\u5B58\u5728"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave function ReadJson"),
      e
    );
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function ReadJson"), e);
}
// modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
// Keep the stored identity, legacy editor settings and extension properties on both edit paths.
const protectedTagFields = new Set([
  "TagID", "TagNanoId", "TagExtID", "OldTagName", "Number", "StepSize", "NameStepSize",
  "RedunDeviceID", "__proto__", "constructor", "prototype",
]);

function sameTagDevice(previous, changes) {
  return previous.DeviceID == changes.DeviceID &&
    (!previous.ChannelDriver || previous.ChannelDriver === changes.ChannelDriver) &&
    (!previous.DeviceSeries || previous.DeviceSeries === changes.DeviceSeries);
}

function mergeEditedTag(previous, changes, device) {
  const sameDevice = sameTagDevice(previous, changes);
  for (const [key, value] of Object.entries(changes)) {
    if (value !== undefined && !protectedTagFields.has(key)) previous[key] = value;
  }
  if (!sameDevice) {
    previous.RedunDeviceID = Number(device.RedunDeviceID) || 0;
    for (const key of ["ChannelName", "DeviceSeriesType"]) {
      if (changes[key] === undefined) delete previous[key];
    }
    for (const key of ["DriverName", "SystemPlatform", "DriverVersion", "DeviceProvider", "OsType"]) {
      if (!Object.prototype.hasOwnProperty.call(previous, key)) continue;
      if (device[key] == null) delete previous[key];
      else previous[key] = device[key];
    }
  }
  if (!previous.TagNanoId) previous.TagNanoId = "io_" + nanoid(21);
}

// Older XML imports may include the register prefix in the first field.
// Do not reinterpret their address when the edit only changes unrelated properties.
async function resolveTextTagAddress(previous, changes, address, xmlPath) {
  const fields = String(previous.VarPlcInfo || "").split(";");
  const compatible = sameTagDevice(previous, changes) && previous.RegName === changes.RegName &&
    previous.RegDataType == changes.RegDataType && fields.length === 5 &&
    fields[3] === changes.RegName && /^\d+$/.test(fields[4]);
  const includesPrefix = compatible && fields[0] === previous.RegAddress;
  if (compatible && previous.RegAddress === changes.RegAddress &&
      (includesPrefix || fields[0] === address)) return previous.VarPlcInfo;
  const driver = new kingConfigModuleClass();
  driver.setXmlPath(xmlPath);
  const registerType = await driver.getRegType(changes.DeviceSeries, changes.RegName);
  if (!Number.isInteger(registerType) || registerType < 0) {
    throw new Error("驱动 XML 中找不到对应的寄存器类型");
  }
  return [includesPrefix ? changes.RegAddress : address, 0, 0, changes.RegName, registerType].join(";");
}
// end
function WriteJson(r, e) {
  // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
  if (path.basename(r) === "VarInfo.json" && Array.isArray(e.TagList) && e.Error === false) {
    e = { ...e };
    delete e.Error;
  }
  // end
  VarLogManagerObj.traceLog(VarManagerName, "Enter function WriteJson");
  let o = pubInter.getFileName(r),
    s = JSON.stringify(e, "", "	");
  try {
    fs.writeFileSync(r, s);
  } catch (t) {
    return (
      VarLogManagerObj.traceLog(VarManagerName, "Leave function WriteJson"),
      console.log(t.message),
      o + "\u5199\u5165\u5931\u8D25"
    );
  }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function WriteJson"), "OK");
}
function GetDataTypeString(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function GetDataTypeString");
  var e = "";
  switch (r) {
    case 1:
      e = "Bool";
      break;
    case 2:
      e = "Byte";
      break;
    case 4:
      e = "Short";
      break;
    case 8:
      e = "Ushort";
      break;
    case 16:
      e = "BCD";
      break;
    case 32:
      e = "Long";
      break;
    case 64:
      e = "LongBCD";
      break;
    case 128:
      e = "Float";
      break;
    case 256:
      e = "String";
      break;
    case 512:
      e = "Double";
      break;
    case 1024:
      e = "BLOB";
      break;
    case 2048:
      e = "Int64";
      break;
    case 4096:
      e = "Char";
      break;
    case 8192:
      e = "Ulong";
      break;
    case 16384:
      e = "Struct";
      break;
  }
  if (e == "") {
    let o = [],
      s = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048],
      t = [
        "Bool",
        "Byte",
        "Short",
        "Ushort",
        "BCD",
        "Long",
        "LongBCD",
        "Float",
        "String",
        "Double",
        "Blob",
        "Int64",
      ];
    for (let c = 0; c < s.length; c++) (r & s[c]) != 0 && o.push(t[c]);
    e = JSON.stringify(o);
  }
  return e;
}
function GetDataType2(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function GetDataType2");
  var e = 0;
  return (
    r == 1 ? (e = 1) : r == 128 ? (e = 3) : r == 512 ? (e = 4) : r == 256 || r == 4096 ? (e = 5) : (e = 2),
    e
  );
}
function GetAccessString(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function GetAccessString");
  var e = "";
  switch (r) {
    case 0:
      e = "\u53EA\u8BFB";
      break;
    case 1:
      e = "\u53EA\u5199";
      break;
    case 2:
      e = "\u8BFB\u5199";
      break;
    default:
      e = "\u53EA\u8BFB";
      break;
  }
  return e;
}
function GetConvertTypeString(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function nConvertType");
  let e = 0;
  switch (r) {
    case 0:
      e = "\u65E0";
      break;
    case 1:
      e = "\u7EBF\u6027\u8F6C\u6362";
      break;
    case 2:
      e = "\u5E73\u65B9\u6839\u8F6C\u6362";
      break;
    case 3:
      e = "\u5DEE\u503C\u7D2F\u8BA1";
      break;
    case 4:
      e = "\u76F4\u63A5\u7D2F\u8BA1";
      break;
    // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
    case 5:
      e = "非线性转换";
      break;
    // end
    default:
      e = "\u65E0";
      break;
  }
  return e;
}
function GetDataTypeNum(r) {
  return (
    VarLogManagerObj.traceLog(VarManagerName, "Enter function GetDataTypeNum"),
    r == "Bool"
      ? 1
      : r == "Char"
        ? 4096
        : r == "Byte"
          ? 2
          : r == "Short"
            ? 4
            : r == "Ushort"
              ? 8
              : r == "BCD"
                ? 16
                : r == "Long"
                  ? 32
                  : r == "ULong"
                    ? 8192
                    : r == "LongBCD"
                      ? 64
                      : r == "Int64"
                        ? 2048
                        : r == "Float"
                          ? 128
                          : r == "Double"
                            ? 512
                            : r == "String"
                              ? 256
                              : r == "Blob"
                                ? 1024
                                : 0
  );
}
function GetDataCleanTypeNum(r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function GetDataCleanTypeNum");
  let o = 0;
  return (
    r == "9" ? (o = Number(e)) : (o = Number(r)),
    VarLogManagerObj.traceLog(VarManagerName, "Leave function GetDataCleanTypeNum"),
    o
  );
}
function GetDataCleanTypeString(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function nDataCleanType");
  let e = {};
  switch (((e.DataCleaningType = ""), (e.ValueRangeType = ""), r)) {
    case 0:
      e.DataCleaningType = "\u65E0";
      break;
    case 1:
      ((e.DataCleaningType = "\u503C\u8303\u56F4"),
        (e.ValueRangeType =
          "\u5927\u4E8E\u7B49\u4E8E\u6700\u5C0F\u503C \u4E14 \u5C0F\u4E8E\u7B49\u4E8E\u6700\u5927\u503C"));
      break;
    case 2:
      ((e.DataCleaningType = "\u503C\u8303\u56F4"),
        (e.ValueRangeType = "\u5927\u4E8E\u6700\u5927\u503C \u6216 \u5C0F\u4E8E\u6700\u5C0F\u503C"));
      break;
    case 3:
      ((e.DataCleaningType = "\u503C\u8303\u56F4"),
        (e.ValueRangeType = "\u5927\u4E8E\u7B49\u4E8E\u6700\u5C0F\u503C"));
      break;
    // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
    case 4:
      e.DataCleaningType = "值范围";
      e.ValueRangeType = "小于等于最小值";
      break;
    case 5:
      e.DataCleaningType = "毛刺边界";
      break;
    // end
    case 6:
      e.DataCleaningType = "\u6B7B\u533A";
      break;
    case 7:
      ((e.DataCleaningType = "\u503C\u8303\u56F4"),
        (e.ValueRangeType = "\u5927\u4E8E\u7B49\u4E8E\u6700\u5927\u503C"));
      break;
    case 8:
      ((e.DataCleaningType = "\u503C\u8303\u56F4"),
        (e.ValueRangeType = "\u5C0F\u4E8E\u7B49\u4E8E\u6700\u5927\u503C"));
      break;
    default:
      e.DataCleaningType = "\u65E0";
      break;
  }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function nDataCleanType"), e);
}
function MakeVarID(r, e, o) {
  let s = "";
  (global.productType == PRODUCTKF36, (s = path.join(o, "VarInfo.json")));
  var t = {},
    c = 0;
  if (
    (platform == "win32" && global.productType == PRODUCTKF40 ? (c = 5001) : (c = 1), (t = ReadJson(s)), t.Error)
  )
    return (console.log(t.ErrorDesc), VarLogManagerObj.traceLog(VarManagerName, "Leave function MakeVarID"), -1);
  let i = c,
    g = t.TagList.filter(function (D) {
      return D.TagType == KVIO_TAG_TYPE_USER;
    }),
    a = g.length,
    n = t.TagList.length;
  a > 0 && g[a - 1].TagID != null && global.productType == PRODUCTKF40
    ? (i = g[a - 1].TagID + 1)
    : t.TagList.length > 0 && global.productType == PRODUCTKF36 && (i = t.TagList[n - 1].TagID + 1);
  let d = c,
    l = t.OPCVAR.filter(function (D) {
      return D.TagType == KVIO_TAG_TYPE_USER;
    });
  ((a = l.length),
    (n = t.OPCVAR.length),
    a > 0 && l[a - 1].TagID != null && global.productType == PRODUCTKF40
      ? (d = l[a - 1].TagID + 1)
      : t.OPCVAR.length > 0 && global.productType == PRODUCTKF36 && (d = t.OPCVAR[n - 1].TagID + 1));
  let v = c;
  return (
    (t.DAVAR = t.DAVAR || []),
    (v = t.DAVAR.length ? t.DAVAR[t.DAVAR.length - 1].TagID + 1 : c),
    (c = Math.max(i, d, v)),
    c
  );
}
function MakeVarID0(r, e, o) {
  let s = "";
  global.productType == PRODUCTKF36
    ? (s = global.sdbPath + "/" + e + "/" + o + "/project/VarInfo.json")
    : (s = global.sdbPath + "/" + r + "/VarInfo.json");
  var t = {},
    c = 0;
  if (
    (platform == "win32" && global.productType == PRODUCTKF40 ? (c = 5001) : (c = 1), (t = ReadJson(s)), t.Error)
  )
    return (console.log(t.ErrorDesc), VarLogManagerObj.traceLog(VarManagerName, "Leave function MakeVarID"), -1);
  let i = t.TagList.filter(function (n) {
      return n.TagType == KVIO_TAG_TYPE_USER;
    }),
    g = i.length,
    a = t.TagList.length;
  return g > 0 && i[g - 1].TagID != null && global.productType == PRODUCTKF40
    ? i[g - 1].TagID + 1
    : t.TagList.length > 0 && global.productType == PRODUCTKF36
      ? t.TagList[a - 1].TagID + 1
      : (VarLogManagerObj.traceLog(VarManagerName, "Leave function MakeVarID"), c);
}
function MakeVarID1(r, e, o) {
  let s = "";
  (global.productType == PRODUCTKF36, (s = path.join(o, "VarInfo.json")));
  var t = {},
    c = 0;
  if (
    (platform == "win32" && global.productType == PRODUCTKF40 ? (c = 5001) : (c = 1), (t = ReadJson(s)), t.Error)
  )
    return (console.log(t.ErrorDesc), -1);
  let i = t.OPCVAR.filter(function (n) {
      return n.TagType == KVIO_TAG_TYPE_USER;
    }),
    g = i.length,
    a = t.OPCVAR.length;
  return g > 0 && i[g - 1].TagID != null && global.productType == PRODUCTKF40
    ? i[g - 1].TagID + 1
    : t.OPCVAR.length > 0 && global.productType == PRODUCTKF36
      ? t.OPCVAR[a - 1].TagID + 1
      : c;
}
function MakeVarID2(r, e, o) {
  let s = "";
  (global.productType == PRODUCTKF36, (s = path.join(o, "VarInfo.json")));
  var t = {},
    c = 0;
  return (
    platform == "win32" && global.productType == PRODUCTKF40 ? (c = 5001) : (c = 1),
    (t = ReadJson(s)),
    t.Error
      ? (console.log(t.ErrorDesc), -1)
      : ((t.DAVAR = t.DAVAR || []), (c = t.DAVAR.length ? t.DAVAR[t.DAVAR.length - 1].TagID + 1 : c), c)
  );
}
function MakeVarGroupID(r, e) {
  let o = "";
  global.productType == PRODUCTKF36
    ? (o = pathFunc.join(r, "VarGroupInfo.json"))
    : (o = pathFunc.join(r, "/VarGroupInfo.json"));
  var s = {};
  if (((s = ReadJson(o)), e && (s = e), s.Error))
    return (
      console.log(s.ErrorDesc),
      VarLogManagerObj.traceLog(VarManagerName, "Leave function MakeVarGroupID"),
      -1
    );
  for (var t = s.TagGroupList, c = "", i = [0], g = t, a = {}, n = 0, d = 0, l = 0; d < t.length; )
    if (
      (g.length > 0 && g[n].TagGroupID != null && g[n].TagGroupID > l && (l = g[n].TagGroupID),
      g.length > 0 && g[n].TagObjectList != null)
    )
      (i.push(0), (a["lay" + (i.length - 1)] = g), (g = g[n].TagObjectList), (n = 0));
    else {
      for (; n >= g.length - 1 && i.length > 0; )
        (i.pop(), i.length > 0 && ((n = i[i.length - 1]), (g = a["lay" + i.length])));
      (n++, i.length > 0 && (i[i.length - 1] = n), JSON.stringify(g) == JSON.stringify(t) && d++);
    }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function MakeVarGroupID"), l + 1);
}
(router.post("/getVarProperty", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post getVarProperty");
  var o = ReadJson(global.propertyPath + "/VarProperty.json");
  (e.send(o), VarLogManagerObj.traceLog(VarManagerName, "Leave post getVarProperty"));
}),
  router.post("/getTagProperty", function (r, e) {
    VarLogManagerObj.traceLog(VarManagerName, "Enter post getTagProperty");
    const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
    r.query = pubInter.EscapeAllData(r.query);
    let t = r.query.ProjectID,
      c = pathFunc.join(s, t, "project"),
      i = r.query.TagGroup;
    if (global.productType == PRODUCTKF36) var g = pathFunc.join(c, "VarInfo.json");
    else var g = pathFunc.join(c, "VarInfo.json");
    var a = {},
      n = {};
    if (
      ((a = ReadJson(g)),
      a.Error == null &&
        ((n.Error = !0),
        (n.rows = []),
        (n.ErrorDesc = "ReadJson\u9519\u8BEF\uFF0C\u7F3A\u5C11Error\u5C5E\u6027"),
        VarLogManagerObj.errorLog(VarManagerName, n.ErrorDesc)),
      a.Error || a.TagList == null)
    )
      ((n.Error = !0),
        (n.rows = []),
        (n.ErrorDesc = a.ErrorDesc),
        VarLogManagerObj.errorLog(VarManagerName, n.ErrorDesc));
    else {
      if (((n.Error = !1), (n.ErrorDesc = ""), i == "\u53D8\u91CF" || i == "root")) n.rows = a.TagList;
      else {
        let p = pathFunc.join(c, "VarGroupInfo.json"),
          h = ReadJson(p);
        if (h.Error) ((n.Error = !0), (n.rows = []), (n.ErrorDesc = h.ErrorDesc));
        else {
          var d = [];
          (recursionGetVarInGroup(h.TagGroupList, i, d),
            (n.rows = a.TagList.filter(function (u) {
              if (
                d.find(function (T) {
                  return T.TagID == u.TagID;
                }) != null
              )
                return !0;
            })));
        }
      }
      for (var l = 0; l < n.rows.length; l++) {
        var v = n.rows[l].TagDataType;
        ((n.rows[l].TagDataType = GetDataTypeString(v)),
          (v = n.rows[l].RegDataType),
          (n.rows[l].RegDataType = GetDataTypeString(v)));
        let p = n.rows[l].AccessType;
        if (
          ((n.rows[l].AccessType = GetAccessString(p)), n.rows[l].RegName != null && n.rows[l].RegAddress != null)
        ) {
          var D = n.rows[l].RegName,
            f = n.rows[l].RegAddress;
          (typeof D != "string" && (D = D.toString()),
            typeof f != "string" && (f = f.toString()),
            (n.rows[l].RegAddress = f.substr(D.length)));
        }
        let h = n.rows[l].DataConvertType;
        n.rows[l].DataConvertType = GetConvertTypeString(h);
        let u = 0,
          I = "";
        ((u = n.rows[l].DataCleaningType),
          (I = GetDataCleanTypeString(u)),
          (n.rows[l].DataCleaningType = I.DataCleaningType),
          (n.rows[l].ValueRangeType = I.ValueRangeType));
      }
    }
    ((n.total = n.rows.length),
      e.send(JSON.stringify(n)),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post getTagProperty"));
  }));
function recursionGetVarInGroup(r, e, o) {
  for (let s = 0; s < r.length; s++)
    if (r[s].TagGroupName == e)
      for (let t = 0; t < r[s].TagObjectList.length; t++)
        r[s].TagObjectList[t].TagID
          ? o.push(r[s].TagObjectList[t])
          : r[s].TagObjectList[t].TagObjectList.length > 0 &&
            recursionGetVarInGroup(r[s].TagObjectList, r[s].TagObjectList[t].TagGroupName, o);
    else r[s].TagObjectList && recursionGetVarInGroup(r[s].TagObjectList, e, o);
}
router.post("/getTagGroupList", function (r, e) {
  (VarLogManagerObj.traceLog(VarManagerName, "Enter post getTagGroupList"),
    (r.query = pubInter.EscapeAllData(r.query)));
  let o = r.query.ProjectID,
    s = r.query.ProjectVersion,
    t = r.query.ProjectName;
  if (global.productType == PRODUCTKF36) var c = global.sdbPath + "/" + o + "/" + s + "/project/VarGroupInfo.json";
  else var c = global.sdbPath + "/" + t + "/VarGroupInfo.json";
  let i = ReadJson(c);
  if (i.Error) {
    (e.send("\u8BFB\u53D6" + c + "\u9519\u8BEF\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + i.ErrorDesc),
      VarLogManagerObj.errorLog(
        VarManagerName,
        "\u8BFB\u53D6" + c + "\u9519\u8BEF\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + i.ErrorDesc,
      ));
    return;
  }
  if ((delete i.Error, ReadJson(global.propertyPath + "/CollectProjectTree.json").Error)) {
    (e.send(
      "\u8BFB\u53D6" +
        global.propertyPath +
        "/CollectProjectTree.json\u9519\u8BEF\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
        i.ErrorDesc,
    ),
      VarLogManagerObj.traceLog(
        VarManagerName,
        "\u8BFB\u53D6" +
          global.propertyPath +
          "/CollectProjectTree.json\u9519\u8BEF\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
          i.ErrorDesc,
      ));
    return;
  }
  var a = new Array();
  (a.push({ id: 0, text: "root", iconCls: "icon-unit-var", children: [] }),
    getTagGroup(a[0].children, i.TagGroupList, !0),
    e.send(JSON.stringify(a)),
    VarLogManagerObj.traceLog(VarManagerName, "Leave post getTagGroupList"));
});
function getTagGroup(r, e, o) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function getTagGroup");
  let s = 0;
  for (let t = 0; t < e.length; t++)
    if (e[t].TagGroupID) {
      s == 0 && r.children == null && !o && (r.children = []);
      let c = {};
      ((c.id = s + 1),
        (c.text = e[t].TagGroupName),
        (c.iconCls = "icon-unit-var"),
        o
          ? (r.push(c), getTagGroup(r[s], e[t].TagObjectList))
          : (r.children.push(c), getTagGroup(r.children[s], e[t].TagObjectList)),
        s++);
    }
  VarLogManagerObj.traceLog(VarManagerName, "Leave function getTagGroup");
}
router.post("/moveVarToGroup", function (r, e) {
  (VarLogManagerObj.traceLog(VarManagerName, "Enter post moveVarToGroup"),
    (r.query = pubInter.EscapeAllData(r.query)));
  let o = r.query.ProjectID,
    s = r.query.ProjectVersion,
    t = r.query.desVarGroup,
    c = r.query.ProjectName;
  if (global.productType == PRODUCTKF36)
    var i = global.sdbPath + "/" + o + "/" + s + "/project/VarInfo.json",
      g = global.sdbPath + "/" + o + "/" + s + "/project/VarGroupInfo.json";
  else
    var i = global.sdbPath + "/" + c + "/VarInfo.json",
      g = global.sdbPath + "/" + c + "/VarGroupInfo.json";
  let a = pubInter.EscapeAllData(r.body.data);
  var n = ReadJson(i);
  if (n.Error) {
    (e.send("\u8BFB\u53D6" + i + "\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + n.ErrorDesc),
      VarLogManagerObj.errorLog(
        VarManagerName,
        "moveVarToGroup:\u8BFB\u53D6" + i + "\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + n.ErrorDesc,
      ));
    return;
  }
  var d = ReadJson(g);
  if (d.Error) {
    (e.send("\u8BFB\u53D6" + g + "\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + d.ErrorDesc),
      VarLogManagerObj.errorLog(
        VarManagerName,
        "moveVarToGroup:\u8BFB\u53D6" + g + "\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + d.ErrorDesc,
      ));
    return;
  }
  for (let f = 0; f < a.length; f++)
    if (a[f].TagGroup != t) {
      for (let p = 0; p < n.TagList.length; p++)
        if (n.TagList[p].TagID == a[f].TagID) {
          n.TagList[p].TagGroup = t;
          break;
        }
      if (a[f].TagGroup != "\u53D8\u91CF" && a[f].TagGroup != "root") {
        var l = deleteVarInGroup(d.TagGroupList, a[f].TagName, a[f].TagID);
        if (l != "OK") {
          (e.send(
            "\u5728VarGroupInfo.json\u4E2D\u5220\u9664\u53D8\u91CF" +
              a[f].TagName +
              "\u5931\u8D25\uFF0C\u539F\u56E0\uFF1A" +
              l,
          ),
            VarLogManagerObj.traceLog(VarManagerName, "Leave post moveVarToGroup"));
          return;
        }
      }
      if (t != "\u53D8\u91CF" && t != "root") {
        var v = recursionVarAdd(d.TagGroupList, t, a[f].TagID, a[f].TagName);
        if (v != "OK") {
          (e.send("\u8BE5\u53D8\u91CF\u7EC4(" + t + ")\u4E0D\u5B58\u5728"),
            VarLogManagerObj.traceLog(VarManagerName, "Leave post moveVarToGroup"));
          return;
        }
      }
    }
  let D = WriteJson(i, n);
  if (D != "OK") {
    (e.send(D), VarLogManagerObj.traceLog(VarManagerName, "Leave post moveVarToGroup"));
    return;
  }
  if (((D = WriteJson(g, d)), D != "OK")) {
    (e.send(D), VarLogManagerObj.traceLog(VarManagerName, "Leave post moveVarToGroup"));
    return;
  }
  (VarLogManagerObj.traceLog(VarManagerName, "Leave post moveVarToGroup"), e.send("OK"));
});
function GetNumberInChar(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function GetNumberInChar");
  var e = /[\u4E00-\u9FA5A-Za-z0_]+/;
  let o = e.exec(r);
  var s = o[0].length,
    t = r.length;
  let c = Number(r.substr(s, t - s));
  var i = {};
  return (
    (i.nNum = c),
    (i.strOutput = o[0]),
    VarLogManagerObj.traceLog(VarManagerName, "Leave function GetNumberInChar"),
    i
  );
}
function GetVarJsonInfo(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function GetVarJsonInfo");
  let e = [];
  typeof r == "string" ? (e = JSON.parse(r).rows) : (e = r);
  var o = {};
  for (let s = 0; s < e.length; s++) {
    let t = e[s].value;
    if (e[s].editor && e[s].editor.type && e[s].editor.type == "combobox") {
      if (e[s].editor.options.data) {
        let c = e[s].editor.options.data;
        for (let i = 0; i < c.length; i++) {
          let g = e[s].editor.options.data[i];
          if (g.id != g.text && g.text == e[s].value) {
            t = g.id;
            break;
          }
        }
      }
    } else if (e[s].key == "ValueRangeType") continue;
    if (
      e[s].key == "TagName" ||
      e[s].key == "Description" ||
      e[s].key == "DeviceName" ||
      e[s].key == "TagGroup" ||
      e[s].key == "RegName" ||
      e[s].key == "RegAddress" ||
      e[s].key == "NonLinearName" ||
      e[s].key == "OldTagName" ||
      e[s].key == "Unit" ||
      e[s].key == "SpaceTimeName" ||
      e[s].key == "SpaceTimeTagName"
    )
      o[e[s].key] = e[s].value;
    else {
      let c = Number(t);
      if (e[s].key == "DataCleaningType") {
        let i = e.find(function (g) {
          return g.key == "ValueRangeType";
        });
        o[e[s].key] = GetDataCleanTypeNum(t, i.value);
      } else isNaN(c) ? (o[e[s].key] = 0) : (o[e[s].key] = c);
    }
  }
  return (
    (o.TagType = KVIO_TAG_TYPE_USER),
    global.productType == PRODUCTKF40 && ((o.CollectOffect = 0), (o.TimeZoneBias = 0), (o.TimeAdjustment = 0)),
    VarLogManagerObj.traceLog(VarManagerName, "Leave function GetVarJsonInfo"),
    o
  );
}
let gloab_dn2info = {};
// modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
function getOneDevInfo(r, e, o, s, deviceCache = gloab_dn2info) {
// end
  let t = {};
  ((t.ErrMsg = ""), (t.DeviceInfo = {}));
  // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
  let c = deviceCache[e + s];
  // end
  if (c) return ((t.DeviceInfo = c), t);
  if (global.productType == PRODUCTKF36) var i = path.join(o, "DeviceInfo.json");
  else var i = path.join(o, "DeviceInfo.json");
  let g = ReadJson(i);
  if (g.Error)
    return (
      (t.ErrMsg = i + ": " + g.ErrorDesc),
      VarLogManagerObj.traceLog(VarManagerName, "Leave function getOneDevInfo"),
      t
    );
  if (g.DeviceList == null)
    return (
      (t.ErrMsg = i + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11DeviceList"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave function getOneDevInfo"),
      t
    );
  let a = g.DeviceList.filter(function (n) {
    return (VarLogManagerObj.traceLog(VarManagerName, "Leave function getOneDevInfo"), n.DeviceName == s);
  });
  return a.length == 0
    ? ((t.ErrMsg = "\u8BE5\u53D8\u91CF\u6240\u5C5E\u7684\u8BBE\u5907(" + s + ")\u4E0D\u5B58\u5728"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave function getOneDevInfo"),
      t)
    : a.length > 1
      ? ((t.ErrMsg = "\u8BE5\u53D8\u91CF\u6240\u5C5E\u7684\u8BBE\u5907(" + s + ")\u6709\u4E0D\u6B62\u4E00\u4E2A"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave function getOneDevInfo"),
        t)
      : ((t.DeviceInfo = a[0]),
        VarLogManagerObj.traceLog(VarManagerName, "Leave function getOneDevInfo"),
        // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
        (deviceCache[e + s] = t.DeviceInfo),
        // end
        t);
}
function getTagGroupPath(r, e) {
  const o = [];
  if (e == "root") return e;
  function s(c) {
    if ((o.push(c.TagGroupName), c.TagGroupName === e)) return !0;
    if (c.TagObjectList) {
      for (const i of c.TagObjectList) if (s(i)) return !0;
    }
    return (o.pop(), !1);
  }
  for (let c = 0; c < r.TagGroupList.length; c++) s(r.TagGroupList[c]);
  var t = o.join(".");
  return t.length > 0 ? t : "root";
}
function getGroupLocation(r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function getGroupLocation");
  for (var o = "", s = [0], t = r, c = {}, i = 0, g = 0; g < r.length; )
    if ((t.length > 0 && (o = t[i].TagGroupName), o == e)) {
      s[s.length - 1] = i;
      break;
    } else if (t.length > 0 && t[i].TagObjectList != null)
      (s.push(0), (c["lay" + (s.length - 1)] = t), (t = t[i].TagObjectList), (i = 0));
    else {
      for (; i >= t.length - 1 && s.length > 0; )
        (s.pop(), s.length > 0 && ((i = s[s.length - 1]), (t = c["lay" + s.length])));
      (i++, s.length > 0 && (s[s.length - 1] = i), JSON.stringify(t) == JSON.stringify(r) && g++);
    }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function getGroupLocation"), s);
}
(router.post("/getRegisterNames", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post getRegisterNames");
  const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
  r.query = pubInter.EscapeAllData(r.query);
  let t = r.query.ProjectID;
  var c = path.join(s, t, "project");
  let i = r.query.ProjectVersion,
    g = r.query.ProjectName,
    a = r.query.DeviceName;
  var n = getOneDevInfo(g, t, c, a);
  if (n.ErrMsg != "") {
    (e.send({ Error: !0, ErrorDesc: n.ErrMsg, data: [] }),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post getRegisterNames"));
    return;
  }
  var d = [];
  let l = n.DeviceInfo.DriverName;
  var v = n.DeviceInfo.DriverSeries;
  let D = "";
  for (let I = 0; I < v.length; I++) {
    let T = v[I];
    T == "(" ? (D += "LB") : T == ")" ? (D += "RB") : (D += T);
  }
  let f = "";
  (global.productType == PRODUCTKF36, (f = pathFunc.join(c, "Driver/" + l + ".xml")));
  let p = l + ".xml";
  if (!fs.existsSync(f)) {
    (e.send({ Error: !0, ErrorDesc: f + " \u9A71\u52A8\u6587\u4EF6\u4E0D\u5B58\u5728", data: [] }),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post getRegisterNames"));
    return;
  }
  let h = fs.readFileSync(f, "utf-8");
  var u = xml2js.parseString(h, { explicitArray: !1 }, function (I, T) {
    if (
      (I && (console(I.message), e.send({ Error: !0, ErrorDesc: I.message, data: [] })), typeof T.XML == "object")
    ) {
      for (x in T.XML[l])
        if (typeof T.XML[l][x] == "object") {
          p = "XML";
          break;
        }
    }
    for (x in T[p][l])
      if (typeof T[p][l][x] == "object" && x == D) {
        let b = "";
        for (var m in T[p][l][x].RegisterInfo) {
          let y = {};
          (m.indexOf("XmlNumNode") == 0 ? (y.id = m.substr(10, m.length)) : (y.id = m),
            (y.text = y.id),
            d.push(y));
        }
      }
    (VarLogManagerObj.traceLog(VarManagerName, "Async Leave post getRegisterNames"),
      e.send({ Error: !1, ErrorDesc: "", data: d }));
  });
  VarLogManagerObj.traceLog(VarManagerName, "Leave post getRegisterNames");
}),
  router.post("/getRegisterNamesFromDriver", function (r, e) {
    VarLogManagerObj.traceLog(VarManagerName, "Enter post getRegisterNamesFromDriver");
    var o = r.body,
      s = [];
    let t = o.DriverName;
    var c = o.DeviceSeries;
    let i = "";
    for (let l = 0; l < c.length; l++) {
      let v = c[l];
      v == "(" ? (i += "LB") : v == ")" ? (i += "RB") : (i += v);
    }
    let g = "";
    g =
      "./Driver/" +
      o.SysPlatform +
      "/" +
      o.OsType +
      "/" +
      o.DriverCompany +
      "/" +
      t +
      "/" +
      o.DriverVersion +
      "/" +
      t +
      ".xml";
    let a = t + ".xml";
    if (!fs.existsSync(g)) {
      (e.send({ Error: !0, ErrorDesc: g + " \u9A71\u52A8\u6587\u4EF6\u4E0D\u5B58\u5728", data: [] }),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post getRegisterNamesFromDriver"));
      return;
    }
    let n = fs.readFileSync(g, "utf-8");
    var d = xml2js.parseString(n, { explicitArray: !1 }, function (l, v) {
      if (
        (l && (console(l.message), e.send({ Error: !0, ErrorDesc: l.message, data: [] })),
        typeof v.XML == "object")
      ) {
        for (x in v.XML[t])
          if (typeof v.XML[t][x] == "object") {
            a = "XML";
            break;
          }
      }
      for (x in v[a][t])
        if (typeof v[a][t][x] == "object" && x == i) {
          let f = "";
          for (var D in v[a][t][x].RegisterInfo) {
            let p = {};
            (D.indexOf("XmlNumNode") == 0 ? (p.id = D.substr(10, D.length)) : (p.id = D),
              (p.text = p.id),
              s.push(p));
          }
        }
      (VarLogManagerObj.traceLog(VarManagerName, "Async Leave post getRegisterNamesFromDriver"),
        e.send({ Error: !1, ErrorDesc: "", data: s }));
    });
    VarLogManagerObj.traceLog(VarManagerName, "Leave post getRegisterNamesFromDriver");
  }),
  router.post("/getDataTypeByRegName", function (r, e) {
    VarLogManagerObj.traceLog(VarManagerName, "Enter post getDataTypeByRegName");
    const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
    r.query = pubInter.EscapeAllData(r.query);
    let t = r.query.ProjectID;
    var c = path.join(s, t, "project");
    let i = r.query.DeviceName,
      g = r.query.RegName,
      a = r.query.ProjectName;
    var n = /^\d+(\.\d+)?$/;
    n.test(g[0]) && (g = "XmlNumNode" + g);
    var d = { Error: !1, ErrorDesc: "", data: [] },
      l = getOneDevInfo(a, t, c, i);
    if (l.ErrMsg != "") {
      ((d.Error = !0),
        (d.ErrorDesc = l.ErrMsg),
        e.send(d),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post getDataTypeByRegName"));
      return;
    }
    let v = l.DeviceInfo.DriverName;
    var D = l.DeviceInfo.DriverSeries;
    let f = "";
    for (let T = 0; T < D.length; T++) {
      let m = D[T];
      m == "(" ? (f += "LB") : m == ")" ? (f += "RB") : (f += m);
    }
    let p = "";
    (global.productType == PRODUCTKF36, (p = pathFunc.join(c, "Driver/" + v + ".xml")));
    let h = v + ".xml";
    if (!fs.existsSync(p)) {
      ((d.Error = !0),
        (d.ErrorDesc = p + " \u9A71\u52A8\u6587\u4EF6\u4E0D\u5B58\u5728"),
        e.send(d),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post getDataTypeByRegName"));
      return;
    }
    let u = fs.readFileSync(p, "utf-8");
    var I = [];
    (xml2js.parseString(u, { explicitArray: !1 }, function (T, m) {
      if (
        (T && (console(T.message), (d.Error = !0), (d.ErrorDesc = T.message), e.send(d)), typeof m.XML == "object")
      ) {
        for (x in m.XML[v])
          if (typeof m.XML[v][x] == "object") {
            h = "XML";
            break;
          }
      }
      for (x in m[h][v])
        if (typeof m[h][v][x] == "object" && x == f) {
          let y = "";
          for (var b in m[h][v][x].RegisterInfo)
            if (b == g) {
              let G = m[h][v][x].RegisterInfo[b].DataType,
                V = GetDataTypeString(Number(G));
              if (V.charAt(0) == "[") {
                let C = JSON.parse(V);
                for (let w = 0; w < C.length; w++) {
                  let M = {};
                  ((M.id = GetDataTypeNum(C[w])), (M.text = C[w]), I.push(M));
                }
              } else I.push({ id: Number(G), text: V });
              break;
            }
        }
      (VarLogManagerObj.traceLog(VarManagerName, "Async Leave post getDataTypeByRegName"),
        (d.data = I),
        e.send(d));
    }),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post getDataTypeByRegName"));
  }),
  router.post("/getDataTypeByRegNameFromDriver", function (r, e) {
    VarLogManagerObj.traceLog(VarManagerName, "Enter post getDataTypeByRegNameFromDriver");
    var o = { Error: !1, ErrorDesc: "", data: [] },
      s = r.body;
    let t = s.RegName;
    var c = /^\d+(\.\d+)?$/;
    c.test(t[0]) && (t = "XmlNumNode" + t);
    let i = s.DriverName;
    var g = s.DeviceSeries;
    let a = "";
    a =
      "./Driver/" +
      s.SysPlatform +
      "/" +
      s.OsType +
      "/" +
      s.DriverCompany +
      "/" +
      i +
      "/" +
      s.DriverVersion +
      "/" +
      i +
      ".xml";
    let n = i + ".xml";
    if (!fs.existsSync(a)) {
      ((o.Error = !0),
        (o.ErrorDesc = a + " \u9A71\u52A8\u6587\u4EF6\u4E0D\u5B58\u5728"),
        e.send(o),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post getDataTypeByRegNameFromDriver"));
      return;
    }
    let d = fs.readFileSync(a, "utf-8");
    var l = [];
    (xml2js.parseString(d, { explicitArray: !1 }, function (v, D) {
      if (
        (v && (console(v.message), (o.Error = !0), (o.ErrorDesc = v.message), e.send(o)), typeof D.XML == "object")
      ) {
        for (x in D.XML[i])
          if (typeof D.XML[i][x] == "object") {
            n = "XML";
            break;
          }
      }
      for (x in D[n][i])
        if (typeof D[n][i][x] == "object" && x == g) {
          let p = "";
          for (var f in D[n][i][x].RegisterInfo)
            if (f == t) {
              let h = D[n][i][x].RegisterInfo[f].DataType,
                u = GetDataTypeString(Number(h));
              if (u.charAt(0) == "[") {
                let I = JSON.parse(u);
                for (let T = 0; T < I.length; T++) {
                  let m = {};
                  ((m.id = GetDataTypeNum(I[T])), (m.text = I[T]), l.push(m));
                }
              } else l.push({ id: Number(h), text: u });
              break;
            }
        }
      (VarLogManagerObj.traceLog(VarManagerName, "Async Leave post getDataTypeByRegNameFromDriver"),
        (o.data = l),
        e.send(o));
    }),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post getDataTypeByRegNameFromDriver"));
  }));
var nAddTagCount = 0;
router.post("/submitCollectTagPropertyMultiple", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post submitCollectTagProperty");
  let o = { code: 0, message: "OK", data: [] };
  r.query = pubInter.EscapeAllData(r.query);
  let s = r.query.ProjectID,
    t = r.query.ProjectVersion,
    c = r.query.ProjectName,
    i = pubInter.EscapeAllData(r.body),
    g = [];
  for (let d = 0; d < i.length; d++) {
    let l = i[d];
    if (
      (l.RegDataType == 1 ||
        l.RegDataType == 256 ||
        l.RegDataType == 1024 ||
        l.TagDataType == 1 ||
        l.TagDataType == 256 ||
        l.TagDataType == 1024) &&
      l.TagDataType != l.RegDataType
    ) {
      ((o.code = -1),
        (o.message =
          "\u8F6C\u6362\u6570\u636E\u7C7B\u578B\u4E0E\u5BC4\u5B58\u5668\u6570\u636E\u7C7B\u578B\u4E0D\u5339\u914D"),
        e.send(o));
      return;
    }
    let v = getOneDevInfo(c, s, t, l.DeviceName);
    if (v.ErrMsg != "") {
      ((o.code = -1), (o.message = v.ErrMsg), e.send(o), VarLogManagerObj.errorLog(VarManagerName, v.ErrMsg));
      return;
    }
    let D = v.DeviceInfo.DriverName;
    if (v.DeviceInfo.DriverSeries) var a = v.DeviceInfo.DriverSeries;
    else if (v.DeviceInfo.DeviceSeries) var a = v.DeviceInfo.DeviceSeries;
    var n = v.DeviceInfo.DriverVersion;
    ((l.DeviceID = v.DeviceInfo.DeviceID),
      (l.ChannelDriver = v.DeviceInfo.DriverName),
      global.productType == PRODUCTKF40 &&
        (v.DeviceInfo.LinkName == "COM"
          ? (l.ChannelName = v.DeviceInfo.SerialName)
          : (l.ChannelName = v.DeviceInfo.LinkIP),
        (l.DeviceSeriesType = v.DeviceInfo.DriverSeriesType)),
      (l.DeviceSeries = a),
      v.DeviceInfo.RedunDeviceID == ""
        ? (l.RedunDeviceID = 0)
        : (l.RedunDeviceID = Number(v.DeviceInfo.RedunDeviceID)),
      (l.DataCleaningType = 0),
      (l.TagNanoId = "io_" + nanoid(21)));
    let f = "",
      p = "";
    if (
      (global.productType == PRODUCTKF36
        ? (f = global.sdbPath + "/" + s + "/" + t + "/project/Driver/" + D + ".xml")
        : (f = global.sdbPath + "/" + c + "/Driver/" + D + ".xml"),
      (p =
        "./Driver/" +
        v.DeviceInfo.SystemPlatform +
        "/" +
        v.DeviceInfo.OsType +
        "/" +
        v.DeviceInfo.DeviceProvider +
        "/" +
        D +
        "/" +
        n +
        "/" +
        D +
        ".xml"),
      !fs.existsSync(f))
    ) {
      ((o.code = -1),
        (o.message = f + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
        e.send(o),
        VarLogManagerObj.errorLog(VarManagerName, f + "\u6587\u4EF6\u4E0D\u5B58\u5728"));
      return;
    }
    if (!fs.existsSync(p)) {
      ((o.code = -1),
        (o.message = p + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
        e.send(o),
        VarLogManagerObj.errorLog(VarManagerName, p + "\u6587\u4EF6\u4E0D\u5B58\u5728"));
      return;
    }
    g.push(p);
  }
  (addTags(r, e, i, g), VarLogManagerObj.traceLog(VarManagerName, "Leave post submitCollectTagProperty"));
});
async function addTags(r, e, o, s) {
  let t = { code: 0, message: "OK", data: [] },
    c = r.query.ProjectID,
    i = r.query.ProjectVersion,
    g = r.query.ProjectName;
  var a = new Date().getTime();
  let n,
    d,
    l = "";
  if (
    (global.productType == PRODUCTKF36
      ? (l = global.sdbPath + "/" + c + "/" + i + "/project/VarInfo.json")
      : (l = global.sdbPath + "/" + g + "/VarInfo.json"),
    (n = ReadJson(l)),
    n.Error)
  ) {
    ((t.code = -1),
      (t.message = strDevJsonPath + ":" + n.ErrorDesc),
      e.send(t),
      VarLogManagerObj.errorLog(VarManagerName, strDevJsonPath + ":" + n.ErrorDesc));
    return;
  } else if (n.TagList == null) {
    ((t.code = -1),
      (t.message = strDevJsonPath + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF, \u7F3A\u5C11TagList"),
      e.send(t),
      VarLogManagerObj.errorLog(
        VarManagerName,
        strDevJsonPath + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF,\u7F3A\u5C11TagList",
      ));
    return;
  }
  let v = "";
  if (
    (global.productType == PRODUCTKF36
      ? (v = global.sdbPath + "/" + c + "/" + i + "/project/VarGroupInfo.json")
      : (v = global.sdbPath + "/" + g + "/VarGroupInfo.json"),
    (d = ReadJson(v)),
    d.Error)
  ) {
    ((t.code = -1),
      (t.message = v + ":" + d.ErrorDesc),
      e.send(t),
      VarLogManagerObj.errorLog(VarManagerName, v + ":" + d.ErrorDesc));
    return;
  } else if (d.TagGroupList == null) {
    ((t.code = -1),
      (t.message = v + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF, \u7F3A\u5C11TagGroupList"),
      e.send(t),
      VarLogManagerObj.errorLog(
        VarManagerName,
        v + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF, \u7F3A\u5C11TagGroupList",
      ));
    return;
  }
  let D = MakeVarID(g, c, i),
    f = [],
    p = "",
    h = [];
  for (let N = 0; N < o.length; N++) {
    let O = o[N].TagName;
    h.indexOf(O) != -1
      ? (p += "\u8BE5\u53D8\u91CF(" + O + ")\u5728\u8BE5\u6279\u6B21\u53C2\u6570\u4E2D\u91CD\u590D; ")
      : h.push(O);
    var u = n.TagList.find(function (F) {
      return F.TagName == O;
    });
    u != null && (p += "\u8BE5\u53D8\u91CF(" + O + ")\u5DF2\u7ECF\u5B58\u5728; ");
  }
  if (p) {
    ((t.code = -1), (t.message = p), e.send(t));
    return;
  }
  console.time("\u8017\u65F6\u7EDF\u8BA1");
  for (let N = 0; N < o.length; N++) {
    KingConfigModuleJs.setXmlPath(s[N]);
    let O = o[N];
    var I = {};
    ((I.nAccessMode = O.AccessType),
      (I.nDataType = O.RegDataType),
      (I.reserved = new Array()),
      (I.reserved[0] = 0),
      (I.reserved[1] = 0));
    var T = {},
      m = {};
    let F = GetNumberInChar(O.TagName);
    var b = F.nNum;
    let B = F.strOutput;
    var y = [0, 0, 0];
    let $ = !1,
      X = 0;
    var G = O.RegAddress;
    if (isNumAndPoint(G)) {
      $ = !0;
      let _ = 0,
        Y = 0;
      for (; Y != -1; ) {
        Y = G.indexOf(".", _);
        let R = 0;
        Y == -1 ? (R = G.length) : (R = Y);
        let W = G.substr(_, R - _);
        if (((y[X] = Number(W)), X++, X >= 3)) break;
        _ = Y + 1;
      }
    }
    var V = 1,
      C = 1,
      w = 1;
    if (D <= 0) {
      ((t.code = -1),
        (t.message = "\u751F\u6210\u53D8\u91CFID\u5931\u8D25"),
        e.send(t),
        VarLogManagerObj.errorLog(VarManagerName, "\u751F\u6210\u53D8\u91CFID\u5931\u8D25"));
      return;
    }
    var M = 0;
    for (let _ = 0; _ < V; _++) {
      let Y = -1e3,
        R = JSON.parse(JSON.stringify(O));
      ((R.TagID = D), global.productType == PRODUCTKF40 && (R.TagExtID = D), D++);
      let W = R.TagName;
      if ((_ > 0 && ((b += w), b >= 0 ? (W = B + b) : (W = B + "_" + -b)), (R.TagName = W), $)) {
        let S = y[X - 1] + _ * C;
        X == 1 ? (G = S) : X == 2 ? (G = y[0] + "." + S) : (G = y[0] + "." + y[1] + "." + S);
      }
      ((G + "").indexOf(R.RegName) == 0
        ? (R.RegAddress = G)
        : (R.RegAddress = R.RegName + (R.ChannelDriver == "CodeSys_Link" ? "." : "") + G),
        (I.szRegister = R.RegAddress),
        (I.szDevName = R.DeviceName),
        (T = {
          wVarID: { value: 0 },
          wVarType: { value: 0 },
          szVarName: { value: "" },
          nDeviceIndex: { value: 0 },
          nUnitNo: { value: 0 },
          pDevAddr: { nDevAddr: 0, sDevAddr: "" },
          pszRegName: { value: "" },
          nRegType: { value: 0 },
          nSubType: { value: 0 },
          nSubType1: { value: 0 },
          nSubType2: { value: 0 },
          nNo: { value: 0 },
          nDataType: { value: 0 },
          nAccessMode: { value: 0 },
          pComThread: { value: "" },
          nTimerCount: { value: 0 },
          nFrequency: { value: 0 },
          maxRaw: { value: "" },
          minRaw: { value: "" },
          bConvertion: { value: 0 },
          isBad: { value: 0 },
          isUnvalid: { value: 0 },
        }),
        (m = {}));
      let H = getOneDevInfo(g, c, i, O.DeviceName),
        L = O.DriverName,
        P = H.DeviceInfo.isConfig,
        k = "";
      for (let S = 0; S < O.DeviceSeries.length; S++) {
        let U = O.DeviceSeries[S];
        U == "(" ? (k += "LB") : U == ")" ? (k += "RB") : (k += U);
      }
      if (P === !1) {
        let S = await KingConfigModuleJs.getRegType(k, R.RegName);
        if (S < 0) {
          ((t.code = -1),
            (t.message =
              "\u8BE5\u9A71\u52A8xml\u6587\u4EF6\u683C\u5F0F\u6216\u5185\u5BB9\u6709\u9519\u8BEF, \u9519\u8BEF\u7801:" +
              S),
            e.send(t));
          return;
        }
        R.VarPlcInfo = G + ";0;0;" + R.RegName + ";" + S;
      } else {
        let S = { value: 0 },
          U = KingConfigModule.LoadXmlFile(S, s[N], L, k);
        if (!U) {
          e.send(
            "\u52A0\u8F7DXML\u6587\u4EF6\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
              S.value +
              " " +
              objConfigErrMsg[S.value],
          );
          return;
        }
        let z = { value: 0 };
        if (((U = KingConfigModule.getRegisters(S, [], z, L, k)), !U)) {
          ((p +=
            "\u8BE5\u53D8\u91CF(" +
            W +
            ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
            S.value +
            " " +
            objConfigErrMsg[S.value]),
            (M = N));
          continue;
        }
        Y = KingConfigModule.checkUserVar(S, I, T, L, k);
        if (((Y = R.ChannelDriver == "CodeSys_Link" ? 1 : Y), Y == 0)) {
          p +=
            "\u8BE5\u53D8\u91CF(" +
            W +
            ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
            objConfigErrMsg[m.nErrCode] +
            "; ";
          continue;
        }
        ((T.nNo = R.ChannelDriver == "CodeSys_Link" ? G : T.nNo.value),
          (R.VarPlcInfo =
            T.nNo + ";" + T.nSubType1 + ";" + T.nSubType2 + ";" + R.RegName + ";" + T.nRegType.value));
      }
      if (
        (n.TagList.push(R),
        O.TagGroup != "\u53D8\u91CF" &&
          O.TagGroup != "root" &&
          recursionVarAdd(d.TagGroupList, O.TagGroup, R.TagID, W) != "OK")
      ) {
        ((t.code = -1), (t.message = "\u8BE5\u53D8\u91CF\u7EC4(" + O.TagGroup + ")\u4E0D\u5B58\u5728"), e.send(t));
        return;
      }
      ((nSchedule = Number((((_ + 1) / V) * 100).toString().match(/^\d+(?:\.\d{0,2})?/))),
        f.push(R.TagID),
        console.log("\u65B0\u5EFA\u8FC7\u7A0B\u5DF2\u5B8C\u6210" + nSchedule + "%"));
    }
  }
  if ((console.timeEnd("\u8017\u65F6\u7EDF\u8BA1"), p)) {
    ((t.code = -1), (t.message = p), e.send(t));
    return;
  }
  ((nSchedule = "100"),
    fs.writeFileSync("temp.txt", nSchedule),
    (l = pubInter.joinPath(c, i, g) + "/VarInfo.json"),
    (v = pubInter.joinPath(c, i, g) + "/VarGroupInfo.json"));
  let A = WriteJson(l, n);
  if (A != "OK") {
    ((t.code = -1), (t.message = A), e.send(t), VarLogManagerObj.errorLog(VarManagerName, A));
    return;
  }
  var J = new Date().getTime();
  if (
    (console.log("\u5EFA\u7ACB" + V + "\u4E2A\u53D8\u91CF\u5171\u7528" + (J - a) / 1e3 + "s"),
    global.productType == PRODUCTKF36)
  )
    var E = global.sdbPath + "/" + c + "/" + i + "/project/ProjectPorpertyInfo.json";
  else var E = global.sdbPath + "/" + g + "/ProjectPorpertyInfo.json";
  let j = ReadJson(E);
  if (j.Error) {
    ((t.code = -1),
      (t.message = E + ":" + j.ErrorDesc),
      e.send(t),
      VarLogManagerObj.errorLog(VarManagerName, E + ":" + j.ErrorDesc));
    return;
  }
  if ((j.TagPointsNum != null && (j.TagPointsNum += M), (A = WriteJson(E, j)), A != "OK")) {
    ((t.code = -1), (t.message = A), e.send(t), VarLogManagerObj.errorLog(VarManagerName, A));
    return;
  }
  p == "" ? ((t.data = f), e.send(t), (gloab_dn2info = {})) : ((t.code = -1), (t.message = p), e.send(t));
}
(router.post("/submitCollectTagProperty", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post submitCollectTagProperty");
  const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
  r.query = pubInter.EscapeAllData(r.query);
  let t = r.query.ProjectID;
  var c = path.join(s, t, "project");
  let i = r.query.ProjectName,
    g = pubInter.EscapeAllData(r.body);
  var a = GetVarJsonInfo(g.VarInfo);
  if (
    (a.RegDataType == 1 ||
      a.RegDataType == 256 ||
      a.RegDataType == 1024 ||
      a.TagDataType == 1 ||
      a.TagDataType == 256 ||
      a.TagDataType == 1024) &&
    a.TagDataType != a.RegDataType
  ) {
    e.send(
      "\u8F6C\u6362\u6570\u636E\u7C7B\u578B\u4E0E\u5BC4\u5B58\u5668\u6570\u636E\u7C7B\u578B\u4E0D\u5339\u914D",
    );
    return;
  }
  let n = getOneDevInfo(i, t, c, a.DeviceName);
  if (n.ErrMsg != "") {
    (e.send(n.ErrMsg), VarLogManagerObj.errorLog(VarManagerName, n.ErrMsg));
    return;
  }
  let d = n.DeviceInfo.DriverName;
  if (n.DeviceInfo.DriverSeries) var l = n.DeviceInfo.DriverSeries;
  else if (n.DeviceInfo.DeviceSeries) var l = n.DeviceInfo.DeviceSeries;
  var v = n.DeviceInfo.DriverVersion;
  ((a.DeviceID = n.DeviceInfo.DeviceID),
    (a.ChannelDriver = n.DeviceInfo.DriverName),
    global.productType == PRODUCTKF40 &&
      (n.DeviceInfo.LinkName == "COM"
        ? (a.ChannelName = n.DeviceInfo.SerialName)
        : (a.ChannelName = n.DeviceInfo.LinkIP),
      (a.DeviceSeriesType = n.DeviceInfo.DriverSeriesType)),
    (a.DeviceSeries = l),
    n.DeviceInfo.RedunDeviceID == ""
      ? (a.RedunDeviceID = 0)
      : (a.RedunDeviceID = Number(n.DeviceInfo.RedunDeviceID)),
    (a.DataCleaningType = 0),
    (a.TagNanoId = "io_" + nanoid(21)));
  let D = "";
  (global.productType == PRODUCTKF36, (D = path.join(c, "VarInfo.json")));
  var f = ReadJson(D);
  if (f.DAVAR.length + f.OPCVAR.length + f.TagList.length + 1 > 2e4)
    return e.send("\u5DE5\u7A0B\u53D8\u91CF\u6570\u91CF\u8D85\u51FA\u70B9\u6570\u9650\u5236");
  if (f.Error) {
    (e.send(strDevJsonPath + ":" + f.ErrorDesc),
      VarLogManagerObj.errorLog(VarManagerName, strDevJsonPath + ":" + f.ErrorDesc));
    return;
  } else if (f.TagList == null) {
    (e.send(strDevJsonPath + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagList"),
      VarLogManagerObj.errorLog(
        VarManagerName,
        strDevJsonPath + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagList",
      ));
    return;
  }
  let h = "";
  (global.productType == PRODUCTKF36, (h = path.join(c, "VarGroupInfo.json")));
  var u = ReadJson(h);
  if (u.Error) {
    (e.send(h + ":" + u.ErrorDesc), VarLogManagerObj.errorLog(VarManagerName, h + ":" + u.ErrorDesc));
    return;
  } else if (u.TagGroupList == null) {
    (e.send(h + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagGroupList"),
      VarLogManagerObj.errorLog(
        VarManagerName,
        h + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagGroupList",
      ));
    return;
  }
  let I = "",
    T = "";
  if (
    (global.productType == PRODUCTKF36,
    (I = path.join(c, "Driver/" + d + ".xml")),
    (T =
      "./Driver/" +
      n.DeviceInfo.SystemPlatform +
      "/" +
      n.DeviceInfo.OsType +
      "/" +
      n.DeviceInfo.DeviceProvider +
      "/" +
      d +
      "/" +
      v +
      "/" +
      d +
      ".xml"),
    strPlatFormType == "Linux")
  ) {
    if (!fs.existsSync(I)) {
      (e.send(I + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
        VarLogManagerObj.errorLog(VarManagerName, I + "\u6587\u4EF6\u4E0D\u5B58\u5728"));
      return;
    }
    if (!fs.existsSync(T)) {
      (e.send(T + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
        VarLogManagerObj.errorLog(VarManagerName, T + "\u6587\u4EF6\u4E0D\u5B58\u5728"));
      return;
    }
    KingConfigModuleJs.setXmlPath(T);
    let m = "";
    for (let G = 0; G < a.DeviceSeries.length; G++) {
      let V = a.DeviceSeries[G];
      V == "(" ? (m += "LB") : V == ")" ? (m += "RB") : (m += V);
    }
    let b = { value: 0 };
    if (!KingConfigModule.LoadXmlFile(b, T, d, m)) {
      e.send(
        "\u52A0\u8F7DXML\u6587\u4EF6\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
          b.value +
          " " +
          objConfigErrMsg[b.value],
      );
      return;
    }
  }
  ((r.projectPath = c),
    addTagSync(r, e, a, f, u, d, n.DeviceInfo.isConfig, n),
    VarLogManagerObj.traceLog(VarManagerName, "Leave post submitCollectTagProperty"));
}),
  router.post("/submitCollectTagPropertyFromDriver", function (r, e) {
    VarLogManagerObj.traceLog(VarManagerName, "Enter post submitCollectTagPropertyFromDriver");
    var o = r.body;
    if (
      (o.RegDataType == 1 ||
        o.RegDataType == 256 ||
        o.RegDataType == 1024 ||
        o.TagDataType == 1 ||
        o.TagDataType == 256 ||
        o.TagDataType == 1024) &&
      o.TagDataType != o.RegDataType
    ) {
      e.send(
        "\u8F6C\u6362\u6570\u636E\u7C7B\u578B\u4E0E\u5BC4\u5B58\u5668\u6570\u636E\u7C7B\u578B\u4E0D\u5339\u914D",
      );
      return;
    }
    let s = o.DriverName,
      t = o.DeviceSeries,
      c = o.DriverVersion,
      i = o.OsType,
      g = "";
    if (
      ((g = "./Driver/" + o.SysPlatform + "/" + i + "/" + o.DriverCompany + "/" + s + "/" + c + "/" + s + ".xml"),
      !fs.existsSync(g))
    ) {
      (e.send(g + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
        VarLogManagerObj.errorLog(VarManagerName, g + "\u6587\u4EF6\u4E0D\u5B58\u5728"));
      return;
    }
    KingConfigModuleJs.setXmlPath(g);
    var a = {};
    ((a.nAccessMode = o.AccessType),
      (a.nDataType = o.RegDataType),
      (a.reserved = new Array()),
      (a.reserved[0] = 0),
      (a.reserved[1] = 0));
    var n = {},
      d = {},
      l = [0, 0, 0];
    let v = !1,
      D = 0;
    var f = o.RegAddress;
    if (isNumAndPoint(f)) {
      v = !0;
      let u = 0,
        I = 0;
      for (; I != -1; ) {
        I = f.indexOf(".", u);
        let T = 0;
        I == -1 ? (T = f.length) : (T = I);
        let m = f.substr(u, T - u);
        if (((l[D] = Number(m)), D++, D >= 3)) break;
        u = I + 1;
      }
    }
    if (v) {
      let u = l[D - 1];
      D == 1 ? (f = u) : D == 2 ? (f = l[0] + "." + u) : (f = l[0] + "." + l[1] + "." + u);
    }
    ((a.szRegister = o.RegName + f), (a.szDevName = ""), (n = {}), (d = {}));
    let p = -1e3;
    var h = "";
    (KingConfigModuleJs.isStringFormat(g, s).then(async (u) => {
      if (u.Error) {
        e.send(u.ErrorDesc);
        return;
      }
      var I = !u.isString;
      if (I === !1) {
        let T = await KingConfigModuleJs.getRegType(t, o.RegName);
        if (T < 0) {
          e.send(
            "\u8BE5\u9A71\u52A8xml\u6587\u4EF6\u683C\u5F0F\u6216\u5185\u5BB9\u6709\u9519\u8BEF\uFF0C\u9519\u8BEF\u7801:" +
              T,
          );
          return;
        }
      } else if (
        (KingConfigModule.getConfigModuleObject(),
        KingConfigModule.setXmlPath(g),
        (p = KingConfigModule.getVarInfo(a, n, d, t, s)),
        KingConfigModule.releaseConfigModuleObject(),
        p == 0)
      ) {
        ((h = "\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + objConfigErrMsg[d.nErrCode]),
          e.send(h));
        return;
      }
      e.send("OK");
    }),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post submitCollectTagPropertyFromDriver"));
  }));
async function addTagSync(r, e, o, s, t, c, i, g = "") {
  if (o.CollectTimeInterval < 100 || o.CollectTimeInterval > 108e6) {
    e.send("\u91C7\u96C6\u9891\u7387\u8D85\u9650! CollectTimeInterval:[100-108000000]");
    return;
  }
  let a = r.query.ProjectID,
    n = r.query.ProjectName;
  var d = new Date().getTime(),
    l = {};
  ((l.nAccessMode = o.AccessType),
    (l.nDataType = o.RegDataType),
    (l.reserved = new Array()),
    (l.reserved[0] = 0),
    (l.reserved[1] = 0));
  var v = {},
    D = {};
  let f = GetNumberInChar(o.TagName);
  var p = f.nNum;
  let h = f.strOutput;
  var u = [0, 0, 0];
  let I = !1,
    T = 0;
  var m = o.RegAddress;
  if (isNumAndPoint(m)) {
    I = !0;
    let H = 0,
      L = 0;
    for (; L != -1; ) {
      L = m.indexOf(".", H);
      let P = 0;
      L == -1 ? (P = m.length) : (P = L);
      let k = m.substr(H, P - H);
      if (((u[T] = Number(k)), T++, T >= 3)) break;
      H = L + 1;
    }
  }
  var b = o.Number,
    y = o.StepSize,
    G = o.NameStepSize;
  (delete o.Number, delete o.StepSize, delete o.NameStepSize);
  let V = MakeVarID(n, a, r.projectPath),
    C = MakeVarID1(n, a, r.projectPath),
    w = MakeVarID2(n, a, r.projectPath),
    M = Math.max(V, C, w);
  if (M <= 0) {
    (e.send("\u751F\u6210\u53D8\u91CFID\u5931\u8D25"),
      VarLogManagerObj.errorLog(VarManagerName, "\u751F\u6210\u53D8\u91CFID\u5931\u8D25"));
    return;
  }
  var A = "",
    J = "",
    E = 0;
  let j = [];
  for (let H = 0; H < b; H++) {
    let L = -1e3,
      P = JSON.parse(JSON.stringify(o));
    // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
    if (H > 0) P.TagNanoId = "io_" + nanoid(21);
    // end
    ((P.TagID = M), global.productType == PRODUCTKF40 && (P.TagExtID = M), M++);
    let k = P.TagName;
    H > 0 && ((p += G), p >= 0 ? (k = h + p) : (k = h + "_" + -p));
    var N = s.TagList.find(function (S) {
      return S.TagName == k;
    });
    if (N != null) {
      ((J += "\u8BE5\u53D8\u91CF(" + k + ")\u5DF2\u7ECF\u5B58\u5728; "), E--);
      continue;
    }
    if (((P.TagName = k), I)) {
      let S = u[T - 1] + H * y;
      T == 1 ? (m = S) : T == 2 ? (m = u[0] + "." + S) : (m = u[0] + "." + u[1] + "." + S);
    }
    if (
      ((P.RegAddress = P.RegName + (P.ChannelDriver == "CodeSys_Link" ? "." : "") + m),
      (l.szRegister = P.RegAddress),
      (l.szDevName = P.DeviceName),
      (v = {
        wVarID: { value: 0 },
        wVarType: { value: 0 },
        szVarName: { value: "" },
        nDeviceIndex: { value: 0 },
        nUnitNo: { value: 0 },
        pDevAddr: { nDevAddr: 0, sDevAddr: "" },
        pszRegName: { value: "" },
        nRegType: { value: 0 },
        nSubType: { value: 0 },
        nSubType1: { value: 0 },
        nSubType2: { value: 0 },
        nNo: { value: 0 },
        nDataType: { value: 0 },
        nAccessMode: { value: 0 },
        pComThread: { value: "" },
        nTimerCount: { value: 0 },
        nFrequency: { value: 0 },
        maxRaw: { value: "" },
        minRaw: { value: "" },
        bConvertion: { value: 0 },
        isBad: { value: 0 },
        isUnvalid: { value: 0 },
      }),
      (D = {}),
      (strPlatFormType = "Linux"),
      strPlatFormType == "Windows")
    ) {
      var O = path.join(r.projectPath, "Driver");
      if (g == "") return;
      if (fs.existsSync(O + "/" + g.DeviceInfo.DriverName + ".xml") == !1) {
        var F = "{" + g.DeviceInfo.CLSID + "}",
          B = o.RegName + o.RegAddress,
          $ = checknode.VarCheck(
            F,
            g.DeviceInfo.DevNumber,
            g.DeviceInfo.DevAddress,
            g.DeviceInfo.DriverSeries,
            B,
            o.TagName,
            o.RegName,
            o.TagDataType,
            o.AccessType,
            o.CollectTimeInterval,
          );
        if ($ != 0) {
          e.send("\u53D8\u91CF\u6821\u9A8C\u5931\u8D25");
          return;
        }
        P.VarPlcInfo = "";
      } else {
        e.send("\u6709xml,\u53D8\u91CF\u6821\u9A8C\u5931\u8D25");
        return;
      }
    } else if (i === !1) {
      let S = await KingConfigModuleJs.getRegType(o.DeviceSeries, P.RegName);
      if (S < 0) {
        e.send(
          "\u8BE5\u9A71\u52A8xml\u6587\u4EF6\u683C\u5F0F\u6216\u5185\u5BB9\u6709\u9519\u8BEF\uFF0C\u9519\u8BEF\u7801:" +
            S,
        );
        return;
      }
      P.VarPlcInfo = m + ";0;0;" + P.RegName + ";" + S;
    } else {
      let S = "";
      for (let ee = 0; ee < o.DeviceSeries.length; ee++) {
        let Z = o.DeviceSeries[ee];
        Z == "(" ? (S += "LB") : Z == ")" ? (S += "RB") : (S += Z);
      }
      let U = { value: 0 },
        z = { value: 0 };
      if (!KingConfigModule.getRegisters(U, [], z, c, S)) {
        ((J +=
          "\u8BE5\u53D8\u91CF(" +
          k +
          ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
          U.value +
          " " +
          objConfigErrMsg[U.value]),
          (E = H));
        continue;
      }
      L = KingConfigModule.checkUserVar(U, l, v, c, S);
      if (((L = P.ChannelDriver == "CodeSys_Link" ? 1 : L), L == 0)) {
        ((J =
          "\u8BE5\u53D8\u91CF(" +
          k +
          ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
          objConfigErrMsg[U.value]),
          (E = H));
        continue;
      }
      ((v.nNo = P.ChannelDriver == "CodeSys_Link" ? m : v.nNo.value),
        (P.VarPlcInfo = v.nNo + ";" + v.nSubType1 + ";" + v.nSubType2 + ";" + P.RegName + ";" + v.nRegType.value));
    }
    if (
      (s.TagList.push(P),
      o.TagGroup != "\u53D8\u91CF" &&
        o.TagGroup != "root" &&
        recursionVarAdd(t.TagGroupList, o.TagGroup, P.TagID, k) != "OK")
    ) {
      ((J += "\u8BE5\u53D8\u91CF\u7EC4(" + o.TagGroup + ")\u4E0D\u5B58\u5728; "), E--);
      continue;
    }
    ((nSchedule = Number((((H + 1) / b) * 100).toString().match(/^\d+(?:\.\d{0,2})?/))),
      console.log("\u65B0\u5EFA\u8FC7\u7A0B\u5DF2\u5B8C\u6210" + nSchedule + "%"),
      j.push(P.TagID));
  }
  ((nSchedule = "100"), fs.writeFileSync("temp.txt", nSchedule), strPlatFormType == "Linux");
  let X = path.join(r.projectPath, "VarInfo.json"),
    _ = path.join(r.projectPath, "VarGroupInfo.json");
  if (((A = WriteJson(X, s)), A != "OK")) {
    (e.send(A), VarLogManagerObj.errorLog(VarManagerName, A));
    return;
  } else if (o.TagGroup != "\u53D8\u91CF" && o.TagGroup != "root" && (A = WriteJson(_, t) != "OK")) {
    (e.send(A), VarLogManagerObj.errorLog(VarManagerName, A));
    return;
  }
  var Y = new Date().getTime();
  if (
    (console.log("\u5EFA\u7ACB" + b + "\u4E2A\u53D8\u91CF\u5171\u7528" + (Y - d) / 1e3 + "s"),
    global.productType == PRODUCTKF36)
  )
    var R = path.join(r.projectPath, "ProjectPorpertyInfo.json");
  else var R = path.join(r.projectPath, "ProjectPorpertyInfo.json");
  let W = ReadJson(R);
  if (W.Error) {
    (e.send(R + ":" + W.ErrorDesc), VarLogManagerObj.errorLog(VarManagerName, R + ":" + W.ErrorDesc));
    return;
  }
  if ((W.TagPointsNum != null && (W.TagPointsNum += E), (A = WriteJson(R, W)), A != "OK")) {
    (e.send(A), VarLogManagerObj.errorLog(VarManagerName, A));
    return;
  }
  if (J == "") {
    let H = { code: "OK", message: "success", data: j };
    e.send(H);
  } else e.send(J);
}
function isNumAndPoint(r) {
  if (((r = r + ""), !r || r.indexOf(".") == -1)) return !1;
  let e = r.split(".");
  for (let o = 0; o < e.length; o++) if (!/^\d+$/.test(e[o])) return !1;
  return !0;
}
// modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
(router.post("/editCollectTagProperty", async function (r, e) {
// end
  VarLogManagerObj.traceLog(VarManagerName, "Enter post editCollectTagProperty");
  const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
  r.query = pubInter.EscapeAllData(r.query);
  let t = r.query.ProjectID,
    c = path.join(s, t, "project"),
    i = r.query.ProjectName,
    g = pubInter.EscapeAllData(r.body);
  var a = GetVarJsonInfo(g.VarInfo);
  if (a.CollectTimeInterval < 100 || a.CollectTimeInterval > 108e6) {
    e.send("\u91C7\u96C6\u9891\u7387\u8D85\u9650! CollectTimeInterval:[100-108000000]");
    return;
  }
  if (
    (a.RegDataType == 1 ||
      a.RegDataType == 256 ||
      a.RegDataType == 1024 ||
      a.TagDataType == 1 ||
      a.TagDataType == 256 ||
      a.TagDataType == 1024) &&
    a.TagDataType != a.RegDataType
  ) {
    e.send(
      "\u8F6C\u6362\u6570\u636E\u7C7B\u578B\u4E0E\u5BC4\u5B58\u5668\u6570\u636E\u7C7B\u578B\u4E0D\u5339\u914D",
    );
    return;
  }
  // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
  let n = getOneDevInfo(i, t, c, a.DeviceName, Object.create(null));
  // end
  if (n.ErrMsg != "") {
    (e.send(n.ErrMsg), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
    return;
  }
  let d = n.DeviceInfo.DriverName,
    l = "";
  (n.DeviceInfo.DriverSeries
    ? (l = n.DeviceInfo.DriverSeries)
    : n.DeviceInfo.DeviceSeries && (l = n.DeviceInfo.DeviceSeries),
    (a.DeviceID = n.DeviceInfo.DeviceID),
    (a.ChannelDriver = n.DeviceInfo.DriverName),
    n.DeviceInfo.LinkName == "COM"
      ? (a.ChannelName = n.DeviceInfo.SerialName)
      : (a.ChannelName = n.DeviceInfo.LinkIP),
    (a.DeviceSeries = l),
    n.DeviceInfo.DriverSeriesType && (a.DeviceSeriesType = n.DeviceInfo.DriverSeriesType));
  let v = "";
  global.productType == PRODUCTKF36
    ? (v =
        "./Driver/" +
        n.DeviceInfo.SystemPlatform +
        "/" +
        n.DeviceInfo.OsType +
        "/" +
        n.DeviceInfo.DeviceProvider +
        "/" +
        n.DeviceInfo.DriverName +
        "/" +
        n.DeviceInfo.DriverVersion +
        "/" +
        n.DeviceInfo.DriverName +
        ".xml")
    : (v = global.sdbPath + "/" + i + "/Driver/" + d + ".xml");
  let D =
    "./Driver/" +
    n.DeviceInfo.SystemPlatform +
    "/" +
    n.DeviceInfo.OsType +
    "/" +
    n.DeviceInfo.DeviceProvider +
    "/" +
    d +
    "/" +
    n.DeviceInfo.DriverVersion +
    "/" +
    d +
    ".xml";
  if (!fs.existsSync(v)) {
    (e.send(v + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
    return;
  }
  if (!fs.existsSync(D)) {
    (e.send(v + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
    return;
  }
  var f = {};
  ((f.nAccessMode = a.AccessType),
    (f.nDataType = a.RegDataType),
    (f.reserved = new Array()),
    (f.reserved[0] = 0),
    (f.reserved[1] = 0));
  var p = {
      wVarID: { value: 0 },
      wVarType: { value: 0 },
      szVarName: { value: "" },
      nDeviceIndex: { value: 0 },
      nUnitNo: { value: 0 },
      pDevAddr: { nDevAddr: 0, sDevAddr: "" },
      pszRegName: { value: "" },
      nRegType: { value: 0 },
      nSubType: { value: 0 },
      nSubType1: { value: 0 },
      nSubType2: { value: 0 },
      nNo: { value: 0 },
      nDataType: { value: 0 },
      nAccessMode: { value: 0 },
      pComThread: { value: "" },
      nTimerCount: { value: 0 },
      nFrequency: { value: 0 },
      maxRaw: { value: "" },
      minRaw: { value: "" },
      bConvertion: { value: 0 },
      isBad: { value: 0 },
      isUnvalid: { value: 0 },
    },
    h = {};
  let u = [0, 0, 0],
    I = !1,
    T = 0;
  var m = a.RegAddress;
  if (isNumAndPoint(m)) {
    I = !0;
    let E = 0,
      j = 0;
    for (; j != -1; ) {
      j = m.indexOf(".", E);
      let N = 0;
      j == -1 ? (N = m.length) : (N = j);
      let O = m.substr(E, N - E);
      if (((u[T] = Number(O)), T++, T >= 3)) break;
      E = j + 1;
    }
  }
  let b = "";
  (global.productType == PRODUCTKF36, (b = pathFunc.join(c, "VarInfo.json")));
  var y = ReadJson(b);
  if (y.Error) {
    (e.send(b + ":" + y.ErrorDesc),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
    return;
  } else if (y.TagList == null) {
    (e.send(b + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagList"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
    return;
  }
  if (
    y.TagList.find(function (E) {
      return E.TagID == a.TagID;
    }) == null
  ) {
    e.send("\u672A\u627E\u5230\u8BE5\u53D8\u91CF");
    return;
  }
  ((a.RegAddress = a.RegName + m), (f.szRegister = a.RegAddress), (f.szDevName = a.DeviceName));
  var V = !1,
    C = y.TagList.filter(function (E) {
      return E.TagName == a.TagName;
    });
  if (C.length > 1 || (C.length > 0 && C[0].TagID != a.TagID)) {
    ((V = !0), e.send("\u8BE5\u53D8\u91CF(" + a.TagName + ")\u5DF2\u7ECF\u5B58\u5728"));
    return;
  }
  C.length == 0 && (V = !0);
  var w = [],
    M = {},
    A = {};
  if (global.productType == PRODUCTKF36) var J = pathFunc.join(c, "VarGroupInfo.json");
  else var J = pathFunc.join(c, "VarGroupInfo.json");
  if (V && a.TagGroup != "\u53D8\u91CF" && a.TagGroup != "root") {
    if (((M = ReadJson(J)), M.Error)) {
      (e.send(J + ":" + M.ErrorDesc),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    } else if (M.TagGroupList == null) {
      (e.send(J + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagGroupList"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    if (((w = getGroupLocation(M.TagGroupList, a.TagGroup)), w.length == 0)) {
      (e.send(a.TagGroup + ":\u8BE5\u53D8\u91CF\u7EC4\u4E0D\u5B58\u5728"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    } else {
      let E = [];
      for (let j = 0; j < w.length; j++) j == 0 ? (E = M.TagGroupList[w[j]]) : (E = E.TagObjectList[w[j]]);
      if (((A = E), A.TagObjectList != null))
        for (let j = 0; j < A.TagObjectList.length; j++)
          A.TagObjectList[j].TagID == a.TagID && (A.TagObjectList[j].TagName = a.TagName);
    }
    delete M.Error;
  }
  if (n.DeviceInfo.isConfig === !1)
  // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
  {
    try {
      const original = y.TagList.find(tag => tag.TagID == a.TagID);
      a.VarPlcInfo = await resolveTextTagAddress(original, a, m, D);
    } catch (error) {
      e.send("无法校验寄存器地址，请核对设备与驱动");
      return;
    }
    if (
      V &&
        a.TagGroup != "\u53D8\u91CF" &&
        a.TagGroup != "root" &&
        JSON.stringify(M) != "{}" &&
        (strErrMsg = WriteJson(J, M) != "OK")
    ) {
      (e.send(strErrMsg), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    const savedTag = y.TagList.find(tag => tag.TagID == a.TagID);
    mergeEditedTag(savedTag, a, n.DeviceInfo);
    if (((strErrMsg = WriteJson(b, y)), strErrMsg != "OK")) {
      (e.send(strErrMsg), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    (VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"), e.send("OK"));
  }
  // end
  else {
    let E = "";
    for (let F = 0; F < l.length; F++) {
      let B = l[F];
      B == "(" ? (E += "LB") : B == ")" ? (E += "RB") : (E += B);
    }
    let j = { value: 0 },
      N = KingConfigModule.LoadXmlFile(j, D, d, E);
    if (!N) {
      e.send(
        "\u52A0\u8F7DXML\u6587\u4EF6\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
          j.value +
          " " +
          objConfigErrMsg[j.value],
      );
      return;
    }
    if (
      ((j = { value: 0 }), (count = { value: 0 }), (N = KingConfigModule.getRegisters(j, [], count, d, E)), !N)
    ) {
      ((strErrOut +=
        "\u8BE5\u53D8\u91CF(" +
        strTagName +
        ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
        j.value +
        " " +
        objConfigErrMsg[j.value]),
        e.send(strErrOut));
      return;
    }
    let O = KingConfigModule.checkUserVar(j, f, p, d, E);
    if (((O = a.ChannelDriver == "CodeSys_Link" ? 1 : O), O == 0)) {
      (e.send(
        "\u8BE5\u53D8\u91CF(" +
          a.TagName +
          ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
          objConfigErrMsg[j.value],
      ),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    if (
      ((a.RegAddress = a.RegName + m),
      (p.nNo = a.ChannelDriver == "CodeSys_Link" ? m.substr(1) : p.nNo.value),
      (a.VarPlcInfo = p.nNo + ";" + p.nSubType1 + ";" + p.nSubType2 + ";" + a.RegName + ";" + p.nRegType.value),
      V &&
        a.TagGroup != "\u53D8\u91CF" &&
        a.TagGroup != "root" &&
        JSON.stringify(M) != "{}" &&
        (strErrMsg = WriteJson(J, M) != "OK"))
    ) {
      (e.send(strErrMsg), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
    const savedTag = y.TagList.find(tag => tag.TagID == a.TagID);
    mergeEditedTag(savedTag, a, n.DeviceInfo);
    // end
    if (((strErrMsg = WriteJson(b, y)), strErrMsg != "OK")) {
      (e.send(strErrMsg), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    (VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"), e.send("OK"));
  }
}),
  // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
  router.post("/editCollectTagPropertyMutiple", async function (r, e) {
  // end
    (console.time("\u7EDF\u8BA1\u8017\u65F6"),
      VarLogManagerObj.traceLog(VarManagerName, "Enter post editCollectTagProperty"),
      (r.query = pubInter.EscapeAllData(r.query)));
    let o = r.query.ProjectID,
      s = r.query.ProjectVersion,
      t = r.query.ProjectName,
      c = JSON.parse(r.body.VarInfos),
      i = "";
    global.productType == PRODUCTKF36
      ? (i = global.sdbPath + "/" + o + "/" + s + "/project/VarInfo.json")
      : (i = global.sdbPath + "/" + t + "/VarInfo.json");
    let g = ReadJson(i);
    if (g.Error) {
      (e.send(i + ":" + g.ErrorDesc),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    } else if (g.TagList == null) {
      (e.send(i + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagList"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    let a = "";
    // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
    const editDevices = Object.create(null);
    // end
    for (let m = 0; m < c.length; m++) {
      let b = c[m];
      var n = GetVarJsonInfo(b.rows);
      if (n.CollectTimeInterval < 100 || n.CollectTimeInterval > 108e6) {
        a += n.TagName + ": \u91C7\u96C6\u9891\u7387\u8D85\u9650! CollectTimeInterval:[100-108000000]; ";
        continue;
      }
      if (
        (n.RegDataType == 1 ||
          n.RegDataType == 256 ||
          n.RegDataType == 1024 ||
          n.TagDataType == 1 ||
          n.TagDataType == 256 ||
          n.TagDataType == 1024) &&
        n.TagDataType != n.RegDataType
      ) {
        a +=
          n.TagName +
          ": \u8F6C\u6362\u6570\u636E\u7C7B\u578B\u4E0E\u5BC4\u5B58\u5668\u6570\u636E\u7C7B\u578B\u4E0D\u5339\u914D; ";
        continue;
      }
      // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
      let y = getOneDevInfo(t, o, path.dirname(i), n.DeviceName, editDevices);
      // end
      if (y.ErrMsg != "") {
        (e.send(y.ErrMsg), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
        return;
      }
      let G = y.DeviceInfo.DriverName,
        V = "";
      (y.DeviceInfo.DriverSeries
        ? (V = y.DeviceInfo.DriverSeries)
        : y.DeviceInfo.DeviceSeries && (V = y.DeviceInfo.DeviceSeries),
        (n.DeviceID = y.DeviceInfo.DeviceID),
        (n.ChannelDriver = y.DeviceInfo.DriverName),
        y.DeviceInfo.LinkName == "COM"
          ? (n.ChannelName = y.DeviceInfo.SerialName)
          : (n.ChannelName = y.DeviceInfo.LinkIP),
        (n.DeviceSeries = V),
        y.DeviceInfo.DriverSeriesType && (n.DeviceSeriesType = y.DeviceInfo.DriverSeriesType));
      let C = "";
      global.productType == PRODUCTKF36
        ? (C =
            "./Driver/" +
            y.DeviceInfo.SystemPlatform +
            "/" +
            y.DeviceInfo.OsType +
            "/" +
            y.DeviceInfo.DeviceProvider +
            "/" +
            y.DeviceInfo.DriverName +
            "/" +
            y.DeviceInfo.DriverVersion +
            "/" +
            y.DeviceInfo.DriverName +
            ".xml")
        : (C = global.sdbPath + "/" + t + "/Driver/" + G + ".xml");
      let w =
        "./Driver/" +
        y.DeviceInfo.SystemPlatform +
        "/" +
        y.DeviceInfo.OsType +
        "/" +
        y.DeviceInfo.DeviceProvider +
        "/" +
        G +
        "/" +
        y.DeviceInfo.DriverVersion +
        "/" +
        G +
        ".xml";
      if (!fs.existsSync(C)) {
        (e.send(C + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
          VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
        return;
      }
      if (!fs.existsSync(w)) {
        (e.send(C + "\u6587\u4EF6\u4E0D\u5B58\u5728"),
          VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
        return;
      }
      KingConfigModuleJs.setXmlPath(w);
      var d = {};
      ((d.nAccessMode = n.AccessType),
        (d.nDataType = n.RegDataType),
        (d.reserved = new Array()),
        (d.reserved[0] = 0),
        (d.reserved[1] = 0));
      var l = {
          wVarID: { value: 0 },
          wVarType: { value: 0 },
          szVarName: { value: "" },
          nDeviceIndex: { value: 0 },
          nUnitNo: { value: 0 },
          pDevAddr: { nDevAddr: 0, sDevAddr: "" },
          pszRegName: { value: "" },
          nRegType: { value: 0 },
          nSubType: { value: 0 },
          nSubType1: { value: 0 },
          nSubType2: { value: 0 },
          nNo: { value: 0 },
          nDataType: { value: 0 },
          nAccessMode: { value: 0 },
          pComThread: { value: "" },
          nTimerCount: { value: 0 },
          nFrequency: { value: 0 },
          maxRaw: { value: "" },
          minRaw: { value: "" },
          bConvertion: { value: 0 },
          isBad: { value: 0 },
          isUnvalid: { value: 0 },
        },
        v = {};
      let M = [0, 0, 0],
        A = !1,
        J = 0;
      var D = n.RegAddress;
      if (isNumAndPoint(D)) {
        A = !0;
        let j = 0,
          N = 0;
        for (; N != -1; ) {
          N = D.indexOf(".", j);
          let O = 0;
          N == -1 ? (O = D.length) : (O = N);
          let F = D.substr(j, O - j);
          if (((M[J] = Number(F)), J++, J >= 3)) break;
          j = N + 1;
        }
      }
      if (
        g.TagList.find(function (j) {
          return j.TagID == n.TagID;
        }) == null
      ) {
        e.send("TagID:" + n.TagID + "\u672A\u627E\u5230\u8BE5\u53D8\u91CF");
        return;
      }
      ((n.RegAddress = n.RegName + D), (d.szRegister = n.RegAddress), (d.szDevName = n.DeviceName));
      var f = !1,
        p = g.TagList.filter(function (j) {
          return j.TagName == n.TagName;
        });
      if (p.length > 1 || (p.length > 0 && p[0].TagID != n.TagID)) {
        ((f = !0), (a += "\u8BE5\u53D8\u91CF(" + n.TagName + ")\u5DF2\u7ECF\u5B58\u5728"));
        continue;
      }
      p.length == 0 && (f = !0);
      var h = [],
        u = {},
        I = {};
      if (global.productType == PRODUCTKF36)
        var T = global.sdbPath + "/" + o + "/" + s + "/project/VarGroupInfo.json";
      else var T = global.sdbPath + "/" + t + "/VarGroupInfo.json";
      if (f && n.TagGroup != "\u53D8\u91CF" && n.TagGroup != "root") {
        if (((u = ReadJson(T)), u.Error)) {
          (e.send(T + ":" + u.ErrorDesc),
            VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
          return;
        } else if (u.TagGroupList == null) {
          (e.send(T + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagGroupList"),
            VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
          return;
        }
        if (((h = getGroupLocation(u.TagGroupList, n.TagGroup)), h.length == 0)) {
          (e.send(n.TagGroup + ":\u8BE5\u53D8\u91CF\u7EC4\u4E0D\u5B58\u5728"),
            VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
          return;
        } else {
          let j = [];
          for (let N = 0; N < h.length; N++) N == 0 ? (j = u.TagGroupList[h[N]]) : (j = j.TagObjectList[h[N]]);
          if (((I = j), I.TagObjectList != null))
            for (let N = 0; N < I.TagObjectList.length; N++)
              I.TagObjectList[N].TagID == n.TagID && (I.TagObjectList[N].TagName = n.TagName);
        }
        delete u.Error;
      }
      if (y.DeviceInfo.isConfig === !1) {
        // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
        try {
          const original = g.TagList.find(tag => tag.TagID == n.TagID);
          n.VarPlcInfo = await resolveTextTagAddress(original, n, D, w);
        } catch (error) {
          e.send("无法校验寄存器地址，请核对设备与驱动");
          return;
        }
        // end
        if (
          f &&
            n.TagGroup != "\u53D8\u91CF" &&
            n.TagGroup != "root" &&
            JSON.stringify(u) != "{}" &&
            (a = WriteJson(T, u) != "OK")
        ) {
          (e.send(a), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
          return;
        }
        // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
        const savedTag = g.TagList.find(tag => tag.TagID == n.TagID);
        mergeEditedTag(savedTag, n, y.DeviceInfo);
        // end
      } else {
        let j = "";
        for (let B = 0; B < V.length; B++) {
          let $ = V[B];
          $ == "(" ? (j += "LB") : $ == ")" ? (j += "RB") : (j += $);
        }
        let N = { value: 0 },
          O = KingConfigModule.LoadXmlFile(N, w, G, j);
        if (!O) {
          e.send(
            "\u52A0\u8F7DXML\u6587\u4EF6\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
              N.value +
              " " +
              objConfigErrMsg[N.value],
          );
          return;
        }
        if (
          ((N = { value: 0 }), (count = { value: 0 }), (O = KingConfigModule.getRegisters(N, [], count, G, j)), !O)
        ) {
          ((strErrOut +=
            "\u8BE5\u53D8\u91CF(" +
            strTagName +
            ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
            N.value +
            " " +
            objConfigErrMsg[N.value]),
            e.send(strErrOut));
          return;
        }
        let F = KingConfigModule.checkUserVar(N, d, l, G, j);
        if (((F = n.ChannelDriver == "CodeSys_Link" ? 1 : F), F == 0)) {
          a +=
            "\u8BE5\u53D8\u91CF(" +
            n.TagName +
            ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
            objConfigErrMsg[v.nErrCode] +
            "; ";
          continue;
        }
        if (
          ((n.RegAddress = n.RegName + D),
          (l.nNo = n.ChannelDriver == "CodeSys_Link" ? D.substr(1) : l.nNo.value),
          (n.VarPlcInfo =
            l.nNo + ";" + l.nSubType1 + ";" + l.nSubType2 + ";" + n.RegName + ";" + l.nRegType.value),
          (objSelectTagInfo = n),
          f && n.TagGroup != "\u53D8\u91CF" && n.TagGroup != "root" && JSON.stringify(u) != "{}")
        ) {
          let B = "";
          if ((B = WriteJson(T, u) != "OK")) {
            (e.send(B), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
            return;
          }
        }
        // modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
        const savedTag = g.TagList.find(tag => tag.TagID == n.TagID);
        mergeEditedTag(savedTag, n, y.DeviceInfo);
        // end
      }
    }
    if (a) {
      e.send(a);
      return;
    }
    if (((a = WriteJson(i, g)), a != "OK")) {
      (e.send(a), VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"));
      return;
    }
    (VarLogManagerObj.traceLog(VarManagerName, "Leave post editCollectTagProperty"),
      e.send("OK"),
      console.timeEnd("\u7EDF\u8BA1\u8017\u65F6"));
  }),
  router.post("/deleteCollectVariableInfo", function (r, e) {
    VarLogManagerObj.traceLog(VarManagerName, "Enter post deleteCollectVariableInfo");
    const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
    let t = xss(r.query.ProjectID),
      c = pathFunc.join(s, t, "project"),
      i = pubInter.EscapeAllData(r.body.TagNames);
    if ((typeof i == "string" && (i = JSON.parse(i)), global.productType == PRODUCTKF36))
      var g = pathFunc.join(c, "VarInfo.json");
    else var g = pathFunc.join(c, "VarInfo.json");
    var a = ReadJson(g);
    if (a.Error) {
      (e.send("\u8BFB\u53D6" + g + "\u5931\u8D25\uFF1A\u9519\u8BEF\u539F\u56E0\uFF1A" + a.ErrorDesc),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"));
      return;
    }
    if (a.TagList == null) {
      (e.send(g + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagList"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"));
      return;
    }
    if (global.productType == PRODUCTKF36) var n = pathFunc.join(c, "VarGroupInfo.json");
    else var n = pathFunc.join(c, "VarGroupInfo.json");
    var d = ReadJson(n);
    if (d.Error) {
      (e.send("\u8BFB\u53D6" + n + "\u5931\u8D25\uFF1A\u9519\u8BEF\u539F\u56E0\uFF1A" + d.ErrorDesc),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"));
      return;
    }
    if (d.TagGroupList == null) {
      (e.send(n + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagList"),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"));
      return;
    }
    var l = 0;
    for (let h = 0; h < i.length; h++)
      for (let u = 0; u < a.TagList.length; u++)
        if (a.TagList[u].TagType != 0 && a.TagList[u].TagName == i[h]) {
          let I = a.TagList[u].TagID;
          if (a.TagList[u].TagGroup != "\u53D8\u91CF" && a.TagList[u].TagGroup != "root") {
            var v = deleteVarInGroup(d.TagGroupList, i[h], I);
            if (v != "OK") {
              (e.send(
                "\u5728VarGroupInfo.json\u4E2D\u5220\u9664\u53D8\u91CF" +
                  i[h] +
                  "\u5931\u8D25\uFF0C\u539F\u56E0\uFF1A" +
                  v,
              ),
                VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"));
              return;
            }
          }
          (a.TagList.splice(u, 1), l++);
          break;
        }
    (delete a.Error, delete d.Error);
    var D = WriteJson(g, a);
    if (D != "OK") {
      (e.send(D), VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"));
      return;
    }
    if (((D = WriteJson(n, d)), D != "OK")) {
      e.send(D);
      return;
    }
    let f = "";
    (global.productType == PRODUCTKF36, (f = pathFunc.join(c, "ProjectPorpertyInfo.json")));
    let p = ReadJson(f);
    if (p.Error) {
      e.send(f + ":" + p.ErrorDesc);
      return;
    }
    if ((p.TagPointsNum != null && (p.TagPointsNum -= l), (D = WriteJson(f, p)), D != "OK")) {
      e.send(D);
      return;
    }
    (VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteCollectVariableInfo"), e.send("OK"));
  }));
function deleteVarInGroup(r, e, o) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function deleteVarInGroup");
  for (var s = 0; s < r.length; s++) {
    if (r[s].TagID != null && r[s].TagName != null && r[s].TagID == o && r[s].TagName == e)
      return (r.splice(s, 1), VarLogManagerObj.traceLog(VarManagerName, "Leave function deleteVarInGroup"), "OK");
    if (r[s].TagObjectList && r[s].TagObjectList.length != 0) {
      var t = deleteVarInGroup(r[s].TagObjectList, e, o);
      if (t == "OK") return (VarLogManagerObj.traceLog(VarManagerName, "Leave function deleteVarInGroup"), t);
    }
  }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function deleteVarInGroup"), "Not found");
}
router.post("/getVarGroupProperty", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post getVarGroupProperty");
  var o = ReadJson(global.propertyPath + "/VarGroupProperty.json");
  if (o.Error) {
    (e.send(
      "\u8BFB\u53D6Data/config/VarGroupProperty.json\u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" +
        o.ErrorDesc,
    ),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post getVarGroupProperty"));
    return;
  }
  (delete o.Error,
    VarLogManagerObj.traceLog(VarManagerName, "Leave post getVarGroupProperty"),
    e.send(JSON.stringify(o)));
});
function recursionVarAdd(r, e, o, s) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function recursionVarAdd");
  function t(a) {
    return a.split(".").filter((n) => n.length > 0);
  }
  const c = t(e);
  for (var i = 0; i < c.length; i++)
    for (var i = 0; i < r.length; i++)
      if (r[i].TagGroupName == e) {
        var g = new Object();
        return (
          (g.TagID = o),
          (g.TagName = s),
          r[i].TagObjectList || (r[i].TagObjectList = []),
          r[i].TagObjectList.push(g),
          VarLogManagerObj.traceLog(VarManagerName, "Leave function recursionVarAdd"),
          "OK"
        );
      } else if (
        r[i].TagObjectList &&
        r[i].TagObjectList.length != 0 &&
        recursionVarAdd(r[i].TagObjectList, e, o, s) == "OK"
      )
        return (VarLogManagerObj.traceLog(VarManagerName, "Leave function recursionVarAdd"), "OK");
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function recursionVarAdd"), "Not found");
}
function addChildWithPathCreation(r, e, o) {
  let s = r;
  for (let t = 0; t < e.length; t++) {
    const c = e[t];
    let i = null,
      g = "TagObjectList";
    t == 0 && (g = "TagGroupList");
    for (let a of s[g])
      if (a.TagGroupName === c) {
        i = a;
        break;
      }
    if (!i) {
      strTagGroupID = MakeVarGroupID(o, r);
      let a = new Object();
      ((a.TagGroupID = strTagGroupID), (a.TagGroupName = c), (a.TagObjectList = []), s[g].push(a), (i = a));
    }
    s = i;
  }
  return r;
}
function checkAndCreateNewTagGroup(r, e, o) {
  function s(g) {
    return g.split(".").filter((a) => a.length > 0);
  }
  if (e === "root") return;
  const t = s(e);
  if (t.length == 0) return "OK";
  if (t.length > 3) return !1;
  addChildWithPathCreation(r, t, o);
  var c = path.join(o, "VarGroupInfo.json"),
    i = WriteJson(c, r);
  return i;
}
(router.post("/submitAddVarGroup", function (r, e) {
  r.query = pubInter.EscapeAllData(r.query);
  const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
  let t = pathFunc.join(s, r.query.ProjectID, "project");
  if (global.productType == PRODUCTKF36) var c = pathFunc.join(t, "VarGroupInfo.json");
  else var c = pathFunc.join(t, "VarGroupInfo.json");
  let i = ReadJson(c);
  if (i.Error) {
    e.send("\u8BFB\u53D6" + c + " \u5931\u8D25\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A" + i.ErrorDesc);
    return;
  }
  let g = r.query.GroupName,
    a = r.query.GroupID,
    n = r.body.submitDatas,
    d = "\u9ED8\u8BA4\u7EC4\u540D",
    l = "\u9ED8\u8BA4\u63CF\u8FF0";
  for (var v = 0; v < n.rows.length; v++) {
    if (n.rows[v].code == "TagGroupName") {
      if (n.rows[v].value == "\u53D8\u91CF" || n.rows[v].value == "root") {
        (e.send('\u53D8\u91CF\u7EC4\u540D\u79F0\u4E0D\u80FD\u547D\u540D\u4E3A"\u53D8\u91CF"\u6216\u8005"root"'),
          VarLogManagerObj.traceLog(VarManagerName, "Leave post submitAddVarGroup"));
        return;
      }
      d = n.rows[v].value;
    }
    n.rows[v].code == "Description" && (l = n.rows[v].value);
  }
  var D = MakeVarGroupID(t);
  function f(T, m, b, y, G) {
    for (var V = !1, C = 0; C < T.length; C++)
      if (T[C].TagGroupID == b || T[C].TagGroupName == m) {
        let A = T[C].TagObjectList.find(function (E) {
            return E.TagGroupName == y;
          }),
          J = T.find(function (E) {
            return E.TagGroupName == y;
          });
        if (A != null || J != null) return '\u53D8\u91CF\u7EC4"' + y + '"\u5DF2\u5B58\u5728';
        var w = new Object();
        ((w.TagGroupID = D),
          (w.TagGroupName = y),
          (w.Description = G),
          (w.TagObjectList = []),
          T[C].TagObjectList || (T[C].TagObjectList = []),
          T[C].TagObjectList.push(w),
          (V = !0));
      } else {
        if (T[C].TagGroupName == y) return '\u53D8\u91CF\u7EC4"' + y + '"\u5DF2\u5B58\u5728';
        if (T[C].TagObjectList && T[C].TagObjectList.length != 0) {
          var M = f(T[C].TagObjectList, m, b, y, G);
          if (M != "Not found") return M;
        }
      }
    return V ? "OK" : "Not found";
  }
  function p(T, m) {
    function b(y, G) {
      for (let V = 0; V < y.length; V++) {
        if (y[V].TagGroupID == G) return !0;
        if (y[V].TagGroupList && y[V].TagGroupList.length > 0) {
          let C = b(y[V].TagGroupList, G);
          if (C) return C;
        }
      }
      return !1;
    }
    for (let y = 0; y < T.length; y++)
      if (T[y].TagGroupID == m || (T[y].TagObjectList.length > 0 && b(T[y].TagObjectList, m))) return y;
    return -1;
  }
  var h = new Object();
  if (a == -1 || g == "root" || g == "\u53D8\u91CF") {
    if (
      i.TagGroupList.filter(function (b) {
        return b.TagGroupName == d;
      }).length > 0
    ) {
      e.send('\u53D8\u91CF\u7EC4"' + d + '"\u5DF2\u5B58\u5728');
      return;
    }
    let m = new Object();
    ((m.TagGroupID = D),
      (m.TagGroupName = d),
      (m.Description = l),
      (m.TagObjectList = []),
      i.TagGroupList.push(m));
  } else {
    let T = p(i.TagGroupList, a);
    var u = f([i.TagGroupList[T]], g, a, d, l);
    if (u != "OK") {
      (e.send(u), VarLogManagerObj.traceLog(VarManagerName, "Leave post submitAddVarGroup"));
      return;
    }
  }
  delete i.Error;
  var I = WriteJson(c, i);
  (e.send(I), VarLogManagerObj.traceLog(VarManagerName, "Leave post submitAddVarGroup"));
}),
  router.post("/editVarGroupProperty", function (r, e) {
    (VarLogManagerObj.traceLog(VarManagerName, "Enter post editVarGroupProperty"),
      (r.query = pubInter.EscapeAllData(r.query)));
    let o = r.query.ProjectID;
    const t = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
    var c = path.join(t, r.query.ProjectID, "project");
    let i = r.query.VarGroupID,
      g = pubInter.EscapeAllData(r.body),
      a = "";
    (global.productType == PRODUCTKF36, (a = pathFunc.join(c, "VarGroupInfo.json")));
    var n = ReadJson(a);
    if (n.Error) {
      (e.send("\u8BFB\u53D6" + a + "\u5931\u8D25\u3002\u9519\u8BEF\u539F\u56E0\uFF1A" + n.ErrorDesc),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post editVarGroupProperty"));
      return;
    }
    var d = "",
      l = "";
    function v(h, u, I) {
      let T = "";
      I.code == "GroupName" || I.code == "GroupID" ? (T = "Tag" + I.code) : (T = I.code);
      for (var m = 0; m < h.length; m++) {
        if (T == "TagGroupName" && h[m].TagGroupName == I.value) return "\u53D8\u91CF\u7EC4\u91CD\u540D";
        if (h[m].TagGroupID == u)
          (T == "TagGroupName" && h[m][T] != I.value && ((d = h[m][T]), (l = I.value)), (h[m][T] = I.value));
        else if (h[m].TagObjectList && h[m].TagObjectList.length != 0) {
          let b = v(h[m].TagObjectList, u, I);
          if (b != "OK") return b;
        }
      }
      return "OK";
    }
    let D = v(n.TagGroupList, i, g);
    if (D != "OK") {
      e.send(D);
      return;
    }
    if (l == "\u53D8\u91CF" || l == "root") {
      e.send('\u53D8\u91CF\u7EC4\u540D\u79F0\u4E0D\u80FD\u547D\u540D\u4E3A"\u53D8\u91CF"\u6216\u8005"root"');
      return;
    }
    delete n.Error;
    var f = WriteJson(a, n);
    if (f != "OK") {
      (e.send(f), VarLogManagerObj.traceLog(VarManagerName, "Leave post editVarGroupProperty"));
      return;
    }
    if (l != d) {
      let h = "";
      (global.productType == PRODUCTKF36, (h = pathFunc.join(c, "VarInfo.json")));
      var p = ReadJson(h);
      if (p.Error) {
        (e.send(p.ErrorDesc), VarLogManagerObj.traceLog(VarManagerName, "Leave post editVarGroupProperty"));
        return;
      }
      for (let u = 0; u < p.TagList.length; u++) p.TagList[u].TagGroup == d && (p.TagList[u].TagGroup = l);
      ((f = WriteJson(h, p)), e.send(f));
    }
    VarLogManagerObj.traceLog(VarManagerName, "Leave post editVarGroupProperty");
  }),
  router.post("/deleteVarGroup", function (r, e) {
    r.query = pubInter.EscapeAllData(r.query);
    const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
    let t = pathFunc.join(s, r.query.ProjectID, "project");
    if (global.productType == PRODUCTKF36) var c = pathFunc.join(t, "VarGroupInfo.json");
    else var c = pathFunc.join(t, "VarGroupInfo.json");
    var i = {};
    ((i.err = !1), (i.data = "OK"));
    let g = ReadJson(c);
    if (g.Error) {
      ((i.err = !0),
        (i.data = g.ErrorDesc),
        e.send(JSON.stringify(i)),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteVarGroup"));
      return;
    }
    if (g.TagGroupList == null) {
      ((i.err = !0),
        (i.data =
          c + "\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u9519\u8BEF\u539F\u56E0\uFF1A\u7F3A\u5C11TagGroupList"),
        e.send(JSON.stringify(i)),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteVarGroup"));
      return;
    }
    let a = r.query.GroupName,
      n = r.query.GroupID;
    if (global.productType == PRODUCTKF36) var d = pathFunc.join(t, "VarInfo.json");
    else var d = pathFunc.join(t, "VarInfo.json");
    let l = ReadJson(d);
    if (l.Error) {
      ((i.err = !0), (i.data = l.ErrorDesc), e.send(JSON.stringify(i)));
      return;
    }
    let v = l.TagList,
      D = v.length;
    var f = recursionVarGroupDelete(g.TagGroupList, a, n, v);
    if (f != "OK") {
      ((i.err = !0),
        (i.data = "\u5220\u9664\u53D8\u91CF\u7EC4" + a + "\u5931\u8D25.\u539F\u56E0\uFF1A" + f),
        e.send(JSON.stringify(i)),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteVarGroup"));
      return;
    }
    let p = v.length,
      h = D - p;
    delete g.Error;
    var u = WriteJson(c, g);
    if (u != "OK") {
      ((i.err = !0), (i.data = u), e.send(JSON.stringify(i)));
      return;
    }
    if (((u = WriteJson(d, l)), u != "OK")) {
      ((i.err = !0), (i.data = u), e.send(JSON.stringify(i)));
      return;
    }
    if (global.productType == PRODUCTKF36) var I = pathFunc.join(t, "ProjectPorpertyInfo.json");
    else var I = pathFunc.join(t, "/ProjectPorpertyInfo.json");
    let T = ReadJson(I);
    if (T.Error) {
      ((i.err = !0), (i.data = I + ":" + T.ErrorDesc), e.send(JSON.stringify(i)));
      return;
    }
    (T.TagPointsNum != null && (T.TagPointsNum -= h),
      (u = WriteJson(I, T)),
      u != "OK" && ((i.err = !0), (i.data = u)),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post deleteVarGroup"),
      e.send(JSON.stringify(i)));
  }));
function recursionVarGroupDelete(r, e, o, s) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function recursionVarGroupDelete");
  for (var t = 0; t < r.length; t++)
    if (
      (r[t].TagGroupID != null && r[t].TagGroupID == o) ||
      (r[t].TagGroupName != null && r[t].TagGroupName == e)
    ) {
      let i = r[t].TagObjectList;
      return (
        delVarInGroup(s, i),
        r.splice(t, 1),
        VarLogManagerObj.traceLog(VarManagerName, "Leave function recursionVarGroupDelete"),
        "OK"
      );
    } else if (r[t].TagObjectList && r[t].TagObjectList.length != 0) {
      var c = recursionVarGroupDelete(r[t].TagObjectList, e, o, s);
      if (c != "Not found")
        return (VarLogManagerObj.traceLog(VarManagerName, "Leave function recursionVarGroupDelete"), c);
    }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function recursionVarGroupDelete"), "Not found");
}
function delVarInGroup(r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function delVarInGroup");
  for (let o = r.length - 1; o >= 0; o--)
    if (r[o].TagType != 0) {
      for (let s = 0; s < e.length; s++)
        if (e[s].TagID != null && r[o].TagID == e[s].TagID) {
          (r.splice(o, 1), e.splice(s, 1));
          break;
        } else if (e[s].TagGroupID != null) {
          if (e[s].TagObjectList.length == 0) continue;
          let t = r.length;
          if (
            (delVarInGroup(r, e[s].TagObjectList),
            t != r.length && t - r.length > 1 && (o -= t - r.length - 1),
            t - r.length > 0)
          )
            break;
        }
      if (e.length == 0) {
        VarLogManagerObj.traceLog(VarManagerName, "Leave function delVarInGroup");
        return;
      }
    }
  VarLogManagerObj.traceLog(VarManagerName, "Leave function delVarInGroup");
}
function delFileAndDir(r) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter function delFileAndDir");
  var e = [];
  (fs.existsSync(r) &&
    ((e = fs.readdirSync(r)),
    e.forEach(function (o, s) {
      var t = r + "/" + o;
      fs.statSync(t).isDirectory() ? delFileAndDir(t) : fs.unlinkSync(t);
    }),
    fs.rmdirSync(r)),
    VarLogManagerObj.traceLog(VarManagerName, "Leave function delFileAndDir"));
}
function makeDirSync(r) {
  if ((VarLogManagerObj.traceLog(VarManagerName, "Enter function delFileAndDir"), fs.existsSync(r))) return !0;
  if (makeDirSync(path.dirname(r))) {
    try {
      fs.mkdirSync(r);
    } catch {
      return (VarLogManagerObj.traceLog(VarManagerName, "Leave function delFileAndDir"), !1);
    }
    return (VarLogManagerObj.traceLog(VarManagerName, "Leave function delFileAndDir"), !0);
  } else return (VarLogManagerObj.traceLog(VarManagerName, "Leave function delFileAndDir"), !1);
}
(router.post("/exportCollectTag", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post exportCollectTag");
  const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
  r.query = pubInter.EscapeAllData(r.query);
  let t = r.query.ProjectID;
  var c = path.join(s, t, "project");
  let i = r.query.ProjectName,
    g = "";
  (global.productType == PRODUCTKF36, (g = pathFunc.join(c, "VarInfo.json")));
  let a = r.query.SystemType,
    n = r.query.Type;
  delFileAndDir(global.exportPath + "/var");
  let d = global.exportPath + "/var";
  var l = {};
  if (((l.Error = !1), !makeDirSync(d))) {
    ((l.Error = !0),
      (l.data = "\u521B\u5EFA" + d + "\u76EE\u5F55\u5931\u8D25"),
      e.send(l),
      VarLogManagerObj.errorLog(VarManagerName, l.data));
    return;
  }
  var D = [],
    f = ReadJson(g);
  if (f.Error) {
    ((l.Error = !0),
      (l.data = "\u8BFB\u53D6" + g + "\u5931\u8D25\u3002\u9519\u8BEF\u539F\u56E0\uFF1A" + f.ErrorDesc),
      e.send(l),
      VarLogManagerObj.errorLog(VarManagerName, l.data));
    return;
  }
  if (r.query.AllExportFlag == "true") {
    var p = [];
    for (let T = 0; T < f.TagList.length; T++)
      f.TagList[T].TagType == KVIO_TAG_TYPE_USER && p.push(f.TagList[T].TagName);
  } else var p = pubInter.EscapeAllData(r.body.ExportTagList);
  let h = path.join(c, "/VarGroupInfo.json");
  var u = {};
  if (((u = ReadJson(h)), u.Error)) {
    ((l.Error = !0), (l.data = h + ":" + u.ErrorDesc), e.send(l));
    return;
  } else if (u.TagGroupList == null) {
    ((l.Error = !0),
      (l.data = h + ":\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11TagGroupList"),
      e.send(l));
    return;
  }
  for (let T = 0; T < p.length; T++) {
    let m = !1;
    for (let b = 0; b < f.TagList.length; b++)
      if (f.TagList[b].TagName == p[T]) {
        let y = getOneDevInfo(i, t, c, f.TagList[b].DeviceName);
        if (y.ErrMsg != "") {
          ((l.Error = !0), (l.data = y.ErrMsg), e.send(l), VarLogManagerObj.errorLog(VarManagerName, l.data));
          return;
        }
        ((f.TagList[b].DriverName = y.DeviceInfo.DriverName),
          (f.TagList[b].DeviceSeries = y.DeviceInfo.DriverSeries),
          (f.TagList[b].SystemPlatform = y.DeviceInfo.SystemPlatform),
          (f.TagList[b].TagGroup = getTagGroupPath(u, f.TagList[b].TagGroup)),
          D.push(f.TagList[b]),
          (m = !0));
        break;
      }
    if (!m) {
      ((l.Error = !0), (l.data = "\u53D8\u91CF\uFF1A" + p[T] + " \u4E0D\u5B58\u5728."), e.send(l));
      return;
    }
  }
  if (n == "csv") {
    if (!WriteCsv(D, d + "/Tag.csv", a)) {
      ((l.Error = !0),
        (l.data = "\u5199\u5165csv\u51FA\u9519"),
        e.send(l),
        VarLogManagerObj.errorLog(VarManagerName, l.data));
      return;
    }
    l.data = "var/Tag.csv";
  } else {
    var I = {};
    I.TagList = D;
    let T = WriteJson(d + "/Tag.json", I);
    if (T != "OK") {
      ((l.Error = !0),
        (l.data = "\u5199\u5165json\u51FA\u9519,\u9519\u8BEF\u539F\u56E0\uFF1A" + T),
        e.send(l),
        VarLogManagerObj.errorLog(VarManagerName, l.data));
      return;
    }
    l.data = "var/Tag.json";
  }
  (VarLogManagerObj.traceLog(VarManagerName, "Leave post exportCollectTag"), e.send(l));
}),
  router.post("/exportProTagList", function (r, e) {
    (VarLogManagerObj.traceLog(VarManagerName, "Enter post exportProTagList"),
      (r.query = pubInter.EscapeAllData(r.query)));
    let o = r.query.ProjectID,
      s = r.query.ProjectVersion,
      t = global.sdbPath + "/" + o + "/" + s + "/project/VarInfo.json",
      c = r.query.ProjectName,
      i = __dirname.lastIndexOf("/");
    (platform == "win32" && (i = __dirname.lastIndexOf("\\")), delFileAndDir(global.exportPath + "/var"));
    let g = global.exportPath + "/var";
    var a = {};
    if (((a.Error = !1), !makeDirSync(g))) {
      ((a.Error = !0),
        (a.data = "\u521B\u5EFA" + g + "\u76EE\u5F55\u5931\u8D25"),
        e.send(a),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post exportProTagList"));
      return;
    }
    var d = pubInter.EscapeAllData(r.body.ExportTagList),
      l = [],
      v = ReadJson(t);
    if (v.Error) {
      ((a.Error = !0),
        (a.data = "\u8BFB\u53D6" + t + "\u5931\u8D25\u3002\u9519\u8BEF\u539F\u56E0\uFF1A" + v.ErrorDesc),
        e.send(a),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post exportProTagList"));
      return;
    }
    for (let p = 0; p < v.TagList.length; p++)
      for (let h = 0; h < d.length; h++)
        if (v.TagList[p].TagName == d[h]) {
          let u = getOneDevInfo(c, o, s, v.TagList[p].DeviceName);
          if (u.ErrMsg != "") {
            ((a.Error = !0),
              (a.data = u.ErrMsg),
              e.send(a),
              VarLogManagerObj.traceLog(VarManagerName, "Leave post exportProTagList"));
            return;
          }
          ((v.TagList[p].ChannelDriver = u.DeviceInfo.DriverName), l.push(v.TagList[p]));
          break;
        }
    var D = {};
    ((D.sourceName = c), (D.objectlist = []));
    for (let p = 0; p < l.length; p++) {
      let h = {};
      ((h.n = l[p].TagName),
        (h.d = l[p].Description),
        (h.g = l[p].TagGroup),
        (h.t = GetDataType2(l[p].TagDataType)),
        (h.o = ""),
        D.objectlist.push(h));
    }
    let f = WriteJson(g + "/Tag.json", D);
    if (f != "OK") {
      ((a.Error = !0),
        (a.data = f),
        e.send(a),
        VarLogManagerObj.traceLog(VarManagerName, "Leave post exportProTagList"));
      return;
    }
    ((a.data = "/var/Tag.json"),
      VarLogManagerObj.traceLog(VarManagerName, "Leave post exportProTagList"),
      e.send(a));
  }));
function WriteCsv(r, e, o) {
  if (
    (VarLogManagerObj.traceLog(VarManagerName, "Enter function WriteCsv"), typeof r != "object" || r.length == 0)
  )
    return (VarLogManagerObj.traceLog(VarManagerName, "Leave function WriteCsv"), !1);
  let s = Object.keys(r[0]);
  const c = new Json2csvParser({ fields: s }).parse(r);
  var i;
  o == 1 ? (i = iconv.encode(c, "GBK")) : (i = c);
  try {
    fs.writeFileSync(e, i);
  } catch (g) {
    return (console.error(g.message), !1);
  }
  return (VarLogManagerObj.traceLog(VarManagerName, "Leave function WriteCsv"), !0);
}
router.post("/ImportCollectTag", function (r, e) {
  VarLogManagerObj.traceLog(VarManagerName, "Enter post ImportCollectTag");
  const s = tenantManager.getProjectGroupService(r.headers.tenant_id).dataStore.tenantDir;
  let t = path.join(s, r.query.ProjectID, "project");
  var c = new Date().getTime();
  const i = new formidable.IncomingForm();
  ((i.keepExtensions = !0),
    (i.maxFieldsSize = 500 * 1024 * 1024),
    (r.query = pubInter.EscapeAllData(r.query)),
    i.parse(r, async function (g, a, n) {
      if (g) throw g;
      let d = n.uploadDatas.path,
        l = fs.readFileSync(d),
        v = r.query.ProjectID,
        D = r.query.ProjectName,
        f = "";
      f = pathFunc.join(t, "VarInfo.json");
      var p = ReadJson(f);
      let h = p.DAVAR.length + p.OPCVAR.length + p.TagList.length;
      if (p.Error) {
        (e.send(f + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u539F\u56E0\uFF1A" + p.ErrorDesc),
          VarLogManagerObj.errorLog(
            VarManagerName,
            f + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u539F\u56E0\uFF1A" + p.ErrorDesc,
          ));
        return;
      }
      if (p.TagList == null) {
        (e.send(f + '\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11"TagList"'),
          VarLogManagerObj.errorLog(VarManagerName, f + '\u683C\u5F0F\u9519\u8BEF\uFF0C\u7F3A\u5C11"TagList"'));
        return;
      }
      delete p.Error;
      var u = {};
      if (r.query.Type == "csv") {
        if (((u.TagList = []), r.query.SystemType == 1)) {
          let k = l;
          l = iconv.decode(k, "utf8");
        } else l = l.toString();
        let L = `
`;
        l.indexOf(`\r
`) != -1 &&
          (L = `\r
`);
        let P = l.split(L);
        var I = [];
        for (let k = 0; k < P.length; k++) {
          let S = P[k].split(","),
            U = {};
          if (S[0] != "") {
            for (let z = 0; z < S.length; z++)
              k == 0
                ? (S[z].charAt(0) == '"' &&
                    S[z].charAt(S[z].length - 1) == '"' &&
                    (S[z] = S[z].substring(1, S[z].length - 1)),
                  I.push(S[z]))
                : (U[I[z]] = S[z]);
            k > 0 && u.TagList.push(U);
          }
        }
      } else if (((u = JSON.parse(l.toString())), u.TagList == null)) {
        (e.send('\u5BFC\u5165\u6587\u4EF6\u7684\u683C\u5F0F\u4E0D\u6B63\u786E\uFF0C\u7F3A\u5C11"TagList"'),
          VarLogManagerObj.errorLog(
            VarManagerName,
            '\u5BFC\u5165\u6587\u4EF6\u7684\u683C\u5F0F\u4E0D\u6B63\u786E\uFF0C\u7F3A\u5C11"TagList"',
          ));
        return;
      }
      if (h + u.TagList.length > 2e4)
        return e.send("\u5DE5\u7A0B\u53D8\u91CF\u6570\u91CF\u8D85\u51FA\u70B9\u6570\u9650\u5236");
      for (let L = 0; L < u.TagList.length; L++) {
        let P = u.TagList[L].TagName;
        for (let k = 0; k < u.TagList.length; k++)
          if (k != L && P == u.TagList[k].TagName) {
            let S =
              "\u5931\u8D25\uFF0C\u6587\u4EF6\u4E2D\u542B\u6709\u540D\u79F0\u91CD\u590D\u53D8\u91CF:" +
              P +
              "\uFF0C\u8BF7\u4FEE\u6539\uFF01";
            e.send(S);
            return;
          }
      }
      let T = pathFunc.join(t, "DeviceInfo.json");
      var m = ReadJson(T);
      if (m.Error) {
        (e.send(T + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + m.ErrorDesc),
          VarLogManagerObj.errorLog(
            VarManagerName,
            T + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + m.ErrorDesc,
          ));
        return;
      }
      let b = pathFunc.join(t, "VarGroupInfo.json");
      var y = ReadJson(b);
      if (y.Error) {
        (e.send(b + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + y.ErrorDesc),
          VarLogManagerObj.errorLog(
            VarManagerName,
            b + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + y.ErrorDesc,
          ));
        return;
      }
      let G = pathFunc.join(t, "NonlinearInfo.json");
      var V = ReadJson(G);
      if (V.Error) {
        (e.send(G + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + V.ErrorDesc),
          VarLogManagerObj.errorLog(
            VarManagerName,
            G + "\u8BFB\u53D6\u5931\u8D25\uFF0C\u5931\u8D25\u539F\u56E0\uFF1A" + V.ErrorDesc,
          ));
        return;
      }
      var C = "";
      let w = MakeVarID(D, v, t),
        M = MakeVarID1(D, v, t),
        A = MakeVarID2(D, v, t),
        J = Math.max(w, M, A),
        E = pathFunc.join(t, "ProjectPorpertyInfo.json"),
        j = ReadJson(E);
      if (j.Error) {
        e.send(E + "\u6587\u4EF6\u683C\u5F0F\u9519\u8BEF");
        return;
      }
      if (global.productType == PRODUCTKF36)
        var N = [
          "TagID",
          "TagName",
          "Description",
          "TagGroup",
          "DeviceName",
          "RegName",
          "RegAddress",
          "RegDataType",
          "TagDataType",
          "AccessType",
          "CollectTimeInterval",
          "DataConvertType",
          "MaxRawValue",
          "MinRawValue",
          "MaxValue",
          "MinValue",
          "DataCleaningType",
          "DataCleaningUpperLimit",
          "DataCleaningLowerLimit",
          "ChangeRate",
          "DeadbandRate",
          "TagType",
          "ChannelDriver",
          "DriverName",
          "DeviceSeries",
          "SystemPlatform",
          "NonLinearName",
          "DataConvertDeviation",
          "DataConvertCoefficient",
          "RedunDeviceID",
          "StorEnable",
          "StorMode",
          "StorCycle",
          "UaTrans",
          "DaTrans",
          "MqTrans",
          "MqInter",
          "SpaceTimeName",
          "SpaceTimeTagName",
          "TagNanoId",
        ];
      else
        var N = [
          "TagName",
          "Description",
          "TagGroup",
          "DeviceName",
          "RegName",
          "RegAddress",
          "TagDataType",
          "RegDataType",
          "AccessType",
          "CollectTimeInterval",
          "CollectControl",
          "Enable",
          "CollectOffect",
          "ForceWrite",
          "DataConvertType",
          "MaxRawValue",
          "MinRawValue",
          "MaxValue",
          "MinValue",
          "NonLinearName",
          "Unit",
          "DataFilterEnable",
          "DeadbandRate",
          "HisRecordMode",
          "HisInterval",
          "TagType",
          "DeviceID",
          "ChannelDriver",
          "ChannelName",
          "DeviceSeries",
          "DeviceSeriesType",
          "TagID",
          "TagExtID",
        ];
      let O = [];
      for (let L = 0; L < u.TagList.length; L++) {
        let P = 0;
        for (P = 0; P < N.length; P++)
          if (u.TagList[L][N[P]] == null)
            if (["StorEnable", "RedunDeviceID", "UaTrans", "DaTrans", "MqTrans", "MqInter"].indexOf(N[P]) != -1)
              u.TagList[L][N[P]] = N[P] == "MqTrans" ? 1 : 0;
            else {
              C += u.TagList[L].TagName + "\u5B57\u6BB5\u4E0D\u5168\uFF0C\u7F3A\u5C11" + N[P] + "; ";
              break;
            }
          else
            N[P] != "TagName" &&
            N[P] != "Description" &&
            N[P] != "DeviceName" &&
            N[P] != "TagGroup" &&
            N[P] != "RegName" &&
            N[P] != "RegAddress" &&
            N[P] != "NonLinearName" &&
            N[P] != "ChannelDriver" &&
            N[P] != "DriverName" &&
            N[P] != "ChannelName" &&
            N[P] != "DeviceSeries" &&
            N[P] != "Unit" &&
            N[P] != "SystemPlatform" &&
            N[P] != "SpaceTimeName" &&
            N[P] != "SpaceTimeTagName" &&
            N[P] != "TagNanoId" &&
            typeof u.TagList[L][N[P]] == "string"
              ? (u.TagList[L][N[P]] = parseFloat(u.TagList[L][N[P]]))
              : typeof u.TagList[L][N[P]] == "string" &&
                u.TagList[L][N[P]].charAt(0) == '"' &&
                u.TagList[L][N[P]].charAt(u.TagList[L][N[P]].length - 1) == '"' &&
                (u.TagList[L][N[P]] = u.TagList[L][N[P]].substring(1, u.TagList[L][N[P]].length - 1));
        if (P < N.length && r.query.Type == "csv") break;
        if (/[^\w\u4e00-\u9fa5]+/g.test(u.TagList[L].TagName)) {
          C += " \u7B2C" + Number(L + 1) + "\u4E2A\u53D8\u91CF\u540D\u79F0\u542B\u6709\u975E\u6CD5\u5B57\u7B26; ";
          continue;
        }
        if (/[,::+*\/%&!~|^<>={\[\]().'"\\?`]/.test(u.TagList[L].TagName)) {
          C += " \u7B2C" + Number(L + 1) + "\u4E2A\u53D8\u91CF\u540D\u79F0\u542B\u6709\u975E\u6CD5\u5B57\u7B26; ";
          continue;
        }
        if (
          u.TagList[L].NonLinearName != "" &&
          !V.NonlinearTableList.find(function (K) {
            return K.TableName == u.TagList[L].NonLinearName && u.TagList[L].NonLinearName != null;
          })
        ) {
          C += " \u7B2C" + Number(L + 1) + "\u4E2A\u53D8\u91CF\u975E\u7EBF\u6027\u8868\u4E0D\u5B58\u5728; ";
          continue;
        }
        var F = varCheckObj.varSingleCheck(u.TagList[L], r.query.SystemPlatform);
        if (F.error) {
          C += " \u7B2C" + Number(L + 1) + "\u4E2A\u53D8\u91CF" + F.info + " ";
          continue;
        }
        var B = p.TagList.find(function (K) {
          return K.TagName == u.TagList[L].TagName;
        });
        if (B != null) {
          C += u.TagList[L].TagName + "\u5DF2\u7ECF\u5B58\u5728; ";
          continue;
        }
        let S = u.TagList[L].ChannelDriver,
          U = u.TagList[L].DeviceName,
          z = u.TagList[L].DeviceSeries;
        var $ = m.DeviceList.find(function (K) {
          return K.DeviceName == U && K.DriverName == S && K.DriverSeries == z;
        });
        if ($ == null) {
          C +=
            u.TagList[L].TagName +
            `\u7684\u8BBE\u5907\u6216\u9A71\u52A8\u4E0D\u5B58\u5728
`;
          continue;
        }
        u.TagList[L].DeviceID = $.DeviceID;
        let q = getOneDevInfo(D, v, t, u.TagList[L].DeviceName),
          ee = "",
          Z = "";
        if (
          (global.productType == PRODUCTKF36
            ? ((Z = pathFunc.join(t, "Driver/")),
              (ee =
                "./Driver/" +
                q.DeviceInfo.SystemPlatform +
                "/" +
                q.DeviceInfo.OsType +
                "/" +
                q.DeviceInfo.DeviceProvider +
                "/" +
                q.DeviceInfo.DriverName +
                "/" +
                q.DeviceInfo.DriverVersion +
                "/" +
                q.DeviceInfo.DriverName +
                ".xml"))
            : ((Z = global.sdbPath + "/" + D + "/Driver/"),
              (ee = global.sdbPath + "/" + D + "/Driver/" + S + ".xml")),
          j.OsType == "Windows"
            ? (Z = pathFunc.join(Z, S + ".dll"))
            : q.DeviceInfo.DriverVersion == "66.1.1.1" || q.DeviceInfo.DriverVersion == null
              ? (Z += "lib" + S + ".so")
              : (Z += "lib" + S + ".so." + q.DeviceInfo.DriverVersion),
          !fs.existsSync(ee) || !fs.existsSync(Z))
        ) {
          C += u.TagList[L].TagName + "\u7684\u9A71\u52A8" + S + "\u6587\u4EF6\u4E0D\u5B58\u5728; ";
          continue;
        }
        KingConfigModuleJs.setXmlPath(ee);
        var X = {};
        ((X.nAccessMode = u.TagList[L].AccessType),
          (X.nDataType = u.TagList[L].RegDataType),
          (X.reserved = new Array()),
          (X.reserved[0] = 0),
          (X.reserved[1] = 0));
        var _ = {
            wVarID: { value: 0 },
            wVarType: { value: 0 },
            szVarName: { value: "" },
            nDeviceIndex: { value: 0 },
            nUnitNo: { value: 0 },
            pDevAddr: { nDevAddr: 0, sDevAddr: "" },
            pszRegName: { value: "" },
            nRegType: { value: 0 },
            nSubType: { value: 0 },
            nSubType1: { value: 0 },
            nSubType2: { value: 0 },
            nNo: { value: 0 },
            nDataType: { value: 0 },
            nAccessMode: { value: 0 },
            pComThread: { value: "" },
            nTimerCount: { value: 0 },
            nFrequency: { value: 0 },
            maxRaw: { value: "" },
            minRaw: { value: "" },
            bConvertion: { value: 0 },
            isBad: { value: 0 },
            isUnvalid: { value: 0 },
          },
          Y = {};
        ((X.szRegister = u.TagList[L].RegAddress),
          (X.szDevName = u.TagList[L].DeviceName),
          X.szRegister.indexOf(u.TagList[L].RegName) != 0 &&
            ((X.szRegister = u.TagList[L].RegName + X.szRegister), (u.TagList[L].RegAddress = X.szRegister)));
        let re = "";
        for (let K = 0; K < z.length; K++) {
          let Q = z[K];
          Q == "(" ? (re += "LB") : Q == ")" ? (re += "RB") : (re += Q);
        }
        if ($.isConfig === !1) {
          let K = await KingConfigModuleJs.getRegType(u.TagList[L].DeviceSeries, u.TagList[L].RegName);
          if (K < 0) {
            e.send(
              "\u8BE5\u9A71\u52A8xml\u6587\u4EF6\u683C\u5F0F\u6216\u5185\u5BB9\u6709\u9519\u8BEF\uFF0C\u9519\u8BEF\u7801:" +
                K,
            );
            return;
          }
          ((u.TagList[L].TagID = J + L),
            (u.TagList[L].VarPlcInfo = u.TagList[L].RegAddress + ";0;0;" + u.TagList[L].RegName + ";" + K));
        } else {
          let K = { value: 0 },
            Q = KingConfigModule.LoadXmlFile(K, ee, S, re);
          if (!Q) {
            e.send(
              "\u52A0\u8F7DXML\u6587\u4EF6\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
                K.value +
                " " +
                objConfigErrMsg[K.value],
            );
            return;
          }
          let ae = { value: 0 };
          if (((Q = KingConfigModule.getRegisters(K, [], ae, S, re)), !Q)) {
            ((C +=
              "\u8BE5\u53D8\u91CF(" +
              strTagName +
              ")\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
              K.value +
              " " +
              objConfigErrMsg[K.value]),
              (nVarCount = L));
            continue;
          }
          let te = KingConfigModule.checkUserVar(K, X, _, S, re);
          if (((te = u.TagList[L].ChannelDriver == "CodeSys_Link" ? 1 : te), te == 0)) {
            C +=
              u.TagList[L].TagName +
              "\u6821\u9A8C\u5931\u8D25\uFF0C\u9519\u8BEF\u7801\uFF1A" +
              objConfigErrMsg[Y.nErrCode] +
              "; ";
            continue;
          }
          ((u.TagList[L].TagID = J + L),
            (_.nNo =
              u.TagList[L].ChannelDriver == "CodeSys_Link"
                ? u.TagList[L].RegAddress.substr(u.TagList[L].RegAddress.indexOf(".") + 1)
                : _.nNo.value),
            (u.TagList[L].VarPlcInfo =
              _.nNo +
              ";" +
              _.nSubType1 +
              ";" +
              _.nSubType2 +
              ";" +
              u.TagList[L].RegName +
              ";" +
              _.nRegType.value));
        }
        if (checkAndCreateNewTagGroup(y, u.TagList[L].TagGroup, t) === !1) {
          C += "\u5BFC\u5165\u53D8\u91CF\u8DEF\u5F84\u8D85\u51FA\u9650\u5236";
          break;
        }
        if (u.TagList[L].TagGroup != "\u53D8\u91CF" && u.TagList[L].TagGroup != "root") {
          let K = function (ae) {
            return ae.split(".").filter((te) => te.length > 0);
          };
          var H = K;
          const Q = K(u.TagList[L].TagGroup);
          if (Q.length == 0) return "OK";
          u.TagList[L].TagGroup = Q[Q.length - 1];
        }
        if (
          u.TagList[L].TagGroup != "\u53D8\u91CF" &&
          u.TagList[L].TagGroup != "root" &&
          recursionVarAdd(y.TagGroupList, u.TagList[L].TagGroup, u.TagList[L].TagID, u.TagList[L].TagName) != "OK"
        ) {
          C += "\u8BE5\u53D8\u91CF\u7EC4(" + r.query.TagGroup + ")\u672A\u627E\u5230; ";
          continue;
        }
        (p.TagList.push(u.TagList[L]),
          console.log("\u5DF2\u7ECF\u5BFC\u5165" + (L + 1) + "\u4E2A\u53D8\u91CF"),
          O.push(u.TagList[L].TagID));
      }
      let R = WriteJson(f, p);
      if (R != "OK") {
        (VarLogManagerObj.errorLog(VarManagerName, R), e.send(R));
        return;
      }
      ((R = WriteJson(b, y)),
        R != "OK"
          ? e.send(R)
          : C != ""
            ? (VarLogManagerObj.errorLog(VarManagerName, C), e.send({ code: C, ids: O }))
            : (VarLogManagerObj.traceLog(VarManagerName, "Async Leave post ImportCollectTag"),
              e.send({ code: "OK", ids: O })));
      var W = new Date().getTime();
      console.log("\u5BFC\u5165\u8FC7\u7A0B\u82B1\u8D39\u65F6\u95F4" + (W - c) / 1e3 + "s");
    }),
    VarLogManagerObj.traceLog(VarManagerName, "Leave post ImportCollectTag"));
});
var nScheduleCount = 0;
(router.post("/getTagSchedule", function (r, e) {
  (nScheduleCount++,
    fs.existsSync("temp.txt")
      ? fs.readFile("temp.txt", "utf-8", function (o, s) {
          if (o) {
            e.send(o.message);
            return;
          }
          e.send(s);
        })
      : setTimeout(() => {
          fs.existsSync("temp.txt")
            ? fs.readFile("temp.txt", "utf-8", function (o, s) {
                if (o) {
                  e.send(o.message);
                  return;
                }
                e.send(s);
              })
            : e.send("100");
        }, 500));
}),
  router.post("/quickMatch", function (r, e) {
    let o = r.query.ProjectID,
      s = r.query.ProjectVersion,
      t = pubInter.joinPath(o, s, "") + "/VarInfo.json",
      c = pubInter.readJson(t);
    var i = { Error: !1, ErrorDesc: "", data: [] };
    if (c.Error) {
      e.send(c);
      return;
    }
    var g = r.body.ObjectInfo,
      a = {};
    for (let f = 0; f < g.length; f++)
      g[f].group == "\u6210\u5458\u5C5E\u6027"
        ? (a.FieldList == null && (a.FieldList = []), a.FieldList.push(g[f]))
        : (a[g[f].field] = g[f].value);
    if (a.FieldList == null) {
      ((i.Error = !0), (i.ErrorDesc = "\u5BF9\u8C61\u5C5E\u6027\u7F3A\u5931\u5B57\u6BB5\u6570\u636E"), e.send(i));
      return;
    }
    var d = "",
      l = "";
    if (
      (a.RelationType == 0
        ? ((d = "RelatetionDevice"), (l = "DeviceName"))
        : ((d = "RelatetionTagGroup"), (l = "TagGroup")),
      a[d] == null || a[d] == "")
    ) {
      ((i.Error = !0), (i.ErrorDesc = "\u7F3A\u5C11" + d + "\u53C2\u6570"), e.send(i));
      return;
    }
    var v = "";
    a.PrefixName && a.PrefixName != "" ? (v = a.PrefixName) : (v = a.ObjectName);
    var D = c.data.TagList;
    for (let f = 0; f < g.length; f++)
      if (g[f].group == "\u6210\u5458\u5C5E\u6027")
        for (let p = 0; p < D.length; p++) {
          let h = D[p].TagName;
          if (h.indexOf(v + "_" + g[f].field) != -1 && D[p][l] == a[d]) {
            g[f].value = h;
            break;
          }
        }
    ((i.data = g), e.send(i));
  }),
  (module.exports = router));
