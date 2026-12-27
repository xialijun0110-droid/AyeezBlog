<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import GlassNav from '@/components/GlassNav.vue'
import { site } from '@/studio'

const route = useRoute()
const tabs = [
  { name: 'Talks', label: '日常动态', menu: 'talks' },
  { name: 'Albums', label: '摄影相册', menu: 'albums' },
  { name: 'LifeAnime', label: '追番', menu: 'about' },
]
// 菜单开关只影响入口。通过旧链接直达时仍标明当前栏目。
const links = computed(() => tabs.filter(tab => tab.name === route.name || site.menu.includes(tab.menu)))
</script>

<template>
  <div class="life-page page-width">
    <header>
      <h1>{{ $t('生活') }}</h1>
      <p>{{ $t('记录工作之外的日子，也记录一路走来的自己。') }}</p>
    </header>
    <GlassNav class="life-nav" :aria-label="$t('生活分类')" data-no-trail>
      <router-link v-for="{ name, label } in links" :key="name"
        :to="name === route.name ? route.fullPath : { name }">
        <span data-nav-label>{{ $t(label) }}</span>
      </router-link>
    </GlassNav>
    <router-view class="life-content" />
  </div>
</template>

<style scoped>
.life-page { padding-block:clamp(24px,3vw,40px) 64px; color:var(--ink); }
h1 { margin:0; font-size:clamp(30px,5vw,44px); line-height:1.3; letter-spacing:-.035em; }
p { margin:10px 0 0; color:var(--quiet); font-size:14px; }
.life-nav {
  display:flex;
  align-items:center;
  gap:clamp(8px,1.5vw,22px);
  margin:14px 0 clamp(18px,2vw,28px);
  padding-block:6px;
  border-bottom:1px solid var(--thin);
}
.life-nav a {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  padding:0 14px;
  min-height:46px;
  color:var(--quiet);
  text-decoration:none;
  white-space:nowrap;
  font-size:15px;
  font-weight:600;
  border-radius:24px;
}
.life-nav a:is([aria-current],:hover,:focus-visible) { color:var(--ink); }
@media (max-width:540px) {
  .life-nav { gap:0; margin-top:10px; padding-block:4px; }
  .life-nav a { flex:1; padding:0 4px; font-size:clamp(14px,3.8vw,15px); }
}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .life-content { animation:reveal .16s var(--motion-out); }
}
@keyframes reveal { from { opacity:.78; } }
</style>
