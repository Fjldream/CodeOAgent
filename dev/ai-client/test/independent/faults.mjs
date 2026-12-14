// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
// Supplemental probes for frozen build e50d55b973d3703f. Excluded from the 100 scored tasks.
export const faults = [
  {
    id: 'F01', kind: 'simple', title: '釉料回收交班', metric: '本班回收净重', unit: 'kg', value: 42.5,
    items: ['青瓷线', '白瓷线', '彩釉线'], values: [28.5, 0, 14],
    prompt: '做一张“釉料回收交班”模拟数据看板。本班回收净重 42.5 kg，依次列青瓷线 28.5 kg、白瓷线 0 kg、彩釉线 14 kg。总量和每行都标 kg，零值保留。'
  },
  {
    id: 'F02', kind: 'interaction', title: '剧场票根复核', metric: '收回票根', unit: '张', value: 417,
    items: ['午场东厅', '晚场西厅', '午场西厅'], values: [160, 124, 133], keyword: '午场',
    prompt: '请做“剧场票根复核”模拟页。收回票根 417 张，按顺序列出午场东厅 160 张正常、晚场西厅 124 张正常、午场西厅 133 张待核。关键词和状态同时生效，搜午场有两行，再选待核只留午场西厅。点详情弹窗显示该行厅名、票数和状态，关闭保留筛选，重置恢复全部。'
  },
  {
    id: 'F03', kind: 'multi', title: '育苗盘出圃', metric: '今日出圃', unit: '盘', value: 265,
    items: ['罗勒苗', '紫苏苗', '薄荷苗'], values: [82, 76, 107],
    prompt: '给育苗站做两个模拟页面。首页标题“育苗盘出圃”，今日出圃 265 盘，按罗勒苗 82 盘、紫苏苗 76 盘、薄荷苗 107 盘排列。点导航“详情”进入“育苗盘出圃详情”，保留同一批明细。点详情页的“返回”回到首页，导航高亮随页面切换。'
  },
  {
    id: 'F04', kind: 'simple', title: '古籍修复工序交接', metric: '今日交接', unit: '册', value: 63,
    items: ['书叶清洁与编号', '破损书叶托补复核', '装订完成待入库'], values: [25, 22, 16],
    prompt: '做一个“古籍修复工序交接”模拟页面。今日交接 63 册，依次显示书叶清洁与编号 25 册、破损书叶托补复核 22 册、装订完成待入库 16 册。手机竖屏 375 像素宽时工序名称可换行，数量和单位完整可见，整页和各行都不用左右滚动。'
  }
];

const home = 'src/views/home/HomePage.vue';
const detail = 'src/views/details/Detail1.vue';
const mutations = {
  F01: { file: home, before: 'const unit="kg";', after: 'const unit="g";' },
  F02: {
    file: home,
    before: "status.value==='全部' || row.state===status.value",
    after: "term.value.trim()!=='' || status.value==='全部' || row.state===status.value"
  },
  F03: { file: detail, before: "navigate('home')", after: "navigate('detail1')" },
  F04: {
    file: home,
    before: '</style>',
    after: '@media(max-width:760px) { .record { min-width:840px } }\n</style>'
  }
};

export function faultyModel(item, base) {
  const mutation = mutations[item.id];
  if (!mutation) throw Error('未知负例 ' + item.id);
  const stage = mutation.file === home ? 'patch' : 'create';
  let injected = false;
  const generate = async request => {
    const callIndex = base.calls.length;
    let response;
    try {
      response = await base(request);
    } catch (error) {
      // The base double records a detail patch but only implements detail creation.
      // Supply the inverse edit only when the client requests it on the faulty file.
      if (injected && item.id === 'F03' && request.stage === 'patch' && request.file === detail &&
          error.message === '脚本模拟模型没有适用的回包 patch ' + detail && request.source?.includes(mutation.after)) {
        return { changes: [{ before: mutation.after, after: mutation.before }] };
      }
      throw error;
    }
    if (injected || request.file !== mutation.file || request.stage !== stage) return response;

    const source = stage === 'create' ? response.source : response.changes[0].after;
    if (source.split(mutation.before).length !== 2) throw Error(item.id + ' 注入位置不唯一或缺失');
    const changed = source.replace(mutation.before, mutation.after);
    if (stage === 'create') response.source = changed;
    else response.changes[0].after = changed;
    injected = true;
    base.calls[callIndex].fault = true;
    return response;
  };
  generate.calls = base.calls;
  return generate;
}
// end
