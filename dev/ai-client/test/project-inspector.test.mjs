// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../../../agent-app/package.json", import.meta.url),
);
const { chromium, expect } = require("@playwright/test");
const frontend = process.env.KF_WORKBENCH_URL;
test(
  "配置抽屉保留选点、真实预览和进行中的回复",
  { skip: !frontend || !process.env.KF_AI_CHROME, timeout: 90000 },
  async () => {
    const browser = await chromium.launch({
      executablePath: process.env.KF_AI_CHROME,
      headless: true,
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 1800, height: 980 },
      });
      page.setDefaultTimeout(13000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const component =
        '<script setup>import Gauge from "./Gauge.vue"</script><template><section><h2>园区能源管理系统</h2><input aria-label="值班员"><Gauge/><Gauge/></section></template>';
      const gauge = "<template><div>出口功率</div></template>";
      const project = {
        projectId: "inspector-test",
        name: "园区能源管理系统大屏",
        groupId: "default",
        template: 2,
        revision: "rev1",
        capabilities: {
          chat: true,
          conversationHistory: true,
          editBindings: true,
          snapshot: true,
          sessionSnapshot: true,
        },
        files: {
          "src/App.vue": component,
          "src/Gauge.vue": gauge,
          "src/main.js":
            "import {createApp} from 'vue';import App from './App.vue';createApp(App).mount('#app');",
        },
        bindings: { schema: 2, variables: [], dataSources: [] },
      };
      const makeSource = (k) => ({
        source: k,
        appId: k,
        projectId: k,
        point: { ref: k + "-rt", realtime: true },
        history: { ref: k + "-h" },
      });
      const sources = ["StationA", "StationB"].map(makeSource);
      project.bindings.dataSources.push(sources[0]);
      const points = Array.from({ length: 140 }, (_, i) => ({
        group: "泵组",
        tag: "P_" + String(i).padStart(3, "0"),
        type: 2,
        label: "压力",
        source: "StationA",
        sourceId: "StationA-rt",
        ref: "point-" + i,
      }));
      let ticks = 0,
        waitEdit,
        finishEdit,
        stopped = false;
      const waiting = new Promise((r) => (waitEdit = r)),
        gate = new Promise((r) => (finishEdit = r));
      // modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
      await page.exposeFunction("inspectorSnapshotTick", () => { ticks++; });
      await page.addInitScript(() => {
        const originalFetch = window.fetch;
        window.fetch = async (url, options) => {
          if (!String(url).endsWith("/draft-snapshot")) return originalFetch(url, options);
          const snapshot = {mode:"kf", appId:"inspector-test", releaseId:JSON.parse(options.body).revision,
            point:{value:42}, variables:{}, events:[]};
          const bytes = new TextEncoder().encode(JSON.stringify(snapshot) + "\n");
          const stream = new ReadableStream({start(controller) {
            const send = () => { controller.enqueue(bytes); window.inspectorSnapshotTick(); };
            send();
            const timer = setInterval(send, 500);
            options.signal.addEventListener("abort", () => { clearInterval(timer); controller.close(); }, {once:true});
          }});
          return new Response(stream, {headers:{"Content-Type":"application/x-ndjson"}});
        };
      });
      // end
      await page.addInitScript(
        () =>
          window.top === window &&
          sessionStorage.setItem(
            "userStore",
            JSON.stringify({
              loginInfo: { userId: "fixture", access_token: "fixture-token" },
              userInfo: { tenantId: "test", userType: "03" },
            }),
          ),
      );
      await page.route(new URL("/api/**", frontend).href, async (r) => {
        const url = new URL(r.request().url()),
          p = url.pathname;
        let data = {
          errorCode: 0,
          data: p.endsWith("oemConfig") ? { subItemList: [] } : [],
        };
        // modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一
        if (p.endsWith("/model-catalog")) data = { models: [], defaultId: "" };
        else if (p.endsWith("/model-catalog/preference")) data = { selection: null };
        // end
        else if (p.endsWith("/projects")) data = [project];
        else if (p.endsWith("/conversation")) {
          data =
            r.request().method() === "PUT"
              ? { id: r.request().postDataJSON().id }
              : {
                  before: null,
                  records: [
                    {
                      id: "1800000000000-00000000000000000000000000000001",
                      topicId: "initial",
                      kind: "round",
                      question: "显示出口功率",
                      answer: {
                        role: "assistant",
                        text: "已更新功率组件。",
                        file: "src/Gauge.vue",
                        blocks: [{ file: "src/Gauge.vue", code: gauge }],
                        status: "completed",
                        steps: [],
                        completedAt: 1,
                      },
                    },
                  ],
                };
        } else if (p.endsWith("/inspector-test")) {
          if (r.request().method() === "PUT") {
            project.bindings = r.request().postDataJSON().bindings;
            project.revision = "rev2";
          }
          data = project;
        } else if (p.endsWith("variable-directory"))
          data = url.search
            ? points
            : sources.map((x) => ({
                id: x.point.ref,
                name: x.source,
                appId: x.appId,
              }));
        else if (p.endsWith("project-data-sources"))
          data = { availableSources: sources };
        // modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
        else if (p.endsWith("/edit") || p.endsWith("/chat")) {
          // end
          if (r.request().postDataJSON().stopEdit) stopped = true;
          waitEdit();
          await gate;
          data = {
            projectId: project.projectId,
            revision: project.revision,
            model: "fixture",
            requestId: "edit1",
            message: "已核对报警区。",
          };
        }
        await r.fulfill({ json: data });
      });
      await page.goto(
        frontend +
          "/#/main/client-ai-workbench?group=default&project=inspector-test",
      );
      // modified by jinlong.feng at 2026-12-07 智能客户端工程操作栏统一
      const projectActions = page.locator(".toolbar .commands:not(.ide-preview-commands)");
      const configuration = projectActions.getByRole("button", { name: "工程配置" });
      await expect(configuration).toBeVisible();
      const actionLabels = await projectActions.getByRole("button").allTextContents();
      const sharedDrawer = page.getByRole("complementary", { name: "工程配置" });
      await page.getByText("代码编辑", { exact: true }).click();
      assert.deepEqual(await projectActions.getByRole("button").allTextContents(), actionLabels);
      await configuration.click();
      await expect(page.locator(".source .project-inspector")).toBeInViewport();
      await sharedDrawer.getByRole("button", { name: "数据源", exact: true }).click();
      await page.getByText("AI 开发", { exact: true }).click();
      await expect(page.locator(".preview .project-inspector")).toBeInViewport();
      await expect(sharedDrawer.getByRole("button", { name: "数据源", exact: true })).toHaveAttribute("aria-pressed", "true");
      await sharedDrawer.getByRole("button", { name: "关闭工程配置" }).click();
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端真实运行态入口
      await page.getByText("草稿联调", { exact: true }).click();
      // end
      const live = page.frameLocator(".live-canvas iframe"),
        input = live.getByRole("textbox", { name: "值班员" });
      await input.fill("会话连续");
      const resultFile = page
        .locator(".result-file")
        .filter({ hasText: "Gauge.vue" });
      await expect(
        resultFile.getByRole("button", { name: "查看代码" }),
      ).toHaveAttribute("aria-expanded", "false");
      await resultFile.getByRole("button", { name: "查看代码" }).click();
      await expect(resultFile.locator(".source-line")).toContainText(
        "出口功率",
      );
      await resultFile.getByRole("button", { name: "定位到预览" }).click();
      const locations = page.getByRole("group", { name: "选择预览组件实例" });
      await expect(
        locations.getByRole("button", { name: /出口功率/ }),
      ).toHaveCount(2);
      await locations.getByRole("button", { name: /^2/ }).click();
      await expect(locations).toHaveCount(0);
      await page
        .locator(".live-canvas iframe")
        .evaluate((el) => (el.dataset.check = "same"));
      const button = page.getByRole("button", {
        name: "工程配置",
        exact: true,
      });
      await button.click();
      const drawer = page.getByRole("complementary", { name: "工程配置" });
      // modified by jinlong.feng at 2026-12-11 工程配置资源交互统一
      await drawer
        .getByRole("button", { name: "新建工程变量", exact: true })
        .click();
      const picker = page.getByRole("dialog", { name: "新建工程变量" });
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
      await expect(picker.getByRole("button", { name: /泵组/ })).toBeVisible();
      await picker.getByRole("textbox", { name: "筛选点位" }).fill("P_");
// end
      await picker.getByRole("button", { name: /泵组/ }).click();
      const cb = picker.getByRole("checkbox", {
        name: "泵组 / P_005",
        exact: true,
      });
      await cb.locator("xpath=ancestor::label").click();
      await picker
        .getByRole("checkbox", { name: "泵组 / P_006", exact: true })
        .locator("xpath=ancestor::label")
        .click();
      const scroll = picker.locator(".grid-area .el-scrollbar__wrap").last();
      const offset = await scroll.evaluate((el) => {
        el.scrollTop = 218;
        return el.scrollTop;
      });
      assert.ok(offset > 0);
      await picker
        .getByRole("button", { name: "管理工程数据源" })
        .first()
        .click();
      await expect(drawer.getByText("已保留 2 个已选点位")).toBeVisible();
// modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗
      await drawer.getByRole("button", {name:"新建数据源",exact:true}).click();
      const createSource = page.getByRole("dialog", {name:"新建数据源"});
      await createSource.getByRole("checkbox", {name:/StationB/}).locator("xpath=ancestor::label").click();
      await createSource.getByRole("button", {name:"添加到清单"}).click();
// end
      await drawer.getByRole("button", { name: "保存并返回选点" }).click();
      await expect(
        picker.getByRole("textbox", { name: "筛选点位" }),
      ).toHaveValue("P_");
      await expect(cb).toBeChecked();
      assert.equal(await scroll.evaluate((el) => el.scrollTop), offset);
      assert.equal(project.bindings.dataSources.length, 2);
      await picker
        .getByRole("combobox", { name: "数据源", exact: true })
        .press("Enter");
      await expect(
        page.getByRole("option", { name: "StationB" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(input).toHaveValue("会话连续");
      assert.equal(
        await page.locator(".live-canvas iframe").getAttribute("data-check"),
        "same",
      );
      const count = ticks;
      await expect.poll(() => ticks, { timeout: 8000 }).toBeGreaterThan(count);
      await picker.getByRole("button", { name: "取消", exact: true }).click();
      await page.getByRole("button", { name: "放弃选点" }).click();
      await drawer.getByRole("button", { name: "关闭工程配置" }).click();
      // end
      const prompt = page.getByRole("textbox", { name: "页面修改要求" });
      await prompt.fill("请核对报警区");
      await prompt.press("Enter");
      await Promise.race([
        waiting,
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("模型请求未到达")), 6500),
        ),
      ]);
      await button.click();
// modified by jinlong.feng at 2026-12-10 移除工程公共能力面板
      await expect(drawer.getByRole("button", {name:"KF 公共能力", exact:true})).toHaveCount(0);
      await drawer.getByRole("button", {name:"数据源", exact:true}).click();
// end
      await drawer.getByRole("button", { name: "关闭工程配置" }).click();
      // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
      await page.getByText("代码编辑", {exact:true}).click();
      await page.getByRole("button", {name:"查看预览"}).click();
      const dialog = page.getByRole("dialog", {name:"运行预览"});
      const restore = page.getByRole("button", {name:"恢复预览"});
      await dialog.getByRole("button", {name:"最小化预览"}).click();
      await expect(page.getByRole("button", {name:"构建预览", exact:true})).toBeDisabled();
      const minimizedTicks = ticks;
      await expect.poll(() => ticks, {timeout:8000}).toBeGreaterThan(minimizedTicks);
      await restore.click();
      await expect(input).toHaveValue("会话连续");
      await dialog.getByRole("button", {name:"最小化预览"}).click();
      await page.getByText("AI 开发", {exact:true}).click();
      // end
      finishEdit();
      await expect(
        page.getByText("已核对报警区。", { exact: true }),
      ).toBeVisible();
      assert.equal(stopped, false);
      await expect(input).toHaveValue("会话连续");
      // modified by jinlong.feng at 2026-12-03 智能客户端回复原位更新
      await expect(page.locator(".live-canvas iframe")).toHaveAttribute("data-check", "same");
      const ticksAfterReply = ticks;
      await expect.poll(() => ticks, { timeout: 8000 }).toBeGreaterThan(ticksAfterReply);
      // end
      // modified by jinlong.feng at 2026-12-03 IDE 构建预览窗口
      await page.getByText("代码编辑", {exact:true}).click();
      await page.getByRole("button", {name:"查看预览"}).click();
      await dialog.getByRole("button", {name:"最小化预览"}).click();
      const code = page.frameLocator('iframe[title="CodinGame 工程代码工作台"]');
      await code.locator(".editor-group-container.active .view-lines").first().click({position:{x:12,y:10}});
      await page.keyboard.press(process.platform === "darwin" ? "Meta+End" : "Control+End");
      await page.keyboard.insertText(" ");
      await expect(restore).toContainText("待构建");
      const editingTicks = ticks;
      await expect.poll(() => ticks, {timeout:8000}).toBeGreaterThan(editingTicks);
      await restore.click();
      await expect(page.locator(".live-canvas iframe")).toHaveAttribute("data-check", "same");
      await expect(input).toHaveValue("会话连续");
      // end
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  },
);
// end
