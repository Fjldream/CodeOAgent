// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {parse} from '@vue/compiler-dom/dist/compiler-dom.esm-browser.js';
// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
import {compileLoginPage, isDefaultLoginPage, loginPagePath} from '../../../dev/ai-client/src/login-page.mjs';

export function previewLoginPage(files) {
  if (!Object.hasOwn(files,loginPagePath) || isDefaultLoginPage(files[loginPagePath])) return undefined;
  return compileLoginPage(files,parse);
}
// end
// end
