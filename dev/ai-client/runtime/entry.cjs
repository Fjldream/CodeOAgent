// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
'use strict';
import('./lib/runtime/start.mjs').then(({start})=>start(__dirname,process.argv[2])).catch(error=>{
  console.error('KF 智能客户端启动失败',error instanceof Error ? error.message : '节点配置或依赖不可用。');
  process.exit(1);
});
// end
