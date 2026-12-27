<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { EditPen, SwitchButton } from '@element-plus/icons-vue'
import { logoutApi } from '@/api/index'
import { groups } from './navigation'
import { pendingRoute, preloadPage } from '@/router'
import { parentPages, returnToParent } from '@/utils/navigation'
import Brand from './Brand.vue'

const props = defineProps({ visible: Boolean })
const emit = defineEmits(['close'])
const router = useRouter()
const route = useRoute()
const nav = ref(null)
const markerY = ref(null)
// 只跟随已经进入的路由。分组高度随窗口变化，按实际菜单行定位。
function positionMarker() {
  if (!props.visible) return
  const link = nav.value.querySelector('a.current')
  markerY.value = link ? link.offsetTop + link.offsetHeight / 2 : null
}
const observer = new ResizeObserver(positionMarker)
onMounted(() => {
  positionMarker()
  observer.observe(nav.value)
})
onBeforeUnmount(() => observer.disconnect())
watch(() => route.path, positionMarker, { flush: 'post' })
let timer
function cancelPreload() { clearTimeout(timer) }
function preview(path, event) {
  cancelPreload()
  if (path === route.path || navigator.connection?.saveData || event.pointerType === 'touch') return
  if (event.type === 'focus' && !event.target.matches(':focus-visible')) return
  // 只预取停留的菜单，快速划过侧栏不会一次下载全部编辑器。
  timer = setTimeout(() => preloadPage(router.resolve(path)), 100)
}
onBeforeUnmount(cancelPreload)
// 在 v-show 恢复显示后再移动焦点，支持菜单滑入时直接按 Esc 关闭。
function focusMenu() {
  positionMarker()
  const link = nav.value.querySelector('a.current') || nav.value.querySelector('a')
  link.focus({ preventScroll: true })
  link.scrollIntoView({ block: 'nearest' })
}
async function logout() {
  try {
    await logoutApi()
  } catch (error) {
    console.warn('登出接口调用失败，已执行本地退出', error)
  } finally {
    router.push('/login')
  }
}
function current(path) {
  if (['AddArticle', 'EditArticle'].includes(route.name)) return path === '/article'
  if (['AddTalk', 'EditTalk'].includes(route.name)) return path === '/talk'
  if (route.name === 'LogsView') return path === '/logs'
  return path === route.path
}
function selectMenu(event, path) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  emit('close')
  if (parentPages[route.name] !== path) return
  event.preventDefault()
  returnToParent(router)
}
</script>
<template>
  <Transition name="menu-slide" @enter="focusMenu" @before-leave="cancelPreload">
    <aside class="studio-menu" v-show="visible" :inert="!visible" @keydown.esc="emit('close')">
      <router-link @click="emit('close')" class="brand-link" to="/"><Brand admin /></router-link>
      <router-link @click="emit('close')" class="compose" to="/add-article"
        @pointerenter="preview('/add-article', $event)" @pointerleave="cancelPreload"
        @focus="preview('/add-article', $event)" @blur="cancelPreload"
        ><el-icon><EditPen /></el-icon>写文章</router-link
      >
      <nav ref="nav" aria-label="后台导航">
        <span v-if="markerY !== null" class="nav-marker" aria-hidden="true" :style="{ transform: 'translateY(' + markerY + 'px)' }"></span>
        <section v-for="group in groups" :key="group.title">
          <h2>{{ group.title }}</h2>
          <router-link
            @click.capture="selectMenu($event, path)"
            v-for="[path, label, icon] in group.items"
            :key="path"
            :to="route.path === path ? route.fullPath : path"
            @pointerenter="preview(path, $event)" @pointerleave="cancelPreload"
            @focus="preview(path, $event)" @blur="cancelPreload"
            :aria-busy="pendingRoute?.path === path"
            :class="{ current: current(path) }"
          >
            <el-icon><component :is="icon" /></el-icon>{{ label }}
          </router-link>
        </section>
      </nav>
      <button class="exit" type="button" @click="logout">
        <el-icon><SwitchButton /></el-icon>退出登录
      </button>
    </aside>
  </Transition>
</template>
<style scoped>
.studio-menu {
  overscroll-behavior: contain;
  flex: 0 0 218px;
  width: 218px;
  background: var(--base);
  height: 100dvh;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--rule) transparent;
  position: sticky;
  top: 0;
  border-right: 1px solid var(--rule);
  padding: 0 15px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
a,
.exit {
  display: flex;
  align-items: center;
  gap: 11px;
  min-height: 36px;
  text-decoration: none;
  color: var(--quiet);
  font-size: 14px;
  padding: 0 14px;
  border-radius: 8px;
}
.brand-link {
  min-height: var(--studio-bar-height);
  padding: 0 8px;
}
.compose {
  justify-content: center;
  background: var(--ink);
  color: var(--base);
  font-weight: 550;
}
.compose:hover {
  opacity: 0.84;
}
h2 {
  font-size: 12px;
  font-weight: 500;
  color: var(--quiet);
  padding: 12px 14px 6px;
  letter-spacing: 1px;
}
section + section {
  border-top: 1px solid var(--thin);
  margin-top: 12px;
}
nav a:hover,
.exit:hover {
  background: var(--wash);
  color: var(--ink);
}
nav a.current {
  background: var(--selected-fill);
  color: var(--ink);
  font-weight: 600;
}
.nav-marker {
  position: absolute;
  top: 0;
  translate: 0 -50%;
  left: 0;
  pointer-events: none;
  height: 18px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--note);
}
@media (prefers-reduced-motion: no-preference) {
  nav a, .exit, .compose { transition: background-color .15s, color .15s, opacity .15s; }
  nav a[aria-busy=true] { animation: pending .18s .12s forwards; }
  @media (min-width: 769px) {
    .nav-marker { transition: transform .2s var(--admin-ease); }
  }
  @media (max-width: 768px) {
    .menu-slide-enter-active { transition: transform var(--menu-enter); }
    .menu-slide-leave-active { transition: transform var(--menu-leave); }
    .menu-slide-enter-from, .menu-slide-leave-to { transform: translateX(-100%); }
  }
  @keyframes pending { to { background-color: var(--wash); } }
}
.el-icon {
  font-size: 17px;
}
nav {
  position: relative;
  flex: 1;
}
.exit {
  cursor: pointer;
  background: none;
  border: 0;
  width: 100%;
}
@media (min-width: 769px) and (max-height: 820px) {
  nav a,
  .exit {
    min-height: 35px;
  }
  h2 {
    padding-block: 10px 5px;
  }
  section + section {
    margin-top: 8px;
  }
}
@media (max-width: 768px) {
  .studio-menu {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 1000;
    width: min(265px, 82vw);
  }
  a,
  .exit {
    min-height: 44px;
  }
}
</style>
