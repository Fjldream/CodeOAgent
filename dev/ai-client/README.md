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

<!-- modified by jinlong.feng at 2026-12-03 智能客户端开发态与运行态源码同步 -->
## KF 原生开发态

在 [开发中心工作台](../../devFront/src/ai-client/) 中创建类型为 `7` 的工程。工作台经同源 KF 网关 `/api/ai-client/` 读写工程和保存草稿，经 `/api/ops/publish` 发布选定版本。[开发服务](center/) 包含工程权限、草稿存储、编译和原生发布入口。先按锁文件安装 `devFront` 的依赖，再从仓库根目录运行：

```sh
node dev/ai-client/center/install-development.mjs "$STAGING/KingFusion3.6_Center/kingdevopscenter/kingaiclient/exe"
```

将 `STAGING` 设为本地独立暂存目录。安装脚本从源码生成编译器及点位使用分析模块。KF 开发服务由 `exe/index.js <开发配置路径>` 启动。新工程的草稿位于 Center 的 `sdb/<租户>/kingaiclient/<工程ID>/development/drafts/`。部署者在本机配置工程目录、KF 原生发布文件服务和工程权限。

## KF 独立运行态

[节点运行宿主](runtime/) 包含实例启动、KF 登录与权限校验、已发布页面加载和数据桥接。Center 本机运行与独立 Node 使用同一份宿主源码。按目标节点分别在全新的暂存目录组装：

```sh
node dev/ai-client/runtime/prepare.mjs "$STAGING/KingFusion3.6_Center/kingexedb/kingaiclient/exe"
node dev/ai-client/runtime/prepare.mjs "$STAGING/KingFusion3.6_Node/kingexedb/kingaiclient/exe"
```

运维中心选择节点、App 和发布版本后，KF 节点代理下载发布物、校验文件并通过 PM2 启动实例。用户从 `/api/ai-runtime/<appId>/` 登录，运行角色随发布版本冻结。在运维中心可选回此前发布的版本。数据源与报表能力和回归示例见 [运行态能力对照](PUBLIC_RUNTIME_PARITY.md)。

配套原生服务按原始目录保存在 [Center 快照](../../kf-reference/KingFusion3.6_Center/) 和 [Node 快照](../../kf-reference/KingFusion3.6_Node/)。KF 站点需提供同版网关、权限、许可、运维、文件服务与节点依赖。原生模式下，反向代理应把工程和运行前缀转发至 KF 网关，并在工程接口上关闭请求与响应缓冲。

本地回归命令为 `node --test dev/ai-client/test/*.test.mjs`。各浏览器用例的启用条件见测试文件。
<!-- end -->
