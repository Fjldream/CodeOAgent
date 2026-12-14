// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
// Prefer an explicit runtime-login target. A discussion about a signed-in business
// page or the development centre's login should keep the normal conversation context.
export function mentionsRuntimeLoginPage(message) {
  return !/(?:开发中心|运维中心)(?:的)?登录/u.test(message) &&
    /(?:运行(?:态|端)?|工程|项目|应用|系统)?(?:的)?(?:登录|登陆)(?:页面|界面|画面|页)|(?:运行态|运行端|工程)登录(?:外观|样式|背景|文案)|\blog[ -]?in\s+(?:page|screen)\b/iu.test(message);
}
// end
