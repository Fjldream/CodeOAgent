<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy最小开发闭环 -->
# P4 第四阶段 · WorkBuddy 最小开发闭环

验证从标准空工程到第一次开发、同会话修改和浏览器验收。模型只接触模拟水泵页面，SDK 通过原生工具修改磁盘文件。试验把[执行核心](../src/run-core.mjs)、[适配器](../src/run-workbuddy.mjs)和[编译器](../center/prepare-compiler.mjs)串联起来。工作台、模型目录、客户工程与服务启动配置保持原状。

## 三个入口

- [试验策略](pilot.mjs)和[单元测试](../test/workbuddy-pilot.test.mjs)可在本机与服务器离线运行。独立服务目录为 `/opt/kf-workbuddy/studio-p4d/current`，只指向本目录的 `releases/<版本>`。回退只需停用这个入口或切回前一个已验证版本。没有常驻服务或登录入口。
- [本机验证程序](../test/workbuddy-pilot.mjs)与[SDK 传输](../test/workbuddy-pilot-sdk.mjs)只供独立试验使用。通过 SDK 的正常授权环境核对用户与模型，账号材料不进入工程和回执。使用 Node 24.19.0、SDK 0.3.313 和 CLI 2.191.1。CLI 由 macOS sandbox-exec 启动，允许自身的本机回环 HTTP、网络解析、出站 443 和必需的私有路径。模型工具只开放单个业务页面的 Read、Write 和 Edit。未验证 Linux 生产工作进程的网络代理或账号隔离。
- [离线浏览器验收](../test/workbuddy-pilot-preview.mjs)从仅含 src 的冻结工程创建预览。独立重新编译并核对源码版本，用 Chromium 的离线 iframe 执行真实点击。输出目录必须尚未存在。验证桌面 1366×768 与窄屏 390×844，保留每一步的截图、状态及版本。断言通过才输出可打开的 preview.html。

## 复验顺序

在仓库根目录运行以下检查，无需模型。

```sh
node --test --test-concurrency=1 dev/ai-client/test/workbuddy-pilot.test.mjs dev/ai-client/test/run-budget.test.mjs
```

macOS 的 [HTTP 回环对照](../test/workbuddy-pilot-loopback.test.mjs)在拒绝与仅允许本机连接的两种配置下运行，无外网和真实账号。初始化成功后 CLI 仍需启动本地 HTTP 监听，用户输入才可到达内部开发接口。每次发送前单独检查该子进程的回环监听。关闭标准输入并等待进程退出。拒绝重复发送或在清理时重启进程。

本机试验使用全新、权限为 0700 的 `/private/tmp/kf-wb-min-<编号>` 目录，目录下建私有 `temp`，将 Center 编译器生成到 `stage/center/compiler.cjs`。清除额外环境变量。脱机预演使用 `--rehearse <目录>`。正式试验的 `--live-first` 和 `--live-second` 各接受该目录及已复核的 node_modules 绝对路径，可能消耗积分，不纳入自动测试。

两次调用之间，使用验收程序处理 `pilot/first`，输出到 `pilot/accept-first`，第三个参数为 `first`。只有同一源码和编译器、两种宽度都通过且积分已核实并低于 3 时，允许续改。续改沿用这一任务、原会话和 CLI 可见的固定工作路径。每轮从核心已登记版本建立全新副本，只同步经过完整文件树校验的原生磁盘内容。第二轮用 `pilot/second`、`pilot/accept-second` 和 `second` 做独立验收。不要把命令行成功、源码变化或编译通过直接标作业务完成。

## 积分与异常

<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy自主改稿验证 -->
- 空工程两轮模式单并发，最多两次开发派发，任务累计 6 积分触发中止。单轮最长 120 秒，空闲 75 秒停止。独立改稿模式的预算见下节。两种模式都不限定工具调用次数或读写顺序，每次派发最多 8 个 SDK 回合作为计量迟报时的保护。常规自动重试设为零，无备用模型。SDK 内部的网络重试和推理次数不能从开发轮数直接推导。
<!-- end -->
- 按回执标识合并累计值。积分回执可能滞后，阈值无法保证外部账单绝不超出。核算缺失时保留未知与暂停状态，禁止自动重放。浏览器预览和复验不触发模型。
<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy自主改稿验证 -->
- 最初的续改只写了处理函数。独立改稿复验只描述页面行为与改动范围，由 WorkBuddy 自行安排编辑。首稿和原续改记录均保留。

## 独立改稿复验

用于在原任务已经结束时，单独核对同一份验收通过的源码。每次正式验证需要相应的模型调用授权。独立任务最多派发一次，1 积分触发停止，90 秒总时限，75 秒无进展停止。使用新会话，不带入此前失败的修改、浏览器对照稿或原会话历史，不追加原任务轮数。

1. 在独立目录的 `baseline/` 放入已验收首稿，将该版验收结果存为 `accepted.json`。复用相同的 Center 编译器。程序核对模板、整份源码摘要、编译器摘要以及桌面和窄屏回执。只有首稿首页能与空模板不同。
2. 使用 `--rehearse-revision <目录>` 做无模型预演。正式模式 `--live-revision <目录> <node_modules 绝对路径>` 产生独占的 `pilot-revision/`，旧任务和旧目录不可重发。Read、Write、Edit 每次都重新检查路径和授权。真实账号、项目编号与会话材料不得存入验证报告。
3. 工作进程的结束状态、工具审计、编译和浏览器验收分开记录。模板只含 src。探测根目录中缺失的普通 JSON 或 Markdown 文件时，仍拒绝读取，记录 `missingReads`。访问真实的未授权文件、越界、失效授权及拒绝写入仍会触发校验失败。不能因选读文件不存在就丢弃已生成的源码。
4. 使用原离线验收程序的 `second` 场景对冻结产物重新编译并点击。再从仓库根目录执行 `node dev/ai-client/test/workbuddy-pilot-filter.mjs <preview.html 路径> <新证据目录>`，检查筛选中处理最后一台异常泵、空态、切回全部、保留零值与刷新后的初始模拟数据。该程序仅用于本工具生成的隔离预览。全程离线。
<!-- end -->
<!-- end -->
