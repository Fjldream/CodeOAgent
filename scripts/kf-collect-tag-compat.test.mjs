// modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

// modified by jinlong.feng at 2026-12-14 开发助手与智能客户端源码同步
const repository = fileURLToPath(new URL('../', import.meta.url));
const routeDirectory = 'KingFusion3.6_Center/kingdevopscenter/kingioserver/exe/Routes';
const routes = path.join(process.env.KF_CLIENT_INSTALL_ROOT || repository, routeDirectory);
const snapshot = path.join(repository, 'kf-reference', routeDirectory);
const source = readFileSync(process.env.KF_TEST_VAR_ROUTE || path.join(snapshot, 'ProjectVarManage.js'), 'utf8');
const rest = readFileSync(process.env.KF_TEST_REST_ROUTE || path.join(snapshot, 'RestfulManage.js'), 'utf8');
// end
const driverFile = path.join(routes, "KingConfigModule.js");
const hostRequire = createRequire(driverFile);
const properties = JSON.parse(
  readFileSync(path.join(routes, "../Data/config/propertyConfigForKF3.6/VarProperty.json")),
);

function harness(configured = false) {
  const endpoints = {};
  const device = {
    DeviceName: "station",
    DeviceID: 3,
    DriverName: "Melsec_Ethernet",
    DriverSeries: "Q_SERIAL_ETHERNET_ASCII",
    DeviceProvider: "Mitsubishi",
    SystemPlatform: "X86",
    OsType: "Windows",
    DriverVersion: "66.1.1.1",
    isConfig: configured,
  };
  const tags = {
    TagList: [
      {
        TagID: 7,
        TagNanoId: "io_keep",
        TagName: "Press",
        TagType: 2,
        DeviceID: 3,
        DeviceName: "station",
        ChannelDriver: device.DriverName,
        DeviceSeries: device.DriverSeries,
        TagGroup: "root",
        RegName: "D",
        RegAddress: "D15",
        RegDataType: 8,
        TagDataType: 8,
        AccessType: 2,
        CollectTimeInterval: 1000,
        VarPlcInfo: "D15;0;0;D;8",
        RedunDeviceID: 4,
        DriverName: device.DriverName,
        ChannelName: "oldChannel",
        extension: { scaling: [0, 1] },
        UaTrans: 1,
        DaTrans: 1,
        NonLinearName: "Curve",
        DataCleaningType: 4,
      },
      { TagID: 8, TagType: 2, TagName: "Other", TagNanoId: "io_other", RegAddress: "D17" },
    ],
    OPCVAR: [],
    DAVAR: [],
    Error: false,
  };
  const files = {
    "DeviceInfo.json": { DeviceList: [device] },
    "VarGroupInfo.json": { TagGroupList: [] },
    "VarInfo.json": tags,
    "ProjectPorpertyInfo.json": { TagPointsNum: 2 },
    "VarProperty.json": properties,
  };
  let serial = 0;
  const memory = {
    existsSync: () => true,
    readFileSync: (file) => JSON.stringify(files[path.basename(file)]),
    writeFileSync(file, value) {
      if (file !== "temp.txt") files[path.basename(file)] = JSON.parse(value);
    },
  };
  class Public {
    getFileName(file) {
      return path.parse(file).name;
    }
    getOneDevInfo() {
      return { DeviceInfo: device, ErrMsg: "" };
    }
    EscapeAllData(value) {
      return value;
    }
    readJson(file) {
      return { data: structuredClone(files[path.basename(file)]), Error: false };
    }
    convertObjToUpperCase(key) {
      return key[0].toUpperCase() + key.slice(1);
    }
  }
  const module = {};
  runInNewContext(readFileSync(driverFile, "utf8"), {
    module,
    require: (key) => {
      if (key === "./PublicInterface") return Public;
      if (key === "fs") return { readFileSync: (file) => readFileSync(path.resolve(routes, "..", file), "utf8") };
      return hostRequire(key);
    },
  });
  class Check {
    LoadXmlFile() {
      return true;
    }
    getRegisters() {
      return true;
    }
    checkUserVar(err, data, tag) {
      tag.nNo.value = Number(data.szRegister.slice(1));
      tag.nSubType1 = 0;
      tag.nSubType2 = 0;
      tag.nRegType.value = 8;
      return 1;
    }
  }
  const router = {
    use() {},
    get() {},
    delete() {},
    post(name, handler) {
      endpoints[name] = handler;
    },
    put(name, handler) {
      endpoints["PUT " + name] = handler;
    },
  };
  const dependencies = {
    fs: memory,
    path,
    os: hostRequire("os"),
    express: { Router: () => router },
    "body-parser": { json() {}, urlencoded() {} },
    "./PublicInterface": Public,
    "./CheckModule": Check,
    "./KingConfigModule": module.exports,
    "./LogInterface": class {
      traceLog() {}
      errorLog() {}
    },
    nanoid: () => String(++serial),
    "../lib/services/TenantManager": { getProjectGroupService: () => ({ dataStore: { tenantDir: "/sim" } }) },
    "./codeMessage": { REQUEST_SUC: { code: 0, message: "OK" } },
    "./RestfulAPIGateWay": class {
      ProcessAsy(method, url, data) {
        endpoints.submitted = JSON.parse(data.VarInfo).rows;
      }
    },
  };
  const context = () => ({
    __dirname: routes,
    console: { log() {}, time() {}, timeEnd() {} },
    module: {},
    global: { productType: 1, propertyPath: "/config", sdbPath: "/sim" },
    require: (name) => dependencies[name] || class {},
  });
  const api = runInNewContext(
    source + "\n;({WriteJson,ReadJson,GetDataCleanTypeString,GetConvertTypeString})",
    context(),
  );
  const request = {
    headers: { tenant_id: "test" },
    query: { ProjectID: "isolated", ProjectVersion: "1", ProjectName: "demo" },
  };
  const values = {
    TagID: 7,
    TagName: "Press",
    TagGroup: "root",
    DeviceName: "station",
    RegName: "D",
    RegAddress: "15",
    RegDataType: 8,
    TagDataType: 8,
    AccessType: 2,
    CollectTimeInterval: 1000,
    Description: "changed",
    StepSize: 1,
    NameStepSize: 1,
    Number: 1,
  };
  const toRows = (record) => Object.entries(record).map(([key, value]) => ({ key, value }));
  async function edit(changes = {}, batch = false, creating = false) {
    const items = (Array.isArray(changes) ? changes : [changes]).map((change) => ({
      rows: toRows({ ...values, ...change }),
    }));
    const body = batch ? { VarInfos: JSON.stringify(items) } : { VarInfo: JSON.stringify(items[0]) };
    let result;
    const endpoint = creating
      ? "/submitCollectTagProperty"
      : batch
        ? "/editCollectTagPropertyMutiple"
        : "/editCollectTagProperty";
    await endpoints[endpoint](
      { ...request, body },
      {
        send: (value) => {
          result = value;
        },
      },
    );
    await new Promise((resolve) => setImmediate(resolve));
    return result;
  }
  function payload(extra) {
    const restContext = context();
    runInNewContext(rest + '\n;isParaComplete = () => true;getVarGroupName = () => "root";', restContext);
    const body = {
      projectId: "isolated",
      tagId: 7,
      uaTrans: 0,
      daTrans: 0,
      mqTrans: 1,
      mqInter: 1,
      dataCleaningType: 0,
      valueRangeType: 0,
      spaceTimeName: "",
      spaceTimeTagName: "",
      nonLinearName: "",
      ...extra,
    };
    endpoints["PUT /variables"]({ ...request, body }, { send: (value) => assert.fail(JSON.stringify(value)) });
    return Object.fromEntries(endpoints.submitted.map((row) => [row.key, row.value]));
  }
  return { api, files, edit, device, payload, point: () => files["VarInfo.json"].TagList[0] };
}

