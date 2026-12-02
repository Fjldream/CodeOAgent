<!-- modified by jinlong.feng at 2026-12-02 开发助手与智能客户端源码入库 -->
# KF 智能客户端

智能客户端的用户入口在 KF 开发中心左侧的「智能客户端 → 默认工程组」。双击工程打开开发对话和运行预览，在「代码编辑」中使用 CodinGame 工作台的文件树、分栏编辑器和问题面板。启用本地 `devFront` 的 `VITE_KF_AI_CLIENT_ENABLED=true`，工程请求经同源 `/api/ai-client/` 发送到 Vite 配置的 KF 后端，沿用当前 KF 登录态。

## 本机运行

使用与 `devFront/node_modules` 安装架构匹配的 Node。在仓库根目录执行：

```sh
export KF_AI_LOCAL_ROOT="$(mktemp -d /tmp/kf-ai-client.XXXXXX)"
export KF_AI_DEV_TOKEN="$(openssl rand -hex 16)"
export KF_AI_RUN_TOKEN="$(openssl rand -hex 16)"
node dev/ai-client/local/start.mjs
```

本机开发台默认监听 `http://127.0.0.1:43360`。可用 `KF_AI_DEV_PORT` 更改开发台端口，或用 `0` 让系统分配。运行节点单独启动，默认使用系统分配的回环端口，可用 `KF_AI_NODE_PORT` 更改。保留 `KF_AI_LOCAL_ROOT` 并重新启动即可回读工程和部署版本。模拟数据源的内存读数与事件随进程重新开始。

1. 以开发令牌打开开发台，新建供水站工程。编辑运行页标题，保存后重新打开该工程。草稿版本和点、报警绑定可回读，源码的保存 API 同时支持模板内的 Vue 和 JS 文件。
2. 构建并发布，部署到本机测试节点，打开运行 App。运行页使用独立的运行令牌。

## Center 与 Node 接入

发布编译器与 devFront 共用 Vue SFC 编译逻辑。在具备 devFront 锁定依赖的开发机运行 `node dev/ai-client/center/prepare-compiler.mjs <暂存服务目录>/center/compiler.cjs`。编译器为纯 JavaScript，目标主机使用自带 Node 18.20.3。现场配置放在 `/etc/kf-smart-client/center.json`，包括回环网关、运维服务、工程和节点目录、经核实的点及报警 App 标识。业务事件从 KF 报警数据源的 WebSocket 接收并核对发生和恢复。

运维中心选中已安装宿主的节点，点「智能客户端 App」可部署已发布的版本、回退、停止或启动。部署与回退保留当前启停状态。每次操作都检查 KF 登录、租户、工程和所选节点。工作进程验证发布包，操作结果落盘后才返回节点回执。当前支持开发中心与运行节点同机的安装方式。

工程服务和 `kf-smart-client-node.service` 使用相同的 KF 智能客户端状态目录。两者读取站点配置中的 `nodeId`、`nodeAddress` 和 `nodeSocket`。其中节点 ID、地址与 KF 运维资源登记一致，套接字位于专用服务用户的运行目录。配置了运行节点的现场服务会将工作台的部署及回退也发往此节点。

Linux Center 的 `kingdevopscenter/www/nginx/linux_x64/KingNginx.conf` 在现有 `server` 中使用以下转发段，端口对应本机工程服务配置。

```nginx
location ^~ /api/ai-client/ {
    proxy_pass http://127.0.0.1:43361;
    proxy_set_header Authorization $http_authorization;
    proxy_read_timeout 140s;
}
```

本地前端可设置 `VITE_KF_AI_CLIENT_MODEL_SOURCE=assistant` 复用开发助手模型。回归命令为 `node --test dev/ai-client/test/*.test.mjs`。浏览器用例按测试文件中的环境变量启用。
<!-- end -->
