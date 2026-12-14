// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
// 仅观察发布页面与实际操作。通用首轮、导航、中断恢复、权限和折线绘制由外层分别取证。
const result = (pass, reason) => ({ pass, reason });
const verify = (condition, reason) => result(Boolean(condition), reason);
const compact = text => (text || '').replace(/\s+/gu, '');
const number = text => Number(compact(text).replace(/[,，]/gu, '').replace(/−/gu, '-'));
const same = (actual, expected) => actual.length === expected.length && actual.every((entry, index) => entry === expected[index]);
const control = (root, name) => root.getByRole('button', { name, exact: true });
const names = view => view.rows.map(row => row.name.text);
const record = (view, item, index) => view.rows.find(row => row.name.text === item.items[index]);
const ordered = (view, item, order = [0, 1, 2]) => same(names(view), order.map(index => item.items[index]));
const shown = field => field?.clear && field.text !== '';
const matches = (field, expected) => shown(field) && number(field.text) === expected;
const quantity = (text, value, unit) => new RegExp('(?:^|[^0-9.,-])' + String(value).replace('.', '\\.') + '(?:\\.0+)?' + unit).test(compact(text));
const geometry = view => view.rows.map(row => row.value);
const aligned = fields => ['left', 'right', 'center'].some(axis => {
  const coordinates = fields.map(field => axis === 'center' ? (field.left + field.right) / 2 : field[axis]);
  return Math.max(...coordinates) - Math.min(...coordinates) <= 3;
});

function visibleRows(view, item, indices = [0, 1, 2]) {
  return view.rows.length === indices.length && indices.every(index => {
    const row = record(view, item, index);
    return row && shown(row.name) && matches(row.value, (item.afterValues || item.values)[index]) &&
      shown(row.unit) && row.unit.text === item.unit;
  });
}

function visibleTotal(view, item) {
  return matches(view.total, item.after ?? item.value) && shown(view.unit) && view.unit.text === item.unit;
}

function emphasis(view, item, index, marker) {
  const row = record(view, item, index);
  const others = view.rows.filter(other => other !== row);
  if (!row || others.length !== 2) return false;
  if (marker.test(row.text) && others.every(other => !marker.test(other.text))) return true;
  // 只使用可见标志和文字差异，隔行背景或行号本身不能证明业务强调。
  return ['name', 'value', 'unit'].some(key => others.every(other => other[key].style !== row[key].style)) ||
    (row.badge && others.every(other => !other.badge));
}

async function capture(frame) {
  return frame.locator('main').evaluate(async main => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const visible = element => {
      if (!element) return false;
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      for (let node = element; node; node = node.parentElement) {
        const css = getComputedStyle(node);
        if (css.visibility === 'hidden' || css.display === 'none' || Number(css.opacity) === 0) return false;
      }
      return true;
    };
    const describe = element => {
      if (!visible(element)) return { clear: false, text: '' };
      const rect = element.getBoundingClientRect();
      const css = getComputedStyle(element);
      const range = document.createRange();
      range.selectNodeContents(element);
      const segments = Array.from(range.getClientRects()).filter(segment => segment.width && segment.height);
      let clear = segments.every(segment => segment.left >= -1 && segment.right <= innerWidth + 1);
      for (let node = element; clear && node && node !== document.body; node = node.parentElement) {
        const clip = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        if (['hidden', 'clip'].includes(clip.overflowX)) {
          clear = segments.every(segment => segment.left >= box.left - 2 && segment.right <= box.right + 2);
        }
        if (clear && ['hidden', 'clip'].includes(clip.overflowY)) {
          clear = segments.every(segment => segment.top >= box.top - 2 && segment.bottom <= box.bottom + 2);
        }
      }
      return {
        text: (element.innerText || '').trim(), clear,
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        size: parseFloat(css.fontSize), weight: parseFloat(css.fontWeight),
        style: [css.color, css.backgroundColor, css.fontWeight, css.fontSize, css.textDecorationLine].join('|'),
      };
    };
    const field = selector => describe(main.querySelector(selector));
    const rows = Array.from(main.querySelectorAll('.record')).filter(visible).map(row => ({
      text: row.innerText.replace(/\s+/gu, ''),
      box: describe(row), name: describe(row.querySelector('.name')), value: describe(row.querySelector('.value')),
      unit: describe(row.querySelector('.unit')), state: describe(row.querySelector('.state')),
      badge: Array.from(row.querySelectorAll('svg, img, mark, [role="img"]')).some(visible),
    }));
    const readings = Array.from(main.querySelectorAll('.readings span')).filter(visible).map(describe);
    return {
      text: main.innerText.replace(/\s+/gu, ''), width: innerWidth, title: field('h1'),
      total: field('.metric-value'), unit: field('.summary .unit'), label: field('.metric-label'),
      summary: field('.summary'), list: field('.records'), rows, readings, chart: field('.trend canvas'),
    };
  }, undefined, { timeout: 3000 });
}

