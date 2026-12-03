// modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import 'element-plus/dist/index.css';
import App from './App.vue';

createApp(App).use(ElementPlus, { locale:zhCn }).mount('#app');
// end
