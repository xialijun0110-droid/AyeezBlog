<script setup>
import Aside from './components/aside.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, provide, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SessionActivity from '../../AyeezBlog-AuthUI/SessionActivity.vue'

import request from '@/utils/request'
import ThemeSwitch from './components/ThemeSwitch.vue'
import Brand from './components/Brand.vue'
import { headings } from './components/navigation'
import { ArrowLeft, Expand, TopRight } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { goBack, parentPages, previousPage } from './utils/navigation'
import { navigationError, pendingRoute } from './router'
const site = reactive({ name: '博客管理端', logo: '' })
provide('site', site)
request
  .get('/studio/site')
  .then(({ name, logo }) => {
    Object.assign(site, { name, logo })
    document.title = name + ' · 管理后台'
  })
  .catch(() => {
    site.name = '博客管理端'
  })
const homepage = import.meta.env.DEV ? location.protocol + '//' + location.hostname + ':45173/' : '/'
const route = useRoute()
const router = useRouter()
watch(navigationError, message => {
  if (message && route.name) ElMessage.error(message)
})
const fallback = computed(() => parentPages[route.name] || '/')
const backLabel = computed(() => previousPage(router) ? '返回上一页' : '返回' + headings[fallback.value])
function sessionExpired() {
  // 会话已失效，避免被页面的离开确认拦住。文章编辑器会在 pagehide 时保存本机草稿。
  location.replace(router.resolve('/login').href)
}
function sessionChanged() {
  if (route.meta.requiresAuth) location.reload()
  else router.replace('/')
}
const collectionLabels = {
  Category: 'CATEGORIES',
  Tag: 'TAGS',
  Links: 'LINKS',
  Albums: 'ALBUMS',
  Talk: 'JOURNAL',
  AboutAnime: 'WATCHLIST',
  AboutAnimeCards: 'GALLERY',
  Logs: 'CHANGELOG',
}
const showAside = computed(() => route.meta.requiresAuth)
const isMobile = ref(window.innerWidth <= 768)
provide('isMobile', isMobile)
const mobileMenuVisible = ref(false)
const menuButton = ref(null)
const body = ref(null)

const updateViewportState = () => {
  isMobile.value = window.innerWidth <= 768
  if (!isMobile.value) {
    mobileMenuVisible.value = false
  }
}

const toggleMobileMenu = () => {
  mobileMenuVisible.value = !mobileMenuVisible.value
}

const closeMobileMenu = () => {
  if (mobileMenuVisible.value) nextTick(() => menuButton.value?.focus({ preventScroll: true }))
  mobileMenuVisible.value = false
}

watch(
  () => route.path,
  (path, previous, onCleanup) => {
    if (isMobile.value) closeMobileMenu()
    if (!previous || !showAside.value || !body.value?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // 新页直接接管布局，不叠放旧表格，不移动弹窗和固定定位工具栏。
    const fade = body.value.animate([{ opacity: .84 }, { opacity: 1 }], { duration: 135, easing: 'ease-out' })
    onCleanup(() => fade.cancel())
  },
  { flush: 'post' }
)

onMounted(() => {
  updateViewportState()
  window.addEventListener('resize', updateViewportState)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewportState)
})
</script>

