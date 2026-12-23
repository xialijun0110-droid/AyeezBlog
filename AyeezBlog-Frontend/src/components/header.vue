<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { site, sectionEnabled } from '../studio'
import ThemeSwitch from './ThemeSwitch.vue'
import ImageTrail from './ImageTrail.vue'

const labels = {
  explore: '搜索与问答',
  projects: '项目',
  resume: '简历',
  about: '关于',
  archive: '文章',
  links: '友链',
  talks: '说说',
  comments: '留言',
  albums: '相册',
  logs: '日志',
}
// 简历和关于属于同一组个人资料，主导航只放一个入口。
const primary = computed(() =>
  ['archive', 'projects', 'about'].filter(
    (key) => site.menu.includes(key)
  )
)
const more = computed(() => site.menu.filter((key) => !primary.value.includes(key) && labels[key]))
const menu = ref(null)
const route = useRoute()
function close(event) {
  if (menu.value && !menu.value.contains(event?.target)) menu.value.open = false
}
watch(
  () => route.fullPath,
  () => close()
)
onMounted(() => document.addEventListener('click', close))
onBeforeUnmount(() => document.removeEventListener('click', close))
</script>

<template>
  <header class="blog-header" @keydown.esc="close()">
    <div class="bar">
      <router-link to="/" class="brand" :aria-label="site.name + ' 首页'">
        <img :src="site.logo || '/mark.svg'" alt="" width="36" height="36" />
        <span>{{ site.name.replace(' · ', ' ') }}</span>
      </router-link>
      <ImageTrail v-if="route.name === 'Home' && sectionEnabled('trail')" />
      <nav aria-label="博客导航">
        <router-link to="/">首页</router-link>
        <router-link v-if="site.menu.includes('open-source')" to="/open-source">开源</router-link>
        <router-link
          v-for="key in primary"
          :key="key"
          :to="'/' + key"
          :class="{ writing: key === 'archive', active: key === 'archive' && route.name === 'PostDetail' }"
          >{{ labels[key] }}</router-link
        >
        <router-link v-if="site.menu.includes('support-me')" class="support-link" to="/support-me">支持</router-link>
        <details v-if="more.length || site.menu.includes('support-me')" ref="menu" :class="{ 'support-only': !more.length }">
          <summary aria-label="更多导航" title="更多导航">•••</summary>
          <div class="extra">
            <router-link v-if="site.menu.includes('support-me')" class="mobile-support" to="/support-me" @click="close()">支持作者</router-link>
            <router-link v-for="key in more" :key="key" :to="'/' + key" @click="close()">{{
              labels[key]
            }}</router-link>
          </div>
        </details>
        <ThemeSwitch />
      </nav>
    </div>
  </header>
</template>

<style scoped>
.blog-header {
  background: var(--paper);
  z-index: 50;
  position: sticky;
  top: 0;
}
.bar,
.brand,
nav {
  display: flex;
  align-items: center;
}
.bar {
  width: min(882px, 92%);
  margin: auto;
  justify-content: space-between;
  min-height: 64px;
  gap: 12px;
}
.brand {
  gap: 9px;
  min-width: 0;
}
.brand span {
  background: var(--spot);
  color: var(--spot-ink, #221e15);
  font: 600 11px var(--mono);
  letter-spacing: -0.03em;
  text-transform: uppercase;
  border-radius: 30px;
  padding: 6px 10px;
  box-shadow: 0 3px 12px color-mix(in srgb, var(--spot) 22%, transparent);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.brand img {
  border-radius: 50%;
  object-fit: cover;
}
a {
  color: var(--quiet);
  text-decoration: none;
}
nav {
  font-size: 14px;
  gap: clamp(16px, 3vw, 30px);
  white-space: nowrap;
}
nav a,
summary {
  display: flex;
  align-items: center;
  min-height: 40px;
}
a:hover,
.router-link-exact-active,
.active {
  color: var(--ink);
  font-weight: 600;
}
.writing,
details {
  position: relative;
}
.writing:after {
  content: '';
  position: absolute;
  top: 8px;
  right: -6px;
  background: #36ac78;
  width: 5px;
  height: 5px;
  border-radius: 50%;
}
summary {
  cursor: pointer;
  list-style: none;
  letter-spacing: 1px;
}
summary::-webkit-details-marker {
  display: none;
}
.extra {
  position: absolute;
  right: 0;
  width: 146px;
  top: 100%;
  background: var(--base);
  border: 1px solid var(--rule);
  border-radius: 13px;
  padding: 6px;
  box-shadow: 0 7px 25px #0000000c;
  max-height: 70vh;
  overflow: auto;
}
.extra a {
  border-radius: 8px;
  padding-inline: 12px;
}
.extra a:hover {
  background: var(--wash);
}
@media (max-width: 600px) {
  .brand span {
    display: none;
  }
  .bar {
    min-height: 55px;
  }
  nav {
    font-size: 13px;
    gap: 14px;
  }
  .brand img {
    width: 32px;
    height: 32px;
  }
}
@media (max-width: 385px) {
  nav {
    gap: 10px;
    font-size: 12px;
  }
}
.extra .mobile-support { display: none; }
@media (min-width:681px) { .support-only { display:none; } }
@media (max-width: 680px) {
  .support-link { display: none; }
  .extra .mobile-support { display: flex; }
  .brand span { display: none; }
}
@media (max-width: 365px) {
  nav { gap: 8px; }
  .bar { gap: 6px; width: 96%; }
}
</style>
