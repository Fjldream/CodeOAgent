<!-- modified by jinlong.feng at 2026-12-14 WorkBuddy开发态模型接入 -->
# KF 开发态的 WorkBuddy 个人账号

<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
[P8 工作台统一对话](WORKBENCH.md)使用原模型选择器、个人账号槽位、独立工作进程和 P6 累计账本。P4 与 P5 的独立验证目录保留原用途。
<!-- end -->
<!-- end -->
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限 -->
智能客户端新执行核心的 [P4 离线预检](PREFLIGHT.md) 使用独立目录。下文的登录、刷新、模型目录和在线工作进程属于现有个人账号服务。零积分预检只运行 P4 检查入口。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接 -->
第二阶段的[账号复用与离线联调](STUDIO.md)另有独立目录。新版 `worker.mjs` 为新检查命令延迟加载 `studio-slot.mjs` 和 `session.mjs`。后续若切换在线服务，须按第二阶段的文件清单配套升级，不能直接拿离线验证目录覆盖原工作进程。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy无提示词联调 -->
第三阶段的[无提示词联调](LIVE.md)允许通过原工作进程联网刷新一次已有绑定。SDK 可能刷新授权和缓存。离线检查不要调用这个入口。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy最小开发闭环 -->
第四阶段的[最小开发闭环](PILOT.md)使用本机原生 SDK 和独立工作副本。服务端只安装离线策略及测试，不能通过该目录发起推理。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy多页面自主开发验证 -->
[P5 多页面验证](PAGES.md)在全新的工程和会话内允许多文件开发。真实请求只由本机独立试验程序发出。服务器的 P5 目录仅用于离线复验权限和计量配置。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy中型业务自主开发验证 -->
[中型模拟业务验证](PAGES.md#中型模拟业务验证)沿用 P5 工具授权，单独配置执行时限和积分停止阈值。服务器上的 `studio-p5b` 只包含离线策略和测试。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy连续改稿验证 -->
[连续改稿验证](REVISIONS.md)在本机隔离副本上续接销售工程。3.32 的 `studio-p5c` 仅离线检查两轮策略，不部署本机模型、用量复核或个案恢复程序。
<!-- end -->

开发助手与智能客户端的 AI 开发使用同一个 KF 模型目录。个人授权保存在服务器的独立 SDK 工作目录，开发助手通过 KF 内部模型连接调用。运行态 Vue 工程无需安装 SDK。未配置执行进程时，平台原有 API 连接继续可用。

## 使用

<!-- modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择 -->
1. 管理员在系统配置的大模型 API 页面找到「WorkBuddy · 个人积分」，选择开放的入口并勾选「允许使用个人账号的全部可用模型」，点击「应用 WorkBuddy 设置」。此项在租户内独立生效。旧版 Flash 开关关闭时，升级后仍保持关闭。
<!-- end -->
2. 开发人员用自己的 KF 账号打开对话框，点击输入区的模型按钮，切到 WorkBuddy，再点「连接 WorkBuddy」。浏览器需允许弹窗。只在腾讯官方页面完成授权，返回后可刷新状态。
<!-- modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择 -->
3. 连接后菜单显示本人可用的模型数。向下滚动或按名称、腾讯模型标识搜索，同名选项以标识区分。点击模型后从下一条消息生效，切换页签仅浏览来源。开发助手按对话、智能客户端按工程内的话题保存选择。两个入口共用个人授权。一个 KF 账号的所有登录会话都能使用该绑定，勿在公用账号下长期绑定个人账号。
<!-- end -->
4. 首次使用时核对外发提示。消息、相关代码、配置和 KF 工具返回内容可能发给腾讯。不要发送口令或未获外发授权的数据。更换模型、失效或断开后，请重新选择。断开保留已有会话和草稿，两个入口同步失去该授权。退出 KF 浏览器会话与主动断开 WorkBuddy 是不同操作。

## 范围与计量

<!-- modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择 -->
- 模型清单来自执行进程所登录账号的 `supportedModels()`。目录按 ID 去重，没有固定数量限制。可用模型以当前账号及该部署的腾讯清单为准。授权、服务重新启动后首次检查及「刷新状态」会更新清单。执行前重查账号和可用性，返回时核对实际模型。模型下架或回执不符会停止，不会自动替换成其他型号。
- 当前所有 WorkBuddy 型号共用文本与 KF 工具协议，暂不开放参考图片和推理档位。SDK 自带的工具与宿主设置来源关闭。模型可请求当前 KF 明确提供的工具，由 KF 原有工具链校验和执行。历史用量按该轮实际绑定的模型记录。
<!-- end -->
- 同一独立环境一次执行一个 SDK 请求，嵌套改稿完成后再生成总结。鉴权、权限和额度异常不自动切到平台付费连接。大任务可能发起多次模型请求。断开前等待在途任务完成。
- 积分以 SDK 单次请求的最新用量为准，同一请求的更新覆盖旧值。单轮会合计多个请求，缺失和不完整的回执保留状态。界面中的任务累计 token 或平台费用不能用来推算个人积分。以腾讯账户账单为最终依据。
- 接口位于 `/api/ai-client/model-catalog/` 下。`admin/workbuddy` 读写租户策略，`workbuddy/status` 查询连接，`workbuddy/auth`、`cancel`、`refresh`、`disconnect` 管理当前用户授权，入口参数 `entry` 取 `assistant` 或 `studio`。客户端只提交选择标识与版本，不接收 SDK 凭据。不要记录授权地址、用户绑定内容或包含凭据的原始请求。

## 隔离进程部署

适用环境与 3.32 一致，使用 Linux、systemd、单实例的 KF 模型目录服务和独立 Node.js 24 运行时。原有 KF 服务继续使用各自运行时。配置依赖 `kf-smart-client.service` 的服务身份 `kf-smart-client`，并使用 `/opt/kf-development-assistant/runtime/bin/node`。部署到其他环境前核实这两处路径和身份。浏览器和 SDK 执行进程都要能访问腾讯授权服务，SDK 还要能访问模型服务。

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限 -->
1. 在干净的打包目录放置本目录下的 `package.json`、`package-lock.json`、`worker.mjs`、`request.mjs` 和 `protocol.mjs`。执行 `npm ci --ignore-scripts --omit=optional --no-audit --no-fund`。依赖锁定为 `@tencent-ai/agent-sdk@0.3.313`，使用随 SDK 提供的 CLI。无需项目级 SDK 全局安装。校验下面的导入、依赖完整性和归档摘要，包内不得包含用户目录或本地环境文件。
   <!-- end -->

   ```sh
   node --input-type=module -e "import {query,unstable_v2_authenticate,unstable_v2_logout} from '@tencent-ai/agent-sdk'; if (![query,unstable_v2_authenticate,unstable_v2_logout].every(fn => typeof fn === 'function')) process.exit(1)"
   ```

2. 将校验完成的执行目录以只读发布目录的形式安装到 `/opt/kf-workbuddy/releases/<版本>/`，将 `/opt/kf-workbuddy/current` 指向该版本。保留上一版。首次安装时将 `kf-workbuddy@.service`、`kf-workbuddy@.socket` 置于 `/etc/systemd/system/`，把 `pilot.conf` 作为 `kf-smart-client.service.d/40-workbuddy.conf` 单独安装，保留其他 drop-in。
3. 试点配置给出 4 个独立用户槽位且默认开放两个入口。其他环境可以将 `KF_WORKBUDDY_ENABLED` 设为 `false`，只对指定租户开启。已保存的租户策略优先于环境默认值。`KF_WORKBUDDY_SLOTS` 范围 1 至 64，未设置则不加载该功能。执行 `systemctl daemon-reload` 和 `systemctl enable --now kf-workbuddy@{1..4}.socket`（Bash）。槽位数要和已启用的套接字数一致。核对 `/run/kf-workbuddy-N.sock` 归属服务身份、权限 0600，按需启动的进程各自使用 DynamicUser 和权限 0700 的 StateDirectory。
4. 同步发布开发助手、智能客户端、两份前端与相同版本的编辑核心。按现有部署流程确认无在途任务后重启加载配置，核对两处入口版本、服务健康和 socket 状态。只更新 SDK 时应等授权和模型请求结束后再重启对应的工作进程。新请求到达时由 socket 拉起。
5. 模型目录按租户和 KF 用户分配唯一槽位，工作进程另行校验所有者、绑定版本和腾讯账号。首次发起授权会占用槽位，即使取消或断开也保留该用户的分配。扩容时先启用新增 socket 再调整槽位数。不要单独清除映射、复用旧用户 HOME 或在多份独立目录间共享同一组 socket。密钥、目录映射、工作进程状态不进入源码或运行态工程。

<!-- modified by jinlong.feng at 2026-12-14 WorkBuddy账号全量模型选择 -->
## 本机开发入口

本机 5176 通过 3.32 获取模型目录，同时把开发助手与配置为 assistant 的智能客户端请求转发给本机 5225 和 43225。修改选模协议后需同步检查本机助手实际启动目录中的两个服务和编辑版本。仅刷新 Vite 页面无法更新 Node 服务。旧代理缺失入口字段时，服务器按用户、模型、绑定与策略签名匹配原入口，显式传错入口或签名失效仍会拒绝。
<!-- end -->

## 验收与回退

- 先运行 `node --test dev/ai-client/test/workbuddy.test.mjs`。用空白工程和独立测试对话检查官方授权、模型页签、取消发送、确认发送、积分和工具回执、保存重开与主动断开。将开发助手置于展开状态，确认点击外部弹框不会缩小助手。断开后检查两处入口都无可用个人模型，原草稿可读。多用户验收需使用不同 KF 用户和不同腾讯账号。
- 停止新增调用可分别关闭两个入口或 Flash 策略并应用。若要撤销个人授权，先在界面断开并检查返回状态。完整回退需等现有任务和授权流程结束，恢复同一批次的两个服务、共享编辑核心与前端入口，停用本次增加的 socket，恢复原 drop-in 和运行目录指向，执行 daemon-reload，依次验证原服务。保留现场业务数据与受保护的绑定目录，不将其复制到发布包中。
<!-- end -->