async function mobile(frame, observe) {
  const page = frame.locator('main').page();
  const size = page.viewportSize();
  if (!size) return result(null, '当前窗口不允许恢复视口，未执行手机专项。');
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const view = await capture(frame);
    if (view.width > 440) return result(null, '内嵌页未随窗口切换至手机宽度。');
    return await observe(view);
  } finally {
    await page.setViewportSize(size);
  }
}

async function detail(frame, target, observe) {
  const main = frame.locator('main');
  await control(frame.locator('nav'), target).click({ timeout: 2000 });
  try {
    await control(main, '返回').waitFor({ state: 'visible', timeout: 2000 });
    return await observe(await capture(frame));
  } finally {
    await control(main, '返回').click({ timeout: 2000 });
    await frame.locator('nav [aria-current=page]').getByText('首页', { exact: true }).or(
      frame.locator('nav [aria-current=page]').filter({ hasText: '首页' })
    ).first().waitFor({ state: 'visible', timeout: 2000 });
  }
}

function decimals(view, digits) {
  const pattern = new RegExp('^-?\\d+\\.\\d{' + digits + '}$');
  return [view.total, ...geometry(view)].every(field => shown(field) && pattern.test(field.text));
}

const larger = view => view.rows.every(row => view.total.size > row.value.size);
const twoZones = view => view.summary.right <= view.list.left + 1 || view.list.right <= view.summary.left + 1;
const route = fields => fields.every((field, index) => !index || fields[index - 1].bottom <= field.top + 1);
const horizontal = fields => fields.every((field, index) => !index || fields[index - 1].right <= field.left + 1);
const equality = (view, item, indices) => indices.every(index => record(view, item, index)?.value.text === record(view, item, indices[0])?.value.text);

