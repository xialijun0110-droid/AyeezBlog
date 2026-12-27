import { createApp } from 'vue'
import {
  ElAlert, ElButton, ElCheckbox, ElDialog, ElEmpty, ElForm, ElIcon, ElInput,
  ElLoading, ElMessage, ElMessageBox, ElSkeleton, ElSwitch, ElTag,
} from 'element-plus'
import App from './App.vue'
import router from './router'
import './assets/element'
import './assets/overlays.css'
import './assets/main.css'

localStorage.removeItem('token')

const app = createApp(App)
// 公共控件与旧页面的 $message、$confirm、v-loading。表格、日期选择等随使用它们的路由加载。
for (const plugin of [
  ElAlert, ElButton, ElCheckbox, ElDialog, ElEmpty, ElForm, ElIcon, ElInput,
  ElLoading, ElMessage, ElMessageBox, ElSkeleton, ElSwitch, ElTag,
]) app.use(plugin)
app.use(router)
app.mount('#app')
