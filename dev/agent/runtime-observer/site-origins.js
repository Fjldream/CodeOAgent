// modified by jinlong.feng at 2026-12-12 开发助手上线准备
export const siteOrigins = [
  ...[5179,5175,4175].flatMap(port => ['127.0.0.1','localhost'].map(host =>
    ({origin:'http://' + host + ':' + port, native:true}))),
];
// end
