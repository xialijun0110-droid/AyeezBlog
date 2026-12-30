import { createApp } from 'vue'
import { installLocale, t } from './i18n/index.js'
import './startup'
import { site } from './studio'
import App from './App.vue'
import router from './router'
import { prepareSmoothScroll, destroySmoothScroll } from './plugins/smoothScroll'
import 'lenis/dist/lenis.css'

// Twikoo 由各页面通过 @/utils/twikoo 动态加载并 init（避免 UMD 在 Vite 下挂不到 window）

// import './assets/main.css'
import './assets/css/style.css'
import './assets/css/interactions.css'

const app = createApp(App)

app.config.globalProperties.$site = site
installLocale(app).then(async () => {
  app.use(router)
  // 首次进入时一起显示导航和正文，避免懒加载期间先露出空路由和页脚。
  try {
    await router.isReady()
  } catch (error) {
    console.error('首次页面加载失败', error)
    document.querySelector('.boot-scene [role="status"]').textContent = t('页面加载失败，请刷新重试。', 'Could not load the page. Please refresh to try again.')
    document.querySelector('.boot-scene button').hidden = false
    return
  }
  app.mount('#app')
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  function syncScroll() {
    if (motion.matches) destroySmoothScroll()
    else prepareSmoothScroll()
  }
  syncScroll()
  motion.addEventListener('change', syncScroll)
  app.onUnmount(() => {
    motion.removeEventListener('change', syncScroll)
    destroySmoothScroll()
  })
})