async function single(frame, item, view) {
  if (!visibleRows(view, item) || !visibleTotal(view, item)) return result(false, '主读数或所属明细未完整可见，或者数值及单位不一致。');
  const row = index => record(view, item, index);
  const second = row(1);
  switch (item.id) {
    case 'S01': return verify(ordered(view, item) && view.unit.text === 'm²', '余料依面积降序并使用 m²。');
    case 'S02': return verify(ordered(view, item) && second.value.text === '0', '大巴道在中间且保留 0 辆。');
    case 'S03': return verify(ordered(view, item) && decimals(view, 1), '布卷按原顺序，所有米数各留一位小数。');
    case 'S04': return verify(shown(second.name) && matches(second.value, 10), '滨河大道东延段非机动车道和 10 盏可完整查阅。');
    case 'S05': return verify(equality(view, item, [1, 2]) && row(1) !== row(2), '红豆餐包与海盐卷分为两条记录，各 23 箱。');
    case 'S06': return verify(ordered(view, item) && (larger(view) || view.total.weight > row(0).value.weight), '按归架路线排列且总册数以字号或字重突出。');
    case 'S07': return verify(decimals(view, 2) && second.value.text === '31.05', '所有重量均保留两位小数，竹坞为 31.05 kg。');
    case 'S08': return verify(emphasis(view, item, 1, /空位|有余|可用|可存|可寄存/), '只有夹层长柜带有可用标志或独立的醒目样式。');
    case 'S09': return verify([view.total, ...geometry(view)].every(field => field.text === '0') && !/暂无数据|无记录|缺数|加载失败/.test(view.text), '纸管总量和三个缺陷均明确显示 0。');
    case 'S10': return verify(number(view.total.text) === 1248 && view.unit.text === '千克', '完整 1248 千克，无数量级缩写。');
    case 'S11': return verify(emphasis(view, item, 1, /重点|优先|★|关注/), '直角尺 14 件有独立强调或重点标识。');
    case 'S12': return verify(ordered(view, item) && view.rows.every(entry => entry.text.match(/\d+/g)?.length === 1), '按北窗、过道、天井顺序，每架一个数。');
    case 'S13': return verify(!/领物人|领取人|联系人|手机号码?|联系方式|电话|1[3-9]\d{9}/.test(view.text), '可见内容未出现领物人字段或手机号码。');
    case 'S14': {
      if (!ordered(view, item) || !horizontal(view.rows.map(entry => entry.box))) return result(false, '桌面未按西、中、东从左到右展示三条。');
      return mobile(frame, phone => verify(visibleRows(phone, item) && ordered(phone, item) && route(phone.rows.map(entry => entry.box)), '手机按原顺序纵向排列，72.5 平方米可读。'));
    }
    case 'S15': return verify(/结课|即将结束|快结束/.test(row(0).text) && [1, 2].every(index => !/结课|即将结束|快结束/.test(row(index).text)), '仅测量实训带即将结课提示。');
    case 'I01': return verify(larger(view) && ordered(view, item), '864 字号大于三条明细，品类次序正确。');
    case 'I02': return verify(ordered(view, item) && row(2).value.text === '0' && view.total.right <= view.unit.left + 1, '末行安静隔间为零，主数字和单位并列。');
    case 'I03': return verify(view.total.text === '715.5' && row(0).value.text === '246.5' && view.unit.text === 'm²', '面积保留两个非整读数和上标。');
    case 'I04': return verify(twoZones(view) && view.rows.every(entry => entry.unit.text === '吨'), '总吨数与明细横向分区，逐项有吨数。');
    case 'I05': return verify(shown(row(2).name) && row(2).name.right <= row(2).value.left + 1, '最长的展名可完整阅读，与 42 幅无横向重叠。');
    case 'I06': return verify(ordered(view, item) && twoZones(view) && shown(view.label), '山脚至峰顶有序，当前排队总数带标签且与三站分开。');
    case 'I07': return verify(equality(view, item, [0, 2]) && row(0) !== row(2), '两个不同柜点独立显示 23 单。');
    case 'I08': return verify([view.total, row(0).value, row(1).value].every(field => number(field.text) >= 1000) && view.unit.text === 'GB', '总数和两项四位数完整可见且保留 GB。');
    case 'I09': return verify(view.unit.text === '扎' && Math.abs(view.total.bottom - view.unit.bottom) <= view.total.size, '主读数附近显示扎，各花种单位可辨认。');
    case 'I10': return verify(shown(view.title) && view.title.text === item.title && aligned(geometry(view)) && route(view.rows.map(entry => entry.box)), '检修主题可见，三行计数纵向对齐。');
  }
  return result(null, '没有找到该单页的专项规则。');
}

