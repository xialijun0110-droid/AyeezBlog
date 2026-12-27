<script setup>
import Aside from './components/aside.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, provide, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SessionActivity from '../../AyeezBlog-AuthUI/SessionActivity.vue'

import request from '@/utils/request'
import ThemeSwitch from './components/ThemeSwitch.vue'
import Brand from './components/Brand.vue'
import { headings } from './components/navigation'
import { ArrowRight, Back, Expand, Grid, TopRight } from '@element-plus/icons-vue'
import { ElConfigProvider, ElMessage } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { goBack, parentPages, previousPage, returnToParent, vFadeOnChange } from './utils/navigation'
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
const pageName = computed(() => headings[route.path] || {
  AddArticle: '添加文章',
  EditArticle: '编辑文章',
  AddTalk: '发布说说',
  EditTalk: '编辑说说',
  LogsView: '日志内容',
}[route.name])
const backLabel = computed(() => previousPage(router) ? '返回上一页' : '返回' + headings[fallback.value])
function sessionExpired() {
  // 会话已失效，避免被页面的离开确认拦住。文章编辑器会在 pagehide 时保存本机草稿。
  location.replace(router.resolve('/login').href)
}
function sessionChanged() {
  if (route.meta.requiresAuth) location.reload()
  else router.replace('/')
}
const collectionPages = ['Category', 'Tag', 'Links', 'Albums', 'Talk', 'AboutAnime', 'AboutAnimeCards', 'Logs']
const showAside = computed(() => route.meta.requiresAuth)
const isMobile = ref(window.innerWidth <= 768)
provide('isMobile', isMobile)
const mobileMenuVisible = ref(false)
const menuButton = ref(null)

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
  if (!mobileMenuVisible.value) return
  mobileMenuVisible.value = false
  // 等主区域解除 inert 后再归还焦点。
  nextTick(() => menuButton.value?.focus({ preventScroll: true }))
}

