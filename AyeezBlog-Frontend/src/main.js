import { createApp } from 'vue'
import { site, loadSite } from './studio'
import App from './App.vue'
import router from './router'
import { initSmoothScroll } from './plugins/smoothScroll'
import 'lenis/dist/lenis.css'

import { preloadHomeFeed } from './api'
// Twikoo 由各页面通过 @/utils/twikoo 动态加载并 init（避免 UMD 在 Vite 下挂不到 window）

// import './assets/main.css'
import './assets/css/style.css'

const app = createApp(App)

app.config.globalProperties.$site = site
if (location.pathname === '/') preloadHomeFeed()
loadSite().then(() => {
  app.use(router)
  app.mount('#app')
  initSmoothScroll()
})
