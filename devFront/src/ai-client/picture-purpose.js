// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
// Only route explicit uses locally. A bare attachment or conflicting instructions need the customer's choice.
export function picturePurpose(text) {
  const request = text.trim().toLowerCase();
  const reference = /照着|照这|参考(?!图(?:片)?(?:放|贴|插|加|显示|展示|渲染|用作))|参照|仿照|模仿|复刻|还原|按(?:照)?(?:这张|此|该|附)?图.{0,12}(?:做|写|生成|设计|改)|(?:做|设计|改)(?:成|一个|个|一版)?.{0,6}(?:图中|图里|这样|一样|类似).{0,8}(?:效果|页面|界面|布局|风格)|(?:效果|样式|布局)(?:跟|像|与).{0,8}图|look like|recreate|reference design/u;
  const display = /原图|插入|嵌入|渲染(?:到|在)|粘到|贴到|粘贴到|(?:放|加|挂)[到在进上]|(?:这张图|这张照片|图片)(?:用到|用在|用于)|显示(?:这张|该|此|图片|原图)|展示(?:这张|该|此|图片|原图)|(?:用作|当作|作为|设为|用做|当成|做成|做|当)(?:.{0,10})(?:背景|横幅|封面|配图|标志|头像|logo|banner)|(?:替换|换成|换为).{0,8}(?:这张图|这张照片|原图)|(?:place|insert|display|embed) (?:this |the )?(?:photo|image)/u;
  let useReference = false, useAsset = false;
  for (const clause of request.split(/[，,。；;！？\n]|但(?:是)?|而是/u)) {
    const positive = clause.replace(/(?:不要|不用|无需|别|不需要|不是).*/u,'');
    useReference ||= reference.test(positive);
    useAsset ||= display.test(positive);
  }
  return useReference === useAsset ? undefined : useReference ? 'reference' : 'asset';
}

export const picturePurposeQuestion = {
  title:'这张图片要怎么用？',
  options:[
    {value:'asset',label:'在页面上显示原图',detail:'把图片加入工程，随页面一起发布'},
    {value:'reference',label:'参考图片做界面',detail:'根据图片生成可编辑的页面'},
  ],
};
// end
