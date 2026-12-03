// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const path = require('node:path');
process.argv[2] ||= process.env.KF_AI_CENTER_CONFIG || path.resolve(__dirname, '../../../config/aiclient.json');
import('./center/start.mjs').catch(error => {
  console.error('KF 智能客户端开发服务启动失败', error.message);
  process.exitCode = 1;
});
// end