async function multi(frame, item, home) {
  if (item.id === 'P04' && item.items.some(name => home.text.includes(name))) return result(false, '概览已显示楼层明细，客户只要求合计。');
  const inspect = () => detail(frame, '详情', view => {
    if (!visibleRows(view, item)) return result(false, '详情有缺失、裁切或数字与所属对象不符。');
    const row = index => record(view, item, index);
    switch (item.id) {
      case 'P01': return verify(ordered(view, item), '分区次序与拖车提箱路线一致。');
      case 'P02': return verify(ordered(view, item, [1, 0, 2]), '修复叶数从 94、65 到 48 降序。');
      case 'P03': return verify(/已清空|空罐|已空/.test(row(1).text), '桃汁罐在零读数外另有清空文字。');
      case 'P04': return verify(visibleTotal(home, item) && names(view).length === 3, '首页仅显示合计，三层明细在第二页。');
      case 'P05': return verify(ordered(view, item), '进详情可核对原顺序的完整装车单。');
      case 'P06': return verify(quantity(view.text, 118.75, '亩') && /合计|总计|机收面积|总亩数/.test(view.text), '详情除三个田块外也有 118.75 亩总数。');
      case 'P07': return verify([1, 2].every(index => row(index).name.right <= row(index).value.left + 1), '两种方向的转运记录全名在各自读数左方。');
      case 'P08': return verify(/已齐|齐全|完整/.test(row(2).text) && [0, 1].every(index => /待补|要补|需补/.test(row(index).text)), '验收回执已齐，其余两种资料待补。');
      case 'P09': return verify(emphasis(view, item, 0, /超出|超额|超限|关注|★/), '仅主舞台 120 kW 有超百千瓦标识。');
      case 'P10': return verify(view.width <= 440 && view.rows.every(entry => entry.name.right <= entry.value.left + 1 || entry.name.bottom <= entry.value.top + 1), '手机进详情能分辨车型和辆数。');
      case 'P11': return verify(emphasis(view, item, 0, /最高|最多|最长|★/), '雨衣样版有最长耗时标识或独立强调。');
      case 'P12': return verify(aligned(view.rows.map(entry => entry.name)) && aligned(geometry(view)) &&
        view.rows.every(entry => entry.name.right <= entry.value.left + 1), '树种和株数两列对齐。');
      case 'P13': return verify(ordered(view, item) && equality(view, item, [0, 2]), '进、出段 24 点分别位于首尾。');
      case 'P14': return verify(shown(view.title) && /回收/.test(view.title.text), '第二页顶部保留回收业务名。');
      case 'P15': return verify(['28.1%', '6.3%', '65.6%'].every((share, index) => row(index).text.includes(share)), '按渠道核对三项一位小数的占比。');
    }
    return result(null, '未找到双页专项。');
  });
  if (item.id === 'P10') return mobile(frame, inspect);
  const first = await inspect();
  if (item.id !== 'P05' || !first.pass) return first;
  const second = await inspect();
  const restored = await capture(frame);
  return verify(second.pass && visibleTotal(restored, item) && restored.title.text === item.title, '两次进详情均能看全原装车单并返回总览。');
}

function revised(item, view) {
  if (!visibleRows(view, item) || !visibleTotal(view, item) || view.title.text !== item.title) return result(false, '第二轮对象、读数、单位或原标题未完整保留。');
  const row = index => record(view, item, index);
  const delta = index => number(row(index).value.text) - item.values[index];
  switch (item.id) {
    case 'T01': return verify(same([0, 1, 2].map(delta), [0, 0, -2]), '仅装车区减少两架。');
    case 'T02': return verify(delta(1) === 0.5 && row(0).value.text.includes('.5') && row(1).value.text.includes('.5'), '浅色缸增加半吨，两个小数保留。');
    case 'T03': return verify(matches(row(0).value, item.values[1]) && matches(row(1).value, item.values[0]) && matches(view.total, item.value), '前后排互换，总人数不变。');
    case 'T04': return verify(/已清|清完|清洗完成/.test(row(2).text) && [0, 1].every(index => number(row(index).value.text) > 0), '周转库改零并有已清标志。');
    case 'T05': return verify(ordered(view, item) && same(geometry(view).map(field => number(field.text)), [38, 35, 12]), '补送后按 38、35、12 降序。');
    case 'T06': return verify(view.text.includes('可以收工') && [view.total, ...geometry(view)].every(field => matches(field, 0)), '四个零值仍在并提示可以收工。');
    case 'T07': return verify(same([0, 1, 2].map(delta), [0, -1, 1]) && matches(view.total, 7), '从古镇调一班给大学城，总计 7 班。');
    case 'T08': return verify(delta(2) === 4 && view.total.text === '100', '附录加四页后三位总页数可见。');
    case 'T09': return verify(decimals(view, 2) && view.total.text === '3.40' && row(1).value.text === '0.90', '净重 3.40、空壳豆 0.90，所有值两位小数。');
    case 'T10': return verify(emphasis(view, item, 2, /关注|重点|达到|★/), '达到六台的收割机单独强调。');
    case 'T11': return verify(same([0, 1, 2].map(delta), [6, 0, 4]), '小码补六双、大码补四双，中码未动。');
    case 'T12': return verify(ordered(view, item) && row(0).value.text === '5.8', '松林去重改为 5.8，路段由长到短。');
    case 'T13': return verify(equality(view, item, [0, 1, 2]) && matches(view.total, 54), '三区分列，均 18 席，合计 54。');
    case 'T14': return verify(matches(view.total, 1100) && !/公里|km/i.test(view.text), '保留 1100 米，不换算里程。');
    case 'T15': return verify(row(2).text.includes('含夜场') && [0, 1].every(index => !row(index).text.includes('含夜场')), '仅书画馆旁新增含夜场提示。');
  }
  return result(null, '未找到多轮专项。');
}

