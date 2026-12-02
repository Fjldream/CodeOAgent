// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
// modified by jinlong.feng at 2026-12-02 移除供水站示例入口
import { readFileSync } from 'node:fs';
const overview = readFileSync(new URL('./StationOverview.vue', import.meta.url), 'utf8');
const alarms = readFileSync(new URL('./AlarmTable.vue', import.meta.url), 'utf8');
// end

export function createWaterStationSample(groupId) {
  return {
    projectId: 'sample-water-station',
    template:2, defaultMode:'chat', capabilities:{ sourceTree:true, editBindings:true },
    groupId,
    name: '供水站工程',
    revision: '12',
    description: '出口压力、泵组与报警',
    bindings: {
      pressure: { alias: 'outletPressure', label: '出口压力', source: 'WaterRTLocal', tag: 'P_OUT', unit: 'kPa' },
      alarm: { serverId: 'WaterAlarm', tag: 'P_OUT' },
    },
    files: {
      'src/pages/StationOverview.vue': overview,
      'src/main.js': "import { createApp } from 'vue';\nimport Overview from './pages/StationOverview.vue';\ncreateApp(Overview).mount('#app');",
      'src/runtime/point.js': 'import bindings from "../../bindings.json";\nexport function usePoint(alias) {\n  const point = bindings.pressure;\n  const readings = { P_OUT: 580, P_IN: 312 };\n  return { ...point, value: point.alias === alias ? readings[point.tag] ?? "—" : "—" };\n}',
      'src/components/PressureCard.vue': [
        '<script setup>',
        'import { usePoint } from "@/runtime/point";',
        '',
        'const pressure = usePoint("outletPressure");',
        '<' + '/script>',
        '<template>',
        '  <div class="metric pressure-card" data-kf-file="src/components/PressureCard.vue" data-kf-label="出口压力">',
        '    <div class="label">{{ pressure.label }} · {{ pressure.tag }}</div>',
        '    <div class="value">',
        '      {{ pressure.value }} <span>{{ pressure.unit }}</span>',
        '    </div>',
        '  </div>',
        '</template>',
        '',
        '<style scoped>',
        '.pressure-card {',
        '  padding: 10px 12px;',
        '  border: 1px solid #1664ff;',
        '  border-radius: 8px;',
        '}',
        '.value {',
        '  font-size: 36px;',
        '  font-weight: 600;',
        '  white-space: nowrap;',
        '}',
        '.value span { font-size: 16px; color: #465770; }',
        '</style>',
      ].join('\n'),
      'src/components/AlarmTable.vue': alarms,
    },
  };
}
// end
