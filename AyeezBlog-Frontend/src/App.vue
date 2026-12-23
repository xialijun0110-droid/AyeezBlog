<script setup>
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { site } from './studio'
import TechSymbols from './components/TechSymbols.vue'
import Header from './components/header.vue'
import Footer from './components/Footer.vue'

const route = useRoute()
const main = ref(null)
const router = useRouter()
const tabs = ['Home', 'opensource', 'Archive', 'projects', 'About', 'support']

// 更多菜单按站点配置排序，登录入口固定在菜单首位。
const moreTabs = ['explore', 'resume', 'Links', 'Talks', 'Comments', 'Albums', 'Logs']
function isNavigationPage(name) {
  return tabs.includes(name) || name === 'Account' || moreTabs.includes(name)
}

function tabIndex(name) {
  if (name === 'Account') return tabs.length
  if (moreTabs.includes(name)) return tabs.length + 1 + site.menu.indexOf(name.toLowerCase())
  const index = tabs.indexOf(name === 'PostDetail' ? 'Archive' : name)
  return index < 0 ? tabs.length + 1 + site.menu.length : index
}

function tabOffset(to, from) {
  const direction = Math.sign(tabIndex(to) - tabIndex(from))
  return `calc(${direction} * clamp(22px, 3.5vw, 48px))`
}

function canAnimate() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !['off', 'reduced'].includes(document.documentElement.dataset.motion)
}

// 等异步页面模块就绪后再截取旧画面。路由完成并刷新 DOM 即放行，不等待接口或动画结束。
const removeGuard = router.beforeResolve((to, from) => {
  if (!from.name || to.path === from.path || !isNavigationPage(to.name) || !canAnimate() ||
      !document.startViewTransition) return

  return new Promise(proceed => {
    const transition = document.startViewTransition(() => new Promise(rendered => {
      const unregister = router.afterEach(target => {
        if (target !== to) return
        unregister()
        document.documentElement.style.setProperty('--tab-offset', tabOffset(to.name, from.name))
        nextTick(rendered)
      })
      proceed()
    }))
    // 快速连点时浏览器可能跳过上一段动画。
    transition.ready.catch(error => {
      if (error.name !== 'AbortError') console.warn('页面过渡已跳过', error)
    })
  })
})
onUnmounted(removeGuard)

// 不支持页面快照的浏览器保留轻量入场效果。
watch(() => route.name, (name, previous, onCleanup) => {
  if (!previous || document.startViewTransition || !main.value?.animate || !canAnimate()) return
  if (!isNavigationPage(name)) return
  const animation = main.value.animate([
    { opacity: 0.2, transform: `translateX(${tabOffset(name, previous)})` },
    { opacity: 1, transform: 'translateX(0)' }
  ], { duration: 260, easing: 'cubic-bezier(.32, .08, .18, 1)' })
  onCleanup(() => animation.cancel())
}, { flush: 'post' })
</script>

<template>
  <div class="app-root">
    <TechSymbols />
    <Header />
    <main ref="main" class="app-main">
      <router-view :key="$route.path" />
    </main>
    <Footer />
  </div>
</template>

<style>
/* 导航独立于正文快照，切换中仍可点击其他栏目。 */
.blog-header {
  view-transition-name: blog-header;
}
::view-transition {
  background: var(--paper);
  pointer-events: none;
}
::view-transition-group(blog-header),
::view-transition-new(blog-header) {
  animation: none;
}
::view-transition-old(blog-header) {
  display: none;
}
/* 两层同步移动，透明度互补，避免交接时背景闪白。 */
::view-transition-image-pair(root) {
  isolation: isolate;
}
::view-transition-old(root),
::view-transition-new(root) {
  mix-blend-mode: plus-lighter;
  animation: tab-enter 260ms cubic-bezier(.32, .08, .18, 1) both,
    tab-fade 200ms ease-in-out 10ms both;
}
::view-transition-old(root) {
  animation-name: tab-exit, tab-fade;
  animation-direction: normal, reverse;
}
@keyframes tab-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes tab-enter {
  from { transform: translateX(var(--tab-offset)); }
  to { transform: translateX(0); }
}
@keyframes tab-exit {
  from { transform: translateX(0); }
  to { transform: translateX(calc(-0.7 * var(--tab-offset))); }
}
</style>
