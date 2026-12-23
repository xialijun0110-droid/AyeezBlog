import { createApp } from 'vue';
import App from './App.vue';
import router from './router';


// 引入 Element Plus
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import './assets/main.css';

localStorage.removeItem('token')

const app = createApp(App);

// 使用 Element Plus
app.use(ElementPlus);
app.use(router);

app.mount('#app');