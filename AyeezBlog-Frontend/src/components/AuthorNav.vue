<script setup>
import { t } from '@/i18n/index.js'
import { computed, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { preloadPage } from '@/router'
import { site } from '@/studio'
import { authorReturn, authorTabs } from '@/utils/authorProfile'
import Icon from './ReadingIcon.vue'

const route = useRoute()
const router = useRouter()
const shortLabels = { About: 'About', resume: 'Résumé', Journey: 'Journey', projects: 'Work', opensource: 'GitHub' }
const links = computed(() => authorTabs.filter(tab => tab.name === route.name || site.menu.includes(tab.menu)))
const fallback = computed(() => authorReturn(route, router.options.history.state?.back, site.menu))
const backLabel = computed(() => fallback.value === 'Home' ? '返回首页' : fallback.value === 'About' ? '返回关于我' : '返回上一页')

function goBack() {
  if (fallback.value) router.replace({ name: fallback.value })
  else router.back()
}

// 悬停仅加载页面代码，移过一排链接时不提前查询各页数据。
let timer
function cancelPreview() { clearTimeout(timer) }
function preview(name, event) {
  cancelPreview()
  if (name === route.name || event.pointerType === 'touch' || navigator.connection?.saveData) return
  const load = () => preloadPage(router.resolve({ name }))
  if (event.type === 'focus') load()
  else timer = setTimeout(load, 90)
}
watch(() => route.name, cancelPreview)
onBeforeUnmount(cancelPreview)
</script>

<template>
  <div class="author-bar">
    <nav class="page-width" :aria-label="$t('更多个人信息')">
      <button type="button" :aria-label="$t(backLabel)" :title="$t(backLabel)" @click="goBack">
        <Icon name="left" /><span>{{ $t('返回') }}</span>
      </button>
      <router-link v-for="{ name, label } in links" :key="name"
        :to="name === route.name ? route.fullPath : { name }"
        @pointerenter="preview(name, $event)" @pointerleave="cancelPreview" @focus="preview(name, $event)">
        {{ t(label, shortLabels[name]) }}
      </router-link>
    </nav>
  </div>
</template>

<style scoped>
.author-bar { background: var(--paper); pointer-events: auto; }
nav {
  display: flex;
  align-items: center;
  gap: clamp(20px, 3vw, 38px);
  min-height: var(--author-nav-height);
  border-top: 1px solid var(--thin);
}
button, a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  white-space: nowrap;
  color: var(--quiet);
  font-size: 15px;
  font-weight: 550;
  text-decoration: none;
}
button { background: none; border: 0; padding: 0; gap: 4px; min-width: 44px; }
button::after { content: ''; height: 16px; width: 1px; background: var(--rule); margin-left: 20px; }
a { position: relative; align-self: stretch; }
a::after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: 3px;
  border-radius: 3px;
  background: var(--spot);
  transform: scaleX(0);
}
a[aria-current="page"], :is(a,button):is(:hover,:focus-visible) { color: var(--ink); }
a[aria-current="page"]::after { transform: scaleX(1); }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) a::after { transition: transform .16s var(--motion-out); }
}
@media (max-width: 600px) {
  nav { gap: 0; justify-content: space-between; }
  button { margin-left: -10px; font-size: 19px; }
  button::after, button span { display: none; }
  a { font-size: clamp(12px, 3.55vw, 14px); }
  a:lang(en) { font-size: clamp(11px, 3.25vw, 14px); }
}
@media print, (width > 780px) { .author-bar { display: none; } }
</style>
