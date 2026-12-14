// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
// Unscored transport calibration. These examples never enter the independent set.
export const pilot=['simple','multi','turn','image','trend','alarm','long','interaction'].map((kind,i)=>({
  id:'Z0'+(i+1),kind,title:'接口校准第'+(i+1)+'例',metric:'文件量',unit:'件',value:8,
  items:['南区甲','北区乙','南区丙'],values:[2,1,5],
  prompt:(kind==='image'?'参考这张图做一个页面。':'')+'测试校准页，显示文件量和三个明细'+(i+1),
  ...(kind==='turn'?{followup:'把第二条改成三件，总数改十件。',after:10,afterValues:[2,3,5]}:{}),
  ...(kind==='image'?{layout:'right',accent:'#3866aa'}:{}),
  ...(kind==='trend'?{series:[3,4,8]}:{}),
  ...(kind==='interaction'?{keyword:'南区'}:{}),
}));
// end