<template>
  <div v-if="route.name" class="app-shell" :class="{ 'is-login': !showAside, 'is-mobile': isMobile }">
    <SessionActivity :key="showAside" admin :guest="!showAside" @expired="sessionExpired" @changed="sessionChanged" />
    <Aside
      v-if="showAside"
      :is-mobile="isMobile"
      :visible="!isMobile || mobileMenuVisible"
      @close="closeMobileMenu"
    />
    <div v-if="showAside && isMobile && mobileMenuVisible" class="app-mask" @click="closeMobileMenu"></div>
    <main class="app-main" :inert="mobileMenuVisible" @keydown.esc="closeMobileMenu">
      <header class="studio-bar" :class="{ login: !showAside }">
        <div v-if="showAside" class="breadcrumb">
          <button v-if="isMobile" ref="menuButton" type="button" @click="toggleMobileMenu" aria-label="打开菜单" :aria-expanded="mobileMenuVisible">
            <el-icon><Expand /></el-icon>
          </button>
          <button v-if="route.name !== 'Home' || previousPage(router)" class="go-back" type="button"
            :aria-label="backLabel" :title="backLabel" @click="goBack(router, fallback)">
            <el-icon><ArrowLeft /></el-icon><span v-if="!isMobile">返回</span>
          </button>
          <span v-if="!isMobile" class="workspace"><router-link to="/">工作台</router-link>　/　</span>
          <span class="page-name">
          {{
            headings[route.path] ||
            {
              AddArticle: '添加文章',
              EditArticle: '编辑文章',
              AddTalk: '发布说说',
              EditTalk: '编辑说说',
              LogsView: '日志内容',
            }[route.name]
          }}</span>
        </div>
        <Brand v-else />
        <div class="utilities">
          <a :href="homepage" target="_blank" rel="noopener"
            >{{ showAside ? '查看博客' : '返回博客' }} <el-icon><TopRight /></el-icon
          ></a>
          <ThemeSwitch />
        </div>
      </header>
      <div ref="body" class="studio-body" :aria-busy="!!pendingRoute">
        <header v-if="collectionLabels[route.name]" class="collection-head">
          <span class="edition">{{ collectionLabels[route.name] }}</span>
          <h1>{{ headings[route.path] }}</h1>
        </header>
        <router-view :key="route.path" />
      </div>
    </main>
  </div>
  <div v-else-if="navigationError" class="pending-page" role="alert">
    {{ navigationError }} <el-button @click="router.go(0)">重新加载</el-button>
  </div>
  <div v-else class="pending-page" role="status">正在打开工作台…</div>
</template>

<style scoped>
.pending-page { padding: 32px; text-align: center; color: var(--quiet); }
.app-shell {
  --studio-bar-height: 68px;
  display: flex;
  min-height: 100vh;
  background: var(--paper);
}
.app-main {
  flex: 1;
  min-width: 0;
}
.app-mask {
  position: fixed;
  inset: 0;
  background: #09090760;
  z-index: 999;
}
.studio-bar,
.breadcrumb,
.utilities,
.utilities a {
  display: flex;
  align-items: center;
}
.studio-bar {
  min-height: var(--studio-bar-height);
  justify-content: space-between;
  padding: 0 clamp(18px, 3vw, 44px);
  border-bottom: 1px solid var(--rule);
  font-size: 14px;
}
.studio-bar:not(.login) {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--paper);
}
.studio-bar.login {
  border: none;
  width: min(92%, 882px);
  min-height: 64px;
  margin: auto;
  padding: 0;
}
.breadcrumb .workspace,
.utilities a {
  color: var(--quiet);
}
.breadcrumb { min-width: 0; white-space: nowrap; }
.page-name { overflow: hidden; text-overflow: ellipsis; }
.workspace a { text-decoration: none; }
.workspace a:hover, .breadcrumb button:hover { color: var(--note); }
.breadcrumb .go-back {
  align-items: center;
  gap: 5px;
  min-height: 42px;
  margin-right: 14px;
  font: inherit;
}
.go-back .el-icon { font-size: 16px; }
.go-back::after { content: ''; margin-left: 11px; height: 16px; border-right: 1px solid var(--rule); }
.breadcrumb button {
  padding: 8px 10px 8px 0;
  border: none;
  background: none;
  color: var(--ink);
  font-size: 22px;
  display: flex;
  cursor: pointer;
}
.utilities {
  flex: none;
  gap: 22px;
}
.utilities a {
  text-decoration: none;
  gap: 5px;
}
.utilities a:hover {
  color: var(--note);
}
.studio-body {
  padding: clamp(16px, 2.7vw, 40px);
  max-width: 1480px;
  margin: auto;
}
.collection-head {
  margin: 0 0 20px;
}
.collection-head h1 {
  font: 700 clamp(25px, 2.6vw, 36px) / 1.35 var(--serif);
}
.is-login .studio-body {
  padding: 0;
  max-width: none;
}
@media (max-width: 600px) {
  .studio-bar.login { min-height: 55px; }
}
@media (max-width: 768px) {
  .breadcrumb button, .breadcrumb .go-back { min-width: 40px; margin: 0; }
  .go-back .el-icon { font-size: 19px; }
  .go-back::after { display: none; }
}
@media (max-width: 550px) {
  .app-shell { --studio-bar-height: 58px; }
  .studio-bar {
    font-size: 13px;
    padding: 0 12px;
    min-height: 58px;
  }
  .utilities {
    gap: 12px;
  }
  .studio-body {
    padding: 12px;
  }
}
@media (max-width: 420px) {
  .utilities a { font-size: 0; gap: 0; }
  .utilities a .el-icon { font-size: 18px; }
}
</style>
