// modified by jinlong.feng at 2026-12-13 旧工程运行链路复验
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const repository = fileURLToPath(new URL('../', import.meta.url));
const entry = 'public/extension/KingPortal_entrance.js';

// 运行普通浏览器的启动器，收集实际生成的静态脚本。工程全局脚本走单独的运行接口。
function loginScripts(source, language) {
  const scripts = new Set();
  const window = { location: { pathname: '/' }, langStore: language };
  const document = {
    head: { appendChild() {} },
    createElement() { return { setAttribute() {} }; },
    write(markup) {
      const src = markup.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
      if (!src) return;
      const { pathname } = new URL(src, 'http://localhost/');
      if (pathname.startsWith('/public/')) scripts.add(pathname.slice(1));
    },
  };
  new Script(source, { filename: entry }).runInNewContext({
    window, document, langStore: language, navigator: { userAgent: 'Chrome' },
  }, { timeout: 2000 });
  return scripts;
}

for (const host of ['Node', 'Center']) {
  test(`${host} 原生客户端登录前引用的静态脚本存在、大小写匹配且能解析`, t => {
    const relative = `KingFusion3.6_${host}/kingexedb/kingclient/exe`;
    const local = path.join(repository, relative);
    const root = process.env.KF_CLIENT_INSTALL_ROOT
      ? path.join(process.env.KF_CLIENT_INSTALL_ROOT, relative)
      : existsSync(path.join(local, entry)) ? local : path.join(repository, 'kf-reference', relative);
    const source = readFileSync(path.join(root, entry), 'utf8');
    const scripts = new Set();
    for (const language of ['zh', 'en', 'ja', 'ko']) {
      const requested = loginScripts(source, language);
      assert.ok(requested.has('public/extension/login/kmui_developlogin.js'));
      assert.ok(requested.has('public/javascripts/Common/Graphic/ElementUI/kmui_elementui_datetimepicker.js'));
      for (const name of requested) scripts.add(name);
    }

    // 在默认大小写不敏感的文件系统上，也能发现 Linux 部署后的缺件。
    const directories = new Map();
    for (const name of scripts) {
      let target = root;
      for (const segment of name.split('/')) {
        if (!directories.has(target)) directories.set(target, new Set(readdirSync(target)));
        assert.ok(directories.get(target).has(segment), `找不到登录脚本或大小写不匹配 ${name}`);
        target = path.join(target, segment);
      }
      new Script(readFileSync(target, 'utf8'), { filename: name });
    }
    t.diagnostic(`${host} 已验证 ${scripts.size} 个静态脚本`);
  });
}
// end