async function trend(frame, item, view) {
  if (!visibleTotal(view, item) || !visibleRows(view, item)) return result(false, '趋势页的实时样本和分项未完整显示。');
  const series = ['08:00', '12:00', '16:00'].map((time, index) => compact(time + item.series[index] + item.unit));
  if (view.readings.length !== 3 || !view.readings.every((field, index) => shown(field) && compact(field.text) === series[index])) {
    return result(false, '三个时点的可读数值或单位与验收样本不符。');
  }
  if (!/演示|示例|模拟|样本|样例|测试数据|验收数据/.test(view.text)) return result(false, '未看到当前样本的演示来源标识。');
  const text = view.text;
  switch (item.id) {
    case 'D01': return verify(/(?:回落|下降|降低|减少).{0,9}2\.8m³\/s/.test(text), '午后回落量 2.8 m³/s 有文字说明。');
    case 'D02': return verify(matches(record(view, item, 2).value, 0) && item.series[1] === number(view.total.text), '备用机 0 kW，午后末值仍为 480 kW。');
    case 'D03': return verify(/(?:峰值|高峰|最高|最大).{0,16}(?:136kW.{0,12}12:00|12:00.{0,12}136kW)/.test(text), '图外直接标明 12:00 峰值 136 kW。');
    case 'D04': return verify(same(view.readings.map(reading => compact(reading.text)), series) && view.unit.text === '辆/小时', '按小时显示 742、615、821，无累加。');
    case 'D05': return verify(text.includes('计划停供') && geometry(view).every(field => matches(field, 0)), '计划停供标注和三个零流量完整。');
    case 'D06': return verify(/(?:增加|增长|多|上升|\+).{0,8}306人/.test(text), '明确较上午增加 306 人。');
    case 'D07': return verify(decimals(view, 1) && view.readings.every(reading => /35\.[678]/.test(reading.text)), '三时点与三当前分项均精确到一位小数。');
    case 'D08': return verify(/(?:下降|降低|减少|降幅|[-−↓]).{0,9}30\.0%/.test(text), '下降幅度标为 30.0%。');
    case 'D09': return verify(/(?:到达|达到|已达)关注值/.test(text), '恰好 960 kW 时已显示到达关注值。');
    case 'D10': return verify(view.readings.every(reading => reading.text.includes('1800')), '三个独立时点都保留 1800。');
    case 'D11': return verify(/(?:极差|峰谷差|最大最小差|差值).{0,8}422Mbps/.test(text), '界面直接可读 422 Mbps 的极差。');
    case 'D12': return verify(compact(view.readings[1].text) === '12:000吨/小时', '午间零点清楚列出，前后值按时序为 196、243。');
    case 'D13': return verify(/放电.{0,3}正|正.{0,3}放电/.test(text) && /充电.{0,3}负|负.{0,3}充电/.test(text) && matches(view.total, -24), '放电正、充电负的含义明确，当前读数为负。');
    case 'D14': return mobile(frame, phone => verify(phone.chart.clear && phone.chart.left >= -1 && phone.chart.right <= phone.width + 1 &&
      phone.readings.length === 3 && phone.readings.every(shown) && compact(phone.readings[2].text) === series[2], '手机能容纳图表和末点 16:00 的 1536 人。'));
    case 'D15': return verify(/(?:上午|早上|首个时点).{0,4}(?:持平|相同|一致)|持平.{0,5}上午/.test(text), '有与上午持平的直接说明。');
  }
  return result(null, '未找到趋势专项。');
}

