const httpRequest = require("request"),
  { settings } = require(__dir + "/lib/config/index"),
  RequestHelper = require(__dir + "/lib/services/common/request_helper"),
  { fileServerInterface } = require(
    __dir + "/lib/services/common/interface_enum",
  );
class FileSverInterdface {
  constructor() {
    this.fileServerInfo =
      parseInt(settings.startport) +
      parseInt(settings.opsCenterPortShift.kingfile);
  }
  async getProject(e, i) {
    let r = {
        url: `${fileServerInterface.FILESERVERINFO_GETPROJECT.url}?projectId=${e.projectId}&projectVersion=${e.projectVersion}`,
        method: fileServerInterface.FILESERVERINFO_GETPROJECT.method,
        headers: {
          Authorization: "Bearer " + i,
          "Content-Type": "application/json",
        },
      },
      { err: s, res: o, body: t } = await RequestHelper.httpRequestSync(r);
    return !s && o.statusCode === 200
      ? { code: 0, message: "success", data: JSON.parse(t) }
      : { code: -1, message: "failed", data: JSON.parse(t) };
  }
  async getProjects(e, i) {
    return new Promise((r, s) => {
      var o =
          "http://" +
          settings.opsCenterAddress +
          ":" +
          this.fileServerInfo +
          "/api/v1/getProjects",
        t = {
          url: o,
          json: !0,
          path: "/api/v1/getProjects",
          method: "POST",
          headers: {
            Authorization: "Bearer " + this.accessToken,
            "Content-Type": "application/json",
          },
          body: e,
        };
      httpRequest(t, function (a, n, c) {
        !a && n.statusCode === 200 ? r(c) : s(c);
      });
    });
  }
  // modified by jinlong.feng at 2026-12-03 智能客户端发布部署交互统一
  async getProjectList(e) {
    return new Promise((resolve, reject) => {
      const url = `http://${settings.opsCenterAddress}:${this.fileServerInfo}/api/v1/getProjectList`;
      httpRequest({
        url,
        method: "GET",
        json: true,
        timeout: 10000,
        headers: { Authorization: "Bearer " + e },
      }, (error, response, catalog) => {
        if (error || response?.statusCode !== 200 || !catalog) {
          reject(new Error("无法读取 KF 文件服务的工程发布清单"));
          return;
        }
        resolve(catalog);
      });
    });
  }
  // end
}
module.exports = new FileSverInterdface();
