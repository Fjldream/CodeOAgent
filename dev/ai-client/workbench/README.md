<!-- modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台 -->
# KF 代码工作台

在 `devFront` 执行 `npm ci`，然后执行 `npm run dev` 或 `npm run build`。前端会从本目录的锁文件安装工作台依赖并构建到 `devFront/public/kf-workbench/`。单独修改工作台源码后，可在本目录运行 `npm run build` 并刷新页面。

打开[本地智能客户端](http://127.0.0.1:5175/#/main/client-ai-workbench)，进入工程并选择「代码编辑」。双击文件打开标签，使用「向右分栏」并排编辑。资源管理器支持在工程允许的范围内创建、重命名和删除文件及文件夹；双击「问题」中的预览诊断可以定位源码。

切到「AI 开发」时，改稿读取当前工程的内存草稿，切回「代码编辑」可查看回写。使用「保存草稿」或 Ctrl/Cmd+S 通过 KF 保存工程版本。供水站示例保存到当前浏览器标签页。

浏览器回归使用临时工程库和固定模型回包。在仓库根目录设置 `KF_WORKBENCH_URL` 为开发态前端地址、`KF_AI_CHROME` 为浏览器可执行文件路径，再运行 `node --test dev/ai-client/test/codingame-workbench.test.mjs`。
<!-- end -->
