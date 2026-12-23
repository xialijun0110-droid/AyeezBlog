<script setup>
import Aside from './components/aside.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch, provide, reactive } from 'vue'
import { useRoute } from 'vue-router'

import request from '@/utils/request'
import ThemeSwitch from './components/ThemeSwitch.vue'
import Brand from './components/Brand.vue'
import { headings } from './components/navigation'
import { Expand, TopRight } from '@element-plus/icons-vue'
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
const showAside = computed(() => route.path !== '/login')
const isMobile = ref(false)
const mobileMenuVisible = ref(false)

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
  mobileMenuVisible.value = false
}

watch(
  () => route.path,
  () => {
    if (isMobile.value) {
      closeMobileMenu()
    }
  }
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
  <div class="app-shell" :class="{ 'is-login': !showAside, 'is-mobile': isMobile }">
    <Aside
      v-if="showAside"
      :is-mobile="isMobile"
      :visible="!isMobile || mobileMenuVisible"
      @close="closeMobileMenu"
    />
    <div v-if="showAside && isMobile && mobileMenuVisible" class="app-mask" @click="closeMobileMenu"></div>
    <main class="app-main" @keydown.esc="closeMobileMenu">
      <header class="studio-bar" :class="{ login: !showAside }">
        <div v-if="showAside" class="breadcrumb">
          <button v-if="isMobile" type="button" @click="toggleMobileMenu" aria-label="打开菜单">
            <el-icon><Expand /></el-icon>
          </button>
          <span v-else>工作台　/　</span>
          {{
            headings[route.path] ||
            {
              AddArticle: '添加文章',
              EditArticle: '编辑文章',
              AddTalk: '发布说说',
              EditTalk: '编辑说说',
              LogsView: '日志内容',
            }[route.name]
          }}
        </div>
        <Brand v-else />
        <div class="utilities">
          <a :href="homepage" target="_blank" rel="noopener"
            >{{ showAside ? '查看博客' : '返回博客' }} <el-icon><TopRight /></el-icon
          ></a>
          <ThemeSwitch />
        </div>
      </header>
      <div class="studio-body">
        <header v-if="collectionLabels[route.name]" class="collection-head">
          <span class="edition">{{ collectionLabels[route.name] }}</span>
          <h1>{{ headings[route.path] }}</h1>
        </header>
        <router-view :key="route.path" />
      </div>
    </main>
  </div>
</template>

<style scoped>
.app-shell {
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
  min-height: 68px;
  justify-content: space-between;
  padding: 0 clamp(18px, 3vw, 44px);
  border-bottom: 1px solid var(--rule);
  font-size: 14px;
}
.studio-bar.login {
  border: none;
  width: min(92%, 882px);
  min-height: 64px;
  margin: auto;
  padding: 0;
}
.breadcrumb span,
.utilities a {
  color: var(--quiet);
}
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
@media (max-width: 550px) {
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
</style>
