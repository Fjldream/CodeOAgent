// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compileLoginPage} from './login-page.mjs';

let parse;
export function buildLoginPage(files) {
  const installed = new URL('../center/login-parser.cjs',import.meta.url);
  parse ??= existsSync(installed) ? createRequire(import.meta.url)('../center/login-parser.cjs').parse :
    createRequire(new URL('../../../devFront/package.json',import.meta.url))('@vue/compiler-dom').parse;
  return compileLoginPage(files,parse);
}
// end
