// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
export function freezeRuntimeSources(actor, bindings, bindingCatalog) {
  return bindingCatalog.deployedSources(actor, bindings);
}
// end
