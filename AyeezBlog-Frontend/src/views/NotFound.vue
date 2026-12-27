<template>
  <div class="not-found-page page-width">
    <div class="not-found-card">
      <div class="not-found-code">404</div>
      <h1 class="not-found-title">{{ $t('页面未找到') }}</h1>
      <p class="not-found-desc">{{ $t('你访问的页面可能已移动、删除，或链接地址有误。') }}</p>
      <div class="not-found-actions">
        <PageBack class="not-found-btn not-found-btn--primary" />
        <router-link to="/archive" class="not-found-btn">{{ $t('浏览文章归档') }}</router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import PageBack from '@/components/PageBack.vue'
</script>

<style scoped>
.not-found-page {
  min-height: calc(100vh - 68px);
  padding-block: 24px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--paper);
  color: var(--ink);
}

.not-found-card {
  width: 100%;
  max-width: 520px;
  padding: 36px 28px;
  border-radius: 16px;
  border: 1px solid var(--rule);
  background: var(--wash);
  text-align: center;
  box-shadow: none;
}

.not-found-code {
  font-family: var(--mono);
  font-size: 72px;
  line-height: 1;
  letter-spacing: 0.08em;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.not-found-title {
  margin: 12px 0 8px;
  font-size: 24px;
  color: var(--ink);
}

.not-found-desc {
  margin: 0 0 24px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--quiet);
}

.not-found-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
}

.not-found-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 18px;
  border-radius: 999px;
  border: 1px solid var(--rule);
  color: var(--ink);
  text-decoration: none;
  font-size: 14px;
  transition: transform 0.2s ease, background-color 0.2s ease;
}

.not-found-btn--primary {
  background: var(--tint);
}

.not-found-btn:hover {
  transform: translateY(-1px);
  background: var(--tint);
}
</style>