for (const configured of [false, true])
  for (const batch of [false, true]) {
    test(`旧点编辑不覆盖未提交字段与身份 config=${configured} batch=${batch}`, async () => {
      const h = harness(configured);
      const before = structuredClone(h.point());
      const other = h.files["VarInfo.json"].TagList[1];
      assert.equal(await h.edit({ TagNanoId: "replace", OldTagName: "Press" }, batch), "OK");
      assert.deepEqual(h.point(), {
        ...before,
        Description: "changed",
        VarPlcInfo: configured ? "15;0;0;D;8" : before.VarPlcInfo,
      });
      assert.deepEqual(h.files["VarInfo.json"].TagList[1], other);
      assert.ok(!Object.hasOwn(h.files["VarInfo.json"], "Error"));
      Object.assign(h.point(), { StepSize: "7", NameStepSize: 0, Number: "1" });
      assert.equal(await h.edit({ RegAddress: "21", UaTrans: 0 }, batch), "OK");
      assert.equal(h.point().RegAddress, "D21");
      assert.equal(h.point().VarPlcInfo, configured ? "21;0;0;D;8" : "D21;0;0;D;8");
      assert.equal(h.point().StepSize, "7");
      assert.equal(h.point().NameStepSize, 0);
      assert.equal(h.point().Number, "1");
      assert.equal(h.point().UaTrans, 0);
    });
  }
