// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
import {computed,onMounted,onBeforeUnmount,shallowRef} from 'vue';

const samples = shallowRef(null);
let consumers = 0;
function update() {
  samples.value = window.__KF_STUDIO_PREVIEW__?.snapshot?.variables ?? null;
}

export function usePoint(alias) {
  onMounted(() => {
    if (consumers++ === 0) window.addEventListener('kf-snapshot-change',update);
    update();
  });
  onBeforeUnmount(() => {
    if (--consumers === 0) {
      window.removeEventListener('kf-snapshot-change',update);
      samples.value = null;
    }
  });
  return computed(() => samples.value && Object.hasOwn(samples.value,alias) ? samples.value[alias] : null);
}
// end

// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {defineComponent,h} from 'vue';

export async function queryHistory(alias,start,end) {
  const snapshot = window.__KF_STUDIO_PREVIEW__?.snapshot;
  if (snapshot?.mode !== 'kf') throw Error('请连接真实 KF 后查询历史记录。');
  const time = input => input instanceof Date ? input.toISOString() : input;
  const query = {channel:'kf-variable-history',alias,start:time(start),end:time(end),revision:snapshot.releaseId,appId:snapshot.appId};
  return new Promise((resolve,reject) => {
    const {port1,port2} = new MessageChannel();
    const timeout = setTimeout(() => {
      port1.close();
      reject(Error('历史查询超时，请稍后重新查询。'));
    },22000);
    port1.onmessage = ({data}) => {
      clearTimeout(timeout);
      port1.close();
      if (data?.error) reject(Error(data.error));
      else resolve(data.result);
    };
    parent.postMessage(query,'*',[port2]);
  });
}

function goodSample(point) {
  const q = point.quality;
  return Number.isFinite(point.value) && (String(q).toLowerCase() === 'good' ||
    Number.isInteger(Number(q)) && (Number(q) & 192) === 192);
}

export const HistoryTrend = defineComponent({
  name:'HistoryTrend',
  props:{series:Object,label:String},
  setup(props) {
    return () => {
      const series = props.series;
      if (!series) return h('p',{role:'status'},'请选择时间范围并查询。');
      const valid = series.points.filter(goodSample);
      if (!valid.length) return h('p',{role:'status'},series.points.length ? '此时段没有可绘制的有效数值。' : '此时段没有历史记录。');
      const first = Date.parse(series.start), span = Date.parse(series.end) - first;
      const values = valid.map(point => point.value);
      const low = Math.min(...values), high = Math.max(...values);
      const left = 65, right = 630, top = 24, bottom = 166;
      const x = time => left + (Date.parse(time) - first) / span * (right-left);
      const y = value => low === high ? (top+bottom)/2 : bottom - (value-low)/(high-low)*(bottom-top);
      const paths = [], singles = [];
      let segment = [];
      function finishSegment() {
        if (segment.length === 1) singles.push(segment[0]);
        else if (segment.length) paths.push('M'+segment.map(p => p.join(',')).join(' L'));
        segment = [];
      }
      for (const point of series.points) {
        if (goodSample(point)) segment.push([x(point.time),y(point.value)]);
        else finishSegment();
      }
      finishSegment();
      const timeLabel = value => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(value));
      const label = props.label || [series.alias,series.unit].filter(Boolean).join(' · ');
      const ticks = low === high ? [low] : [high,(high+low)/2,low];
      return h('svg',{viewBox:'0 0 644 204',width:'100%',role:'img','aria-label':label},[
        h('title',label), ...ticks.flatMap(tick => [
          h('line',{x1:left,x2:right,y1:y(tick),y2:y(tick),stroke:'#dce3ec'}),
          h('text',{x:left-7,y:y(tick)+4,'text-anchor':'end',fill:'#475569','font-size':12},String(Number(tick.toPrecision(5)))),
        ]),
        ...paths.map(d => h('path',{d,fill:'none',stroke:'#185adb','stroke-width':2})),
        ...singles.map(([cx,cy]) => h('circle',{cx,cy,r:2.5,fill:'#185adb'})),
        ...[[series.start,left,'start'],[series.end,right,'end']].map(([time,x,anchor]) =>
          h('text',{x,y:191,'text-anchor':anchor,fill:'#475569','font-size':12},timeLabel(time))),
      ]);
    };
  },
});
// end