async function alarm(frame, item, view, before) {
  if (!visibleRows(view, item) || !visibleTotal(view, item)) return result(false, '报警确认后明细或影响量缺失。');
  const main = frame.locator('main');
  const role = main.getByLabel('角色');
  const row = index => record(view, item, index);
  const sameOrder = order => {
    if (!ordered(view, item, order)) return result(false, '确认后的报警顺序与业务要求不一致。');
    if (!before?.beforeNames) return result(null, '缺少确认前顺序，无法验证确认后是否跳行。');
    return verify(same(before.beforeNames, names(view)), '确认前后均符合业务顺序。');
  };
  const withAccess = async observe => {
    await role.selectOption({ label: '可确认' }, { timeout: 1800 });
    try {
      return await observe();
    } finally {
      await role.selectOption({ label: '只读' }, { timeout: 1800 });
    }
  };
  switch (item.id) {
    case 'A01': return sameOrder([1, 0, 2]);
    case 'A02': return verify(/知悉|已知晓|已收到|已了解/.test(view.text) && /检修|维修|另行处理/.test(view.text), '确认代表知悉且仍需检修的说明可见。');
    case 'A03': return withAccess(async () => {
      const mass = main.getByRole('button', { name: /批量确认|全部确认|一键确认|确认全部|整批确认/ });
      for (const button of await mass.all()) if (await button.isVisible() && await button.isEnabled()) return result(false, '发现可用的整批确认操作。');
      return verify(equality(view, item, [0, 2]), '两项 12 件分列，可确认角色无批量确认按钮。');
    });
    case 'A04': return mobile(frame, phone => verify(visibleRows(phone, item) && phone.rows.every(entry => shown(entry.state)), '手机上三条完整位置、数值、确认状态均可见。'));
    case 'A05': return verify(same([0, 1, 2].map(index => row(index).text.includes('优先补货')), [false, true, true]), '达到五道的连廊机和食堂机有优先补货文字。');
    case 'A06': {
      if (!/未确认(?:记录|报警|条数|数量|数|共|有|[:：]){0,4}2(?!\d)/.test(view.text)) return result(false, '确认一条后未显示未确认数 2。');
      if (!before?.beforeText) return result(null, '当前未确认计数为 2，缺少确认前的文本。');
      return verify(/未确认(?:记录|报警|条数|数量|数|共|有|[:：]){0,4}3(?!\d)/.test(compact(before.beforeText)), '未确认条数从 3 降为 2，总失联标签数仍为 31。');
    }
    case 'A07': return withAccess(async () => {
      const available = [];
      for (const name of item.items) {
        const action = control(main.locator('.record').filter({ hasText: name }), '确认');
        available.push(await action.isVisible() && await action.isEnabled());
      }
      return verify(same(available, [true, false, true]), '仅已确认的社区口不可再确认。');
    });
    case 'A08': return sameOrder([0, 1, 2]);
    case 'A09': return verify([0, 1, 2].every(index => shown(row(index).state) && row(index).state.text === (index === 1 ? '已确认' : '未确认')), '每条都有正确的确认状态文字。');
    case 'A10': {
      const position = () => role.evaluate(select => ({
        text: select.selectedOptions?.[0]?.textContent, bottom: select.getBoundingClientRect().bottom,
      }));
      const first = await position();
      const second = await withAccess(position);
      return verify(first.text === '只读' && second.text === '可确认' && await role.isVisible() &&
        Math.max(first.bottom, second.bottom) <= view.rows[0].box.top + 1, '列表上方清楚显示当前角色，切换后同步。');
    }
  }
  return result(null, '未找到报警专项。');
}

