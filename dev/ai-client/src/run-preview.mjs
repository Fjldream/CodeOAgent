// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import { draftCapacityIssue } from './project-assets.mjs';

function diagnostic(value) {
  return String(value?.message ?? value ?? '').replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/Bearer\s+\S+|(?:https?|wss?|blob|data):\S+/gi, '…').trim().slice(0, 480);
}

function issue(error) {
  return {
    file: typeof error?.file === 'string' ? error.file : '',
    line: Number.isInteger(error?.line) && error.line > 0 ? error.line : 0,
    message: diagnostic(error) || '无法编译预览。',
  };
}

export function createRunPreview({ buildPreviewDocument, probe, compilerVersion }) {
  return async ({ files, revision, signal }) => {
    signal?.throwIfAborted();
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/i.test(revision))
      throw new TypeError('预览需要有效的源码版本。');
    const result = { issues: [], mounted: false, errors: [], compilerVersion };
    try {
      const limit = draftCapacityIssue(files);
      if (limit) return { ...result, issues: [issue(limit)] };
      const bindings = { schema: 2, pressure: null, alarm: null, variables: [], dataSources: [] };
      // Passing no live snapshot selects the compiler's fixture mode. verifyMount
      // makes Vue setup and render exceptions reach the preview error channel.
      const build = await buildPreviewDocument(files, revision, bindings, undefined, true);
      signal?.throwIfAborted();
      if (build.issues?.length) return { ...result, issues: build.issues.map(issue) };
      if (typeof build.html !== 'string' || !build.html.trim()) throw Error('编译器未返回预览文档。');
      result.html = build.html;
    } catch (error) {
      signal?.throwIfAborted();
      return { ...result, issues: [issue(error)] };
    }
    if (!probe) return result;
    try {
      const checked = await probe({ html: result.html, revision, signal });
      signal?.throwIfAborted();
      result.errors = checked.errors.slice(0, 12).map(diagnostic).filter(Boolean);
      result.mounted = checked.mounted === true;
    } catch (error) {
      signal?.throwIfAborted();
      result.errors = [diagnostic(error) || '无法检查预览页面。'];
    }
    return result;
  };
}

async function inspectPage(browser, html, revision, reportError) {
  const context = await browser.newContext({
    offline: true, acceptDownloads: false, viewport: { width: 1366, height: 768 }, locale: 'zh-CN',
  });
  await context.route('**/*', route => {
    if (/^(?:about|blob|data):/.test(route.request().url())) return route.continue();
    reportError('预览已阻止外部网络请求。');
    return route.abort();
  });
  await context.routeWebSocket(/.*/, socket => {
    reportError('预览已阻止 WebSocket 连接。');
    return socket.close();
  });
  const page = await context.newPage();
  page.on('pageerror', reportError);
  page.on('console', message => {
    if (message.type() === 'error') reportError(message.text());
  });
  await page.setContent('<style>body{margin:0}iframe{display:block;width:100%;height:100vh;border:0}</style>' +
    '<iframe id="preview" sandbox="allow-scripts"></iframe>');
  await page.evaluate(({ html, revision }) => {
    const frame = document.getElementById('preview');
    const state = window.previewState = { ready: false, errors: [] };
    window.addEventListener('message', event => {
      const message = event.data;
      if (event.source !== frame.contentWindow || message?.channel !== 'kf-vue-preview' ||
          message.buildId !== revision) return;
      if (message.event === 'ready') state.ready = true;
      if (message.event === 'error' && state.errors.length < 12) {
        const { file, line, message: reason } = message.data || {};
        const place = typeof file === 'string' ? file.slice(0, 180) + (Number.isInteger(line) ? ':' + line : '') + ' ' : '';
        state.errors.push(place + (typeof reason === 'string' ? reason.slice(0, 480) : '预览启动异常。'));
      }
    });
    frame.srcdoc = html;
  }, { html, revision });
  await page.waitForFunction(() => window.previewState.ready || window.previewState.errors.length > 0);
  const ready = await page.evaluate(() => window.previewState.ready);
  if (ready) {
    // A resolved entry import alone is not evidence of rendered content.
    await page.frameLocator('#preview').locator('#app:visible:not(:empty), #app :visible').first()
      .waitFor({ state: 'visible' });
    // Keep listening through the first paint and short asynchronous startup tasks.
    await page.waitForTimeout(250);
  }
  const errors = await page.evaluate(() => window.previewState.errors);
  errors.forEach(reportError);
  return ready;
}

export function createChromiumProbe({ chromium, executablePath, timeoutMs = 12000 }) {
  return async ({ html, revision, signal }) => {
    signal?.throwIfAborted();
    const errors = new Set();
    const reportError = value => {
      if (errors.size < 12) errors.add(diagnostic(value) || '预览页面异常。');
    };
    let browser, timer, mounted = false;
    const close = instance => instance?.close().catch(() => {});
    // The deadline also covers launch. If cancellation wins during startup,
    // close the late browser before creating a context or passing it any HTML.
    const check = async () => {
      const instance = await chromium.launch({
        headless: true, executablePath, timeout: timeoutMs,
        args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
      });
      if (signal?.aborted || !timer) {
        await close(instance);
        return false;
      }
      browser = instance;
      return inspectPage(browser, html, revision, reportError);
    };
    let cancel;
    const stop = new Promise((_, reject) => {
      cancel = () => reject(signal.reason);
      signal?.addEventListener('abort', cancel, { once: true });
      timer = setTimeout(() => reject(Error('预览启动超时，未确认可见页面。')), timeoutMs);
    });
    try {
      mounted = await Promise.race([check(), stop]);
    } catch (error) {
      signal?.throwIfAborted();
      reportError(error);
    } finally {
      clearTimeout(timer);
      timer = undefined;
      signal?.removeEventListener('abort', cancel);
      await close(browser);
    }
    signal?.throwIfAborted();
    return { mounted, errors: [...errors] };
  };
}
// end
