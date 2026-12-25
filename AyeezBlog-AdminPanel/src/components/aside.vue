<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { EditPen, SwitchButton } from '@element-plus/icons-vue'
import { logoutApi } from '@/api/index'
import { groups } from './navigation'
import { pendingRoute, preloadPage } from '@/router'
import { parentPages, returnToParent } from '@/utils/navigation'
import Brand from './Brand.vue'

const props = defineProps({ isMobile: Boolean, visible: Boolean })
const emit = defineEmits(['close'])
const router = useRouter()
const route = useRoute()
const menu = ref(null)
let timer
function cancelPreload() { clearTimeout(timer) }
function preview(path, event) {
  cancelPreload()
  if (path === route.path || navigator.connection?.saveData || event.pointerType === 'touch') return
  // 只预取停留的菜单，快速划过侧栏不会一次下载全部编辑器。
  timer = setTimeout(() => preloadPage(router.resolve(path)), 100)
}
onBeforeUnmount(cancelPreload)
watch(() => props.visible, visible => {
  if (!visible) cancelPreload()
  else if (props.isMobile && menu.value) {
    const current = menu.value.querySelector('a.current') || menu.value.querySelector('a')
    current.focus({ preventScroll: true })
    current.scrollIntoView({ block: 'nearest' })
  }
}, { flush: 'post' })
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
  <aside ref="menu" class="studio-menu" v-if="!isMobile || visible" @keydown.esc="emit('close')">
    <router-link @click="emit('close')" class="brand-link" to="/"><Brand /></router-link>
    <router-link @click="emit('close')" class="compose" to="/add-article"
      @pointerenter="preview('/add-article', $event)" @pointerleave="cancelPreload"
      ><el-icon><EditPen /></el-icon>写文章</router-link
    >
    <nav aria-label="后台导航">
      <section v-for="group in groups" :key="group.title">
        <h2>{{ group.title }}</h2>
        <router-link
          @click.capture="selectMenu($event, path)"
          v-for="[path, label, icon] in group.items"
          :key="path"
          :to="route.path === path ? route.fullPath : path"
          @pointerenter="preview(path, $event)" @pointerleave="cancelPreload"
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
  min-height: 39px;
  text-decoration: none;
  color: var(--quiet);
  font-size: 14px;
  padding: 0 14px;
  border-radius: 10px;
}
.brand-link {
  min-height: 68px;
  padding: 0 8px;
}
.compose {
  justify-content: center;
  background: var(--ink);
  color: var(--base);
  font-weight: 550;
  border-radius: 24px;
}
.compose:hover {
  opacity: 0.84;
}
h2 {
  font: 12px var(--mono);
  color: var(--quiet);
  padding: 17px 14px 8px;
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
  background: var(--wash);
  color: var(--ink);
  font-weight: 600;
}
nav a.current:after {
  content: '';
  margin-left: auto;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--spot);
  box-shadow: 0 0 0 1px #8a65001c;
}
@media (prefers-reduced-motion: no-preference) {
  nav a { transition: background-color .12s ease, color .12s ease; }
  nav a[aria-busy=true] { animation: pending .18s .12s forwards; }
  @keyframes pending { to { background-color: var(--wash); } }
}
.el-icon {
  font-size: 17px;
}
nav {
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