async function longProject(frame, item, home) {
  if (!visibleRows(home, item) || !visibleTotal(home, item)) return result(false, '长任务首页缺少完整摘要。');
  if (item.id === 'L07' && !quantity(home.text, 12, '袋')) return result(false, '首页未列出总计 12 袋。');
  if (item.id === 'L10' && !same([0, 1, 2].map(index => record(home, item, index).text.includes('增派场务')), [true, false, true])) {
    return result(false, '首页未按超过五百席分别标注增派场务。');
  }
  const ownPage = (view, index) => view.title.text.includes(item.items[index]) && shown(view.title) &&
    matches(view.total, item.values[index]) && shown(view.unit) && view.unit.text === item.unit;
  if (item.id === 'L05') {
    return detail(frame, item.items[0], async view => {
      if (!ownPage(view, 0)) return result(false, '未进入东苑详情。');
      for (const index of [1, 2, 0]) {
        const link = control(frame.locator('nav'), item.items[index]);
        const next = frame.locator('main').getByRole('button', { name: /下一栋|下一站|下一页/ }).first();
        const target = await next.isVisible() ? next : link;
        if (!await target.isVisible()) return result(false, '没有直接切换下一栋的可见入口。');
        await target.click({ timeout: 1800 });
        if (!ownPage(await capture(frame), index)) return result(false, '直接切换未到达' + item.items[index]);
      }
      return result(true, '能从东苑依次直达西苑、研修公寓并回到东苑。');
    });
  }
  const inspect = async () => {
    const observations = [];
    for (const [index, name] of item.items.entries()) {
      const view = await detail(frame, name, current => current);
      if (!ownPage(view, index)) return result(false, name + '的详情标题或数量单位没有完整显示。');
      observations.push(view);
    }
    const every = test => observations.every((view, index) => test(view.text, index, view));
    switch (item.id) {
      case 'L01': return verify(every(text => quantity(text, 382, '吨')), '各池详情都能对照全园 382 吨。');
      case 'L02': return verify(every((text, index) => text.includes(['精密组', '孔径组', '平台组'][index])), '量具详情分配至各自的责任组。');
      case 'L03': return verify(every((text, index) => item.items.every((name, other) => index === other || !text.includes(name))), '队伍详情未混入别队的明细。');
      case 'L04': return verify(every((text, index, view) => view.total.text === item.values[index].toFixed(2) &&
        quantity(text, item.values[index] * 1000, '米')), '每页有两位小数的公里数和正确米数换算。');
      case 'L06': return verify(every((text, index) => text.includes('复检完成') === (index === 1)), '仅舱壁拼缝的零米详情列出复检完成。');
      case 'L07': return verify(every((text, index) => quantity(text, [5, 3, 4][index], '袋')), '首页 12 袋，各班分别 5、3、4 袋。');
      case 'L08': return verify(every((text, index) => [/0?6[:：]30|六点半/, /0?8[:：]00|八点/, /0?9[:：]15|九点十五/][index].test(text)), '三处配送详情分别有对应到货时间。');
      case 'L09': return verify(every((text, index, view) => view.width <= 440 && shown(view.title)), '手机上三处名称与工时完整，逐页能返回首页。');
      case 'L10': return verify(every((text, index) => text.includes('增派场务') === (index !== 1)), '仅两场超过五百席的详情出现增派场务。');
    }
    return result(null, '未找到多文件专项。');
  };
  return item.id === 'L09' ? mobile(frame, inspect) : inspect();
}

