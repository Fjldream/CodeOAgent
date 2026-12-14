// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import test from 'node:test';
import {verifyEditParity} from './edit-parity-fixture.mjs';

test('工程 /chat 与共享助手 /edit 同题回归，保留首页、断线接回、保存和模拟发布一致',
  {timeout:45000},async()=>{ await verifyEditParity(); });
// end
