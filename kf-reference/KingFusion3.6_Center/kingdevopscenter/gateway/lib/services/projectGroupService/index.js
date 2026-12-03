const { appPort } = require("../../../config/config_app"),
  { enum_ProjectGroupUrl } = require("../../../core/enums/enum_url"),
  { commonUtil } = require("../../../core/utils");
class ProjectGroupService {
  constructor() {}
  getAPPUrl(e) {
    let t = "";
    switch (Number(e)) {
      case 0:
        t = `http://localhost:${appPort.Calculation}`;
        break;
      case 1:
        t = `http://localhost:${appPort.Client}`;
        break;
      case 2:
        t = `http://localhost:${appPort.IOServer}`;
        break;
      case 3:
        t = `http://localhost:${appPort.DBM}`;
        break;
      case 4:
        t = `http://localhost:${appPort.ALARM}`;
        break;
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      case 7:
        t = `http://127.0.0.1:${appPort.AIClient || 43361}/api/ai-client/native`;
        break;
      // end
      default:
        break;
    }
    return t;
  }
  async createProjectGroup(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.group;
    return await commonUtil.httpPostSync(o, s, { ...e });
  }
  async deleteProjectGroup(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.group;
    return await commonUtil.httpDeleteSync(o, s, { ...e });
  }
  async updateProjectGroup(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.group;
    return await commonUtil.httpPutSync(o, s, { ...e });
  }
  async getProjectGroupList(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.group;
    return await commonUtil.httpGetSync(o, { ...e });
  }
  async assignRolesToGroup(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.roles;
    return await commonUtil.httpPostSync(o, s, { ...e });
  }
  async removeRolesFromGroup(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.roles;
    return await commonUtil.httpDeleteSync(o, s, { ...e });
  }
  async getGroupRoles(e, t) {
    const { projectType: r, ...s } = t,
      o = this.getAPPUrl(r) + enum_ProjectGroupUrl.roles + `?guid=${t.guid}`;
    return await commonUtil.httpGetSync(o, { ...e });
  }
  async isUserCreateProject(e, t) {
    // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
    const r = [0, 1, 2, 3, 4];
    const smartClientInstalled = require("fs").existsSync(
      require("path").resolve(__dirname, "../../../../kingaiclient/exe/index.js"),
    );
    if (smartClientInstalled || appPort.AIClient) r.push(7);
    // end
    let s = !1;
    for (const o of r) {
      const c =
        this.getAPPUrl(o) +
        enum_ProjectGroupUrl.isUserCreateProject +
        `?userId=${t.userId}`;
      // modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
      const result = await commonUtil.httpGetSync(c, { ...e });
      if (o === 7 && result.errorCode) return result;
      if (((s = result.data), s)) break;
      // end
    }
    return { data: s };
  }
}
module.exports = new ProjectGroupService();