test("XML 旧点的裸地址、换设备和无效寄存器", async () => {
  const h = harness();
  h.point().VarPlcInfo = "15;0;0;D;8";
  assert.equal(await h.edit({ RegAddress: "39" }), "OK");
  assert.equal(h.point().VarPlcInfo, "39;0;0;D;8");
  const snapshot = structuredClone(h.files["VarInfo.json"]);
  assert.notEqual(await h.edit({ RegName: "NotRegistered" }), "OK");
  assert.deepEqual(h.files["VarInfo.json"], snapshot);
  h.device.DeviceID = 55;
  assert.equal(await h.edit({ RegAddress: "40" }), "OK");
  assert.equal(h.point().RedunDeviceID, 0);
  assert.equal(h.point().DeviceID, 55);
  assert.equal(h.point().TagNanoId, "io_keep");
  assert.ok(!Object.hasOwn(h.point(), "ChannelName"));
});
test("单次创建多点各有独立标识，创建参数和读状态不落入点表", async () => {
  const h = harness();
  const result = await h.edit(
    { TagName: "Flow1", RegAddress: "20.1", Number: 2, StepSize: 3, NameStepSize: 1 },
    false,
    true,
  );
  assert.equal(result?.code, "OK", JSON.stringify(result));
  const table = h.files["VarInfo.json"];
  const added = table.TagList.slice(2);
  assert.equal(added.length, 2);
  assert.deepEqual(
    added.map((row) => row.RegAddress),
    ["D20.1", "D20.4"],
  );
  assert.ok(
    added.every((row) => row.TagNanoId && !("Number" in row || "StepSize" in row || "NameStepSize" in row)),
  );
  assert.notEqual(added[0].TagNanoId, added[1].TagNanoId);
  assert.ok(!("Error" in table));
});
test("仅剔除点表文件的读取状态，不修改内存对象或其他 JSON", () => {
  const h = harness();
  const table = h.api.ReadJson("VarInfo.json");
  h.api.WriteJson("VarInfo.json", table);
  assert.equal(table.Error, false);
  assert.ok(!("Error" in h.files["VarInfo.json"]));
  h.api.WriteJson("other.json", table);
  assert.equal(h.files["other.json"].Error, false);
});
test("原有清洗与转换枚举和 KF3.6 属性模板一致", () => {
  const { api } = harness();
  const text = (name, id) =>
    properties.rows
      .find((row) => row.key === name)
      .editor.options.data.find((row) => row.id === id)
      .text.trim();
  for (const id of [1, 2, 3, 4, 7, 8])
    assert.equal(api.GetDataCleanTypeString(id).ValueRangeType, text("ValueRangeType", id));
  assert.equal(api.GetDataCleanTypeString(5).DataCleaningType, text("DataCleaningType", 5));
  assert.equal(api.GetConvertTypeString(5), text("DataConvertType", 5));
});
test("普通表单保留隐藏配置，显式 API 仍能把配置清零", () => {
  const h = harness();
  const hidden = [
    "SpaceTimeName",
    "SpaceTimeTagName",
    "NonLinearName",
    "DataCleaningType",
    "ValueRangeType",
    "DataCleaningUpperLimit",
    "DataCleaningLowerLimit",
    "ChangeRate",
    "DeadbandRate",
    "UaTrans",
    "DaTrans",
  ];
  const form = h.payload({ preserveHiddenFields: true });
  const explicit = h.payload({ preserveHiddenFields: false });
  for (const key of hidden) {
    assert.ok(!Object.hasOwn(form, key), key);
    assert.ok(Object.hasOwn(explicit, key), key);
  }
  assert.equal(explicit.UaTrans, 0);
  assert.equal(form.TagID, 7);
});
if (process.env.KF_TEST_LEGACY_SDB) {
  test("只读回放已有点表，只替换内存副本的说明，分组使用测试根目录", async (t) => {
    const fixtureRoot = path.resolve(process.env.KF_TEST_LEGACY_SDB);
    const counts = { tables: 0, xml: 0, prefixed: 0, other: 0, ok: 0, bulkOk: 0, untouched: 0 };
    const differences = {};
    const loadJson = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));

    const host = harness(false);
    for (const name of readdirSync(fixtureRoot, { recursive: true })) {
      if (path.basename(name) !== "VarInfo.json") continue;
      counts.tables++;
      const file = path.join(fixtureRoot, name);
      const station = loadJson(path.join(path.dirname(file), "DeviceInfo.json"));
      const table = loadJson(file);
      for (const item of table.TagList) {
        if (item.TagType !== 2) continue;
        const device = station.DeviceList.find((dev) => dev.DeviceID === item.DeviceID);
        if (device?.isConfig !== false) {
          counts.other++;
          continue;
        }
        counts.xml++;
        if (item.VarPlcInfo.split(";")[0] === item.RegAddress) counts.prefixed++;
        for (const key of Object.keys(host.device)) delete host.device[key];
        Object.assign(host.device, device);
        const record = { ...item, TagGroup: "root" };
        const input = {};
        for (const key of [
          "TagID",
          "TagName",
          "TagGroup",
          "DeviceName",
          "RegName",
          "RegDataType",
          "TagDataType",
          "AccessType",
          "CollectTimeInterval",
        ])
          input[key] = item[key];
        input.RegAddress = record.RegAddress.slice(record.RegName.length);
        input.TagGroup = "root";
        const untouched = { TagID: -199, TagName: "keep", TagNanoId: "io_keep_test" };
        for (const bulk of [false, true]) {
          host.files["VarInfo.json"] = { TagList: [structuredClone(record), untouched], OPCVAR: [], DAVAR: [] };
          const res = await host.edit(input, bulk);
          if (res !== "OK") {
            differences.refused = (differences.refused ?? 0) + 1;
            continue;
          }
          const actual = host.point();
          const delta = Object.keys({ ...record, ...actual }).filter(
            (k) => k !== "Description" && !isDeepStrictEqual(actual[k], record[k]),
          );
          if (actual.Description !== "changed") delta.push("Description");
          if (!delta.length) counts[bulk ? "bulkOk" : "ok"]++;
          for (const key of delta) differences[key] = (differences[key] ?? 0) + 1;
          if (isDeepStrictEqual(host.files["VarInfo.json"].TagList[1], untouched)) counts.untouched++;
        }
      }
    }

    t.diagnostic(JSON.stringify({ counts, differences }));
    assert.ok(counts.xml > 0);
    assert.equal(counts.ok, counts.xml);
    assert.equal(counts.bulkOk, counts.xml);
    assert.equal(counts.untouched, counts.xml * 2);
    assert.deepEqual(differences, {});
  });
}
// end
