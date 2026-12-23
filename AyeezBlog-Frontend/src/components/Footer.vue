<script setup>
import { site } from '../studio'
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
  <footer class="site-footer">
    <div class="footer-content">
      <span class="footer-line">{{ $site.name }}</span>
      <span v-if="site.analytics" class="footer-line"
        >总访问量（PV）：{{ pageViews }} ｜ 总访客数（UV）：{{ uniqueVisitors }}</span
      >
      <span class="footer-line">© {{ new Date().getFullYear() }} {{ site.owner }}</span>
      <span class="footer-line">
        <router-link to="/about">关于我</router-link>
        ｜
        <router-link to="/archive">文章归档</router-link>
        ｜
        <router-link to="/privacy">隐私政策</router-link>
      </span>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  width: min(758px, 92%);
  margin: 22px auto 0;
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