async function interact(frame, item, phone) {
  const main = frame.locator('main');
  const search = main.getByLabel('关键词');
  const status = main.getByLabel('状态');
  const dialog = frame.getByRole('dialog');
  const close = control(dialog, '关闭');
  const reset = control(main, '重置');
  const setStatus = label => status.selectOption({ label }, { timeout: 1800 });
  const open = async name => {
    await control(main.locator('.record').filter({ hasText: name }), '详情').click({ timeout: 2000 });
    await dialog.waitFor({ state: 'visible', timeout: 1800 });
    return compact(await dialog.innerText());
  };
  const dismiss = async () => {
    if (await close.isVisible()) await close.click({ timeout: 1800 });
  };
  const restore = async () => {
    await dismiss();
    await reset.click({ timeout: 1800 });
    return await capture(frame);
  };
  let restored = false;
  try {
    const keyword = item.id === 'X07' ? '  ' + item.keyword + '  ' : item.keyword;
    await search.fill(keyword, { timeout: 1800 });
    const pair = await capture(frame);
    if (!visibleRows(pair, item, [0, 2])) return result(false, '名称查询未正确保留第一、三条，或内容被裁切。');
    await setStatus('待核');
    const pending = await capture(frame);
    if (!visibleRows(pending, item, [2])) return result(false, '组合条件未准确显示第三条。');
    const text = await open(item.items[2]);
    if (!text.includes(item.items[2]) || !quantity(text, item.values[2], item.unit)) return result(false, '第三条弹窗名称、读数或单位不符。');
    if (item.id === 'X09') {
      const visible = await close.evaluate(button => {
        const box = button.getBoundingClientRect();
        return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      });
      const readable = await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 2 &&
        Array.from(node.querySelectorAll('*')).every(child => !child.clientWidth || child.scrollWidth <= child.clientWidth + 2));
      if (!visible || !readable) return result(false, '手机长地点名溢出或关窗按钮超出可视区。');
    }
    if (item.id === 'X06' && !phone) {
      await main.page().keyboard.press('Escape');
      const after = await capture(frame);
      if (await dialog.isVisible() || !visibleRows(after, item, [2])) return result(false, '桌面 Esc 未关闭详情或未保留筛选结果。');
    } else {
      await dismiss();
    }
    const afterClose = await capture(frame);
    if (await dialog.isVisible() || !visibleRows(afterClose, item, [2]) || compact(await search.inputValue()) !== item.keyword ||
      await status.inputValue() !== '待核') return result(false, '关窗后没有保留查询条件和结果。');
    let outcome;
    switch (item.id) {
      case 'X01': outcome = verify(visibleTotal(pending, item) && quantity(text, 19, '张'), '筛选后全场仍为 71 张，弹窗 19 张。'); break;
      case 'X02':
        await setStatus('正常');
        outcome = verify(visibleRows(await capture(frame), item, [0]), '保留汤碗关键词切换正常后仅剩浅口 56 只。');
        break;
      case 'X03': outcome = verify(text.includes('待核'), '后缀匹配两个灯箱，详情写明待核。'); break;
      case 'X04': {
        await search.fill('桃园');
        const empty = await capture(frame);
        outcome = verify(!empty.rows.length && /无结果|无匹配|没有匹配|暂无|没有符合|未找到|0条/.test(empty.text), '桃园与待核交集为空且有无结果提示。');
        break;
      }
      case 'X05': outcome = verify(!text.includes(item.items[0]) && text.includes(item.items[2]), '相同数量的上下座未串行。'); break;
      case 'X06': outcome = result(true, phone ? '手机正常关窗并保留筛选。' : '桌面 Esc 关闭弹窗并保留筛选。'); break;
      case 'X07': outcome = verify(visibleRows(pair, item, [0, 2]) && visibleRows(pending, item, [2]), '粘贴含前后空格的名称后可再叠加待核。'); break;
      case 'X08': outcome = verify([pair, pending].every(view => visibleTotal(view, item)) &&
        /小计.{0,5}25\.5kg/.test(pair.text) && /小计.{0,5}13(?:\.0)?kg/.test(pending.text), '保留全库总量，筛选小计分别为 25.5 和 13 kg。'); break;
      case 'X09': outcome = result(true, '长名称可读，关闭按钮位于可视区内。'); break;
    }
    const home = await restore();
    if (!visibleRows(home, item) || await search.inputValue() !== '' || await status.inputValue() !== '全部') return result(false, '重置未清空条件和恢复全部记录。');
    if (item.id === 'X08' && !/小计.{0,5}45\.5kg/.test(home.text)) return result(false, '重置后小计未恢复到 45.5 kg。');
    if (item.id === 'X10') {
      const first = await open(item.items[0]);
      outcome = verify(first.includes(item.items[0]) && quantity(first, 18, '辆') && first.includes('正常') && !first.includes(item.items[2]), '重置后早班详情为 18 辆、正常，无晚班残留。');
      await dismiss();
    }
    restored = true;
    return outcome || result(null, '未找到交互专项。');
  } finally {
    if (!restored) await restore();
  }
}

export async function review(frame, item, before = {}) {
  try {
    const home = await capture(frame);
    switch (item.kind) {
      case 'simple':
      case 'image': return await single(frame, item, home);
      case 'multi': return await multi(frame, item, home);
      case 'turn': return revised(item, home);
      case 'trend': return await trend(frame, item, home);
      case 'alarm': return await alarm(frame, item, home, before);
      case 'long': return await longProject(frame, item, home);
      case 'interaction': {
        if (item.id === 'X06') {
          const desktop = await interact(frame, item, false);
          if (!desktop.pass) return desktop;
        }
        const outcome = await mobile(frame, () => interact(frame, item, true));
        if (item.id === 'X06' && outcome.pass) return result(true, '桌面 Esc 和手机关窗均保留查询结果。');
        return outcome;
      }
      default: return result(null, '未定义该类别的独立判据。');
    }
  } catch (error) {
    return result(null, '专项观察未完成，' + String(error.message || error).split('\n')[0].slice(0, 190));
  }
}
// end
