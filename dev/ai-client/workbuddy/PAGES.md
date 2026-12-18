<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy多页面自主开发验证 -->
# P5 · WorkBuddy 多页面自主开发验证

<!-- modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构 -->
下文记录 P5 试验时的历史配置。当前源码采用 [P6 执行策略](../DEVELOPMENT_STABILITY.md)，多页面与中型改稿不再传入固定模型回合数。原有 5 分、8 分总预算默认分别在 4.5 分和 7.2 分触发预停。
<!-- end -->

用一个新的模拟维修工单需求检查三个独立页面之间的导航、更新与隔离。模型决定组件拆分、共享状态以及读写顺序。KF 负责生成标准空工程、限制授权与消费、登记版本和编译预览。题目及断言只用于试验。试验不会开放工作台的真实引擎或修改客户草稿。

## 本机试验

[试验程序](../test/workbuddy-pages.mjs)复用 P4 的模板 2 构造函数和[受限原生 SDK 传输](../test/workbuddy-pilot-sdk.mjs)。用新执行核心创建临时任务，直接将当轮工作区传给适配器。目录里只包含标准 `src`。模型看不到验收程序、测试结果或旧的模拟业务代码。

- [策略](pages.mjs)只允许新会话。通过原生工具查找和读取工程文件，写入或编辑业务 Vue、JS 和 CSS。每次操作需要通过适配器的会话、工具编号和磁盘权限检查。缺失文档探测和其他被阻止的操作分别计数。宿主入口、登录页和客户数据接口始终受保护。
- 仅使用 WorkBuddy 的 `deepseek-v4.1-flash`，禁用自动重试、会话续接和外部 MCP。限制一次派发、一个并发、20 个模型回合、210 秒总时限、75 秒无进展时限和 4 MiB 进程输出。已报告用量达到 5 积分时中止。服务端回执可能延迟，实际扣费以提供方为准。工具次数、用量回执数与用户消息数各自统计。
- 执行核心按磁盘内容登记工作稿。开发中允许暂时缺少依赖文件。结束后从核心取回最终版本，校验受保护文件和工程摘要后导出 `pages/artifact`。即使有未完成的修改，也只验收已登记的原始版本。编译结果与交互验收分开记录。

## 离线复验

在仓库根目录执行。单元测试和预演不加载模型 SDK 或读取登录状态。每次预演需要全新的私有目录，编译器使用本机现有的开发中心依赖生成。

```sh
node --test --test-concurrency=1 dev/ai-client/workbuddy/pages.test.mjs dev/ai-client/test/run-budget.test.mjs
root=$(mktemp -d /private/tmp/kf-wb-min-XXXXXXXX)
mkdir -m 700 "$root/temp"
node dev/ai-client/center/prepare-compiler.mjs "$root/stage/center/compiler.cjs"
node dev/ai-client/test/workbuddy-pages.mjs --rehearse "$root"
```

真实试验单独授权，在本机使用 Node 24.19.0、已核对摘要的 SDK 0.3.313 和 CLI 2.191.1。与[第四阶段](PILOT.md)相同，运行前清理环境变量。试验程序的 `--live` 后依次传入新建并准备好的私有目录和已复核的 node_modules 绝对路径。启动前独占建立任务目录，先核对身份与模型，等 CLI 在本机回环地址就绪后才派发。原目录不可重复启动同一模式。

[浏览器程序](../test/workbuddy-pages-preview.mjs)接收仅含 src 的冻结目录和一个尚不存在的输出目录。在断网 Chromium 中独立编译并点击桌面、手机两套视口。核对页面来源、按工单号定位的详情、编辑预填、取消、保存、待处理计数与筛选、重进后的状态，以及其他记录未被改动。检查脚本结束时再比对工程摘要。只有交互验收通过才导出可打开的 `preview.html`。该单文件仅供本地检查，页面使用临时模拟数据。

## 测试环境

`/opt/kf-workbuddy/studio-p5/current/workbuddy/` 仅包含 `pages.mjs` 和 `pages.test.mjs`，使用独立 Node 在无网络和无账号环境下执行测试。版本保存在同级 `studio-p5/releases/`。回退时停用该独立入口或切回已验证版本。P4 目录、常驻服务、个人账号、实时任务和工作台配置均无需调整。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy中型业务自主开发验证 -->
## 中型模拟业务验证

第二阶段另开空工程和会话。[六页销售订单需求](../test/workbuddy-sales-task.mjs)只用于试验。[中型任务策略](medium.mjs)复用原工具权限和单次派发限制，延长到 330 秒总时限、90 秒无进展时限，最多 32 个模型回合。收到累计 8 积分的回执后中止，供应商可能延迟报告用量。原三页任务的预算保持不变。

预演沿用上文环境，将参数换为 `--rehearse-sales`。使用独立目录的 `offline-medium`，只写合成示例并核查编译和授权。已获真实试验授权时才使用 `--live-sales`，参数顺序及隔离环境与上文一致。两种模式均不允许在相应目录上重复执行。真实试验的 `medium/artifact` 保存最终登记版本，未通过验收时也要保留该原稿。

本机复验从仓库根目录执行，只需冻结工程和新的证据目录。编译用的 Node 架构须与本机 esbuild 和 Rollup 一致。浏览器脚本不需要登录或 SDK。

```sh
node --test dev/ai-client/workbuddy/medium.test.mjs
node dev/ai-client/test/workbuddy-pages-preview.mjs "$root/medium/artifact" "$root/accept" --sales
```

- [交易流程](../test/workbuddy-sales-flow.mjs)核对初始数据、取消新增、保存、详情和再次打开、汇总以及删除前的二次确认。
- [筛选检查](../test/workbuddy-sales-filter.mjs)从新的加载开始，依次核对客户、商品、状态、金额上下界、空结果、重置及非法数量。它使用本次原稿的控件类型和提示文案，只适用于这次样例。
- [图表检查](../test/workbuddy-sales-chart.mjs)读取预览内置 ECharts 实例和实际绘制元素，核对分类、柱值、尺寸变化和离开页面后的释放。[浏览器脚本](../test/workbuddy-sales-preview.mjs)记录每步可见的 Vue 源文件，整页和局部表格的宽度分别统计。业务未通过但能安全挂载时只保留标为 `review-only.html` 的诊断稿。

测试环境 `/opt/kf-workbuddy/studio-p5b/current/workbuddy/` 独立安装 `pages.mjs`、`medium.mjs` 和 `medium.test.mjs`，仅执行后者进行离线策略验证。原 P5 版本和个人账号服务不受影响。
<!-- end -->