watch(
  () => route.path,
  () => { if (isMobile.value) closeMobileMenu() },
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
      :key="isMobile"
      :visible="!isMobile || mobileMenuVisible"
      @close="closeMobileMenu"
    />
    <Transition name="menu-mask">
      <div v-if="showAside && isMobile && mobileMenuVisible" class="app-mask" @click="closeMobileMenu"></div>
    </Transition>
    <main class="app-main" :inert="mobileMenuVisible" @keydown.esc="closeMobileMenu">
      <header class="studio-bar" :class="{ login: !showAside, pending: showAside && pendingRoute }">
        <nav v-if="showAside" class="breadcrumb" aria-label="面包屑">
          <button v-if="isMobile" ref="menuButton" type="button" @click="toggleMobileMenu" aria-label="打开菜单" :aria-expanded="mobileMenuVisible">
            <el-icon><Expand /></el-icon>
          </button>
          <button v-if="route.name !== 'Home' || previousPage(router)" class="go-back" type="button"
            :aria-label="backLabel" :title="backLabel" @click="goBack(router, fallback)">
            <el-icon><Back /></el-icon><span v-if="!isMobile">返回</span>
          </button>
          <template v-if="!isMobile">
            <router-link class="workspace" to="/" aria-current-value="false"><el-icon><Grid /></el-icon>工作台</router-link>
            <el-icon class="separator"><ArrowRight /></el-icon>
            <template v-if="fallback !== '/'">
              <a :href="router.resolve(fallback).href" @click.exact.prevent="returnToParent(router)">{{ headings[fallback] }}</a>
              <el-icon class="separator"><ArrowRight /></el-icon>
            </template>
          </template>
          <span :key="route.path" class="page-name" aria-current="page">{{ pageName }}</span>
        </nav>
        <Brand v-else />
        <div class="utilities">
          <a :href="homepage" target="_blank" rel="noopener" :aria-label="showAside ? '查看博客' : '返回博客'"
            >{{ showAside ? '查看博客' : '返回博客' }} <el-icon><TopRight /></el-icon
          ></a>
          <ThemeSwitch />
        </div>
      </header>
      <div v-fade-on-change="showAside && route.path" class="studio-body" :aria-busy="!!pendingRoute">
        <header v-if="collectionPages.includes(route.name)" class="collection-head">
          <h1 class="page-title">{{ pageName }}</h1>
        </header>
        <el-config-provider :locale="zhCn">
          <router-view :key="route.path" />
        </el-config-provider>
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
  --studio-gutter: 16px;
  --menu-enter: .22s var(--admin-ease);
  --menu-leave: .16s cubic-bezier(.4, 0, .8, .5);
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
  padding: 0 var(--studio-gutter);
  border-bottom: 1px solid var(--rule);
  font-size: 14px;
}
.studio-bar:not(.login) {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--base);
}
.studio-bar.pending::after {
  content: '';
  position: absolute;
  inset: auto 0 -1px;
  height: 2px;
  background: var(--spot);
  transform-origin: left;
  animation: loading 1.6s .14s ease-out both;
}
@keyframes loading {
  from { transform: scaleX(0); }
  25% { transform: scaleX(.58); }
  to { transform: scaleX(.94); }
}
.studio-bar.login {
  border: none;
  width: min(92%, 882px);
  min-height: 64px;
  margin: auto;
  padding: 0;
}
.breadcrumb { min-width: 0; gap: 10px; white-space: nowrap; }
.breadcrumb a, .utilities a, .breadcrumb button {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  border-radius: 8px;
  color: var(--quiet);
  text-decoration: none;
  font-size: 13px;
  font-weight: 500;
}
.breadcrumb a:hover, .utilities a:hover { color: var(--note); }
.workspace .el-icon { font-size: 15px; }
.separator { color: var(--field-hover); font-size: 12px; }
.page-name { font-weight: 650; overflow: hidden; text-overflow: ellipsis; }
.breadcrumb button {
  cursor: pointer;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--ink);
  font-size: 20px;
}
.breadcrumb .go-back {
  margin-right: 6px;
  padding: 0 11px;
  font-size: 13px;
  border: 1px solid var(--rule);
}
.go-back .el-icon { font-size: 16px; }
.breadcrumb button:hover { background: var(--wash); }
.utilities { flex: none; gap: 14px; }
.utilities a::after {
  content: '';
  margin-left: 8px;
  height: 16px;
  border-right: 1px solid var(--rule);
}
.utilities .el-icon { font-size: 15px; }
.studio-body { padding: var(--studio-gutter); }
.collection-head { margin-bottom: 12px; }
.is-login .studio-body { padding: 0; }
@media (prefers-reduced-motion: no-preference) {
  .menu-mask-enter-active { transition: opacity var(--menu-enter); }
  .menu-mask-leave-active { transition: opacity var(--menu-leave); }
  .menu-mask-enter-from, .menu-mask-leave-to { opacity: 0; }
  .go-back .el-icon { transition: transform .16s ease; }
  .go-back:hover .el-icon { transform: translateX(-2px); }
  .page-name { animation: reveal .18s var(--admin-ease); }
  @keyframes reveal { from { opacity: .5; transform: translateX(-4px); } }
}
@media (prefers-reduced-motion: reduce) {
  .studio-bar.pending::after { animation: none; }
}
@media (max-width: 768px) {
  .app-shell { --studio-gutter: 12px; }
  .breadcrumb { gap: 2px; }
  .breadcrumb button, .breadcrumb .go-back {
    min-width: 44px;
    min-height: 44px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .breadcrumb button:first-child { margin-left: -10px; }
  .go-back .el-icon { font-size: 19px; }
  .page-name { margin-left: 4px; }
  .utilities { gap: 8px; }
  .utilities a { min-height: 44px; min-width: 44px; }
  .utilities a::after { display: none; }
}
@media (max-width: 600px) {
  .studio-bar.login { min-height: 55px; }
}
@media (max-width: 420px) {
  .utilities a { font-size: 0; gap: 0; }
  .utilities a .el-icon { font-size: 18px; }
}
</style>
