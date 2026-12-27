<script setup>
import ImageTrail from './ImageTrail.vue'
import { site, sectionEnabled } from '../studio'
import { ref, onMounted } from 'vue'
import { fetchSiteStats, trackSiteVisit } from '@/api'

const pageViews = ref(0)
const uniqueVisitors = ref(0)

const VISITOR_KEY_STORAGE = 'ayeez_blog_visitor_key'

const createVisitorKey = () => {
  if (window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID()
  }
  return `visitor_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

const getVisitorKey = () => {
  let key = localStorage.getItem(VISITOR_KEY_STORAGE)
  if (!key) {
    key = createVisitorKey()
    localStorage.setItem(VISITOR_KEY_STORAGE, key)
  }
  return key
}

onMounted(() => {
  if (!site.analytics) return
  const currentPath = window.location.pathname || '/'
  const visitorKey = getVisitorKey()
  trackSiteVisit(visitorKey, currentPath)
    .catch((error) => {
      console.error('上报访问失败:', error)
    })
    .finally(async () => {
      try {
        const response = await fetchSiteStats()
        pageViews.value = Number(response?.data?.pageViews || 0)
        uniqueVisitors.value = Number(response?.data?.uniqueVisitors || 0)
      } catch (error) {
        console.error('获取站点统计失败:', error)
      }
    })
})
</script>

<template>
  <footer v-if="!$route.meta.resumeTool" class="site-footer page-width">
    <div class="footer-content">
      <ImageTrail v-if="$route.name === 'Home' && sectionEnabled('trail')" show-switch />
      <span v-if="site.analytics" class="footer-line"
        >{{ $t('总访问量（PV）：') }}{{ pageViews }} {{ $t('｜ 总访客数（UV）：') }}{{ uniqueVisitors }}</span
      >
      <span class="footer-line">© {{ new Date().getFullYear() }} {{ site.displayOwner }}</span>
      <span class="footer-line">
        <router-link v-if="site.menu.includes('about')" to="/about">{{ $t('关于我') }}</router-link>
        <router-link v-if="site.menu.includes('archive')" to="/archive">{{ $t('文章归档') }}</router-link>
        <router-link v-if="site.menu.includes('support-me')" to="/support-me">{{ $t('支持作者') }}</router-link>
        <router-link to="/privacy">{{ $t('隐私政策') }}</router-link>
      </span>
    </div>
  </footer>
</template>

<style scoped>
.footer-line a + a { margin-left: 16px; }
.site-footer {
  margin-top: 22px;
  padding: 16px 0 26px;
  border-top: 1px solid var(--rule);
  color: var(--quiet);
}
.footer-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font: 12px/1.65 var(--mono);
}
a {
  text-decoration: none;
}
@media (max-width: 580px) {
  .footer-content {
    justify-content: center;
  }
  .footer-line {
    width: 100%;
    text-align: center;
  }
}
</style>
