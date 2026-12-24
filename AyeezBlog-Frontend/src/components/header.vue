<script setup>
import AccountMenu from '../center/AccountMenu.vue'
import { member } from '../center/member'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
const identityEnabled = ref(false)
const hasMore = computed(() => identityEnabled.value || more.value.length > 0)
onMounted(async () => {
  try {
    const res = await fetch('/api/auth/options')
    identityEnabled.value = res.ok && Boolean((await res.json()).issuer)
  } catch { /* 认证服务离线时仍允许阅读 */ }
})
const route = useRoute()
const router = useRouter()

// 导航仅预取页面模块，数据请求仍由页面挂载时触发。
function prefetchPage(event) {
  const link = event.target.closest('a')
  if (!link || navigator.connection?.saveData || link.pathname === route.path) return
  const target = router.resolve(link.pathname)
  if (!link.closest('.extra') && !['opensource', 'Archive', 'projects', 'About', 'support'].includes(target.name)) return
  const load = target.matched.at(-1)?.components.default
  // Vue Router 首次导航成功后会将懒加载函数替换为组件对象。
  if (typeof load === 'function') {
    load().catch(error => console.warn('导航预加载失败，点击时将重试', error))
  }
}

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
  <header class="blog-header" :class="{ 'home-header': route.name === 'Home' }" @keydown.esc="close()">
    <div class="bar page-width" :class="{ 'support-bar': route.name === 'support', 'account-bar': route.name === 'Account' }">
      <router-link to="/" class="brand" :aria-label="site.name + ' 首页'">
        <img :src="site.logo || '/mark.svg'" alt="" width="36" height="36" />
        <span>{{ site.name.replace(' · ', ' ') }}</span>
      </router-link>
      <ImageTrail v-if="['Home', 'support'].includes(route.name) && sectionEnabled('trail')" />
      <span v-if="route.name === 'support'" class="trail-hint" aria-hidden="true">
        <svg viewBox="0 0 44 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M42 5C35 16 17 16 20 6C23 -2 36 9 24 14Q18 17 3 15M7 11L2 15L7 20" />
        </svg>
        Magic Click!
      </span>
      <nav aria-label="博客导航" @pointerover="prefetchPage" @focusin="prefetchPage">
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
        <details
          ref="menu"
          :class="{ 'support-only': !hasMore, 'compact-only': !hasMore && !site.menu.includes('support-me') }"
        >
          <summary aria-label="更多导航" title="更多导航">•••</summary>
          <div class="extra">
            <router-link class="compact-link" to="/" @click="close()">首页</router-link>
            <router-link v-if="site.menu.includes('open-source')" class="compact-link" to="/open-source" @click="close()">开源</router-link>
            <router-link v-for="key in primary" :key="key" class="compact-link" :to="'/' + key" @click="close()">{{ labels[key] }}</router-link>
            <router-link v-if="identityEnabled && !member" to="/account" @click="close()">登录与账号</router-link>
            <router-link v-if="site.menu.includes('support-me')" class="mobile-support" to="/support-me" @click="close()">支持作者</router-link>
            <router-link v-for="key in more" :key="key" :to="'/' + key" @click="close()">{{
              labels[key]
            }}</router-link>
          </div>
        </details>
        <ThemeSwitch />
        <AccountMenu v-if="identityEnabled" />
      </nav>
    </div>
  </header>
</template>

<style scoped>
.blog-header {
  --nav-glass: color-mix(in srgb, var(--paper) 68%, transparent);
  background: var(--nav-glass);
  backdrop-filter: blur(10px);
  z-index: 50;
  position: sticky;
  top: 0;
}
.blog-header.home-header {
  background: var(--paper);
  backdrop-filter: none;
}
@supports (animation-timeline: scroll()) {
  .blog-header:not(.home-header) {
    animation: nav-glass linear both;
    animation-timeline: scroll(root);
    animation-range: 0 64px;
  }
  @keyframes nav-glass {
    from { background: transparent; backdrop-filter: blur(0); }
    to { background: var(--nav-glass); backdrop-filter: blur(10px); }
  }
}
.bar,
.brand,
nav {
  display: flex;
  align-items: center;
}
.bar {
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
.support-bar:has(.trail-switch) .brand span,
.trail-hint {
  display: none;
}
@media (min-width: 1024px) {
  .support-bar :deep(.trail-switch) {
    margin-right: 0;
  }
  .trail-switch + .trail-hint {
    display: flex;
    align-items: center;
    gap: 2px;
    margin: 0 auto 4px -7px;
    font: 19px/1 'Bradley Hand', 'Segoe Print', cursive;
    transform: rotate(-4deg);
    white-space: nowrap;
    pointer-events: none;
  }
  .trail-hint svg {
    width: 37px;
    color: var(--spot);
  }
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
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) nav a {
    transition: color 140ms ease-out, opacity 100ms ease-out;
  }
  nav a:active {
    opacity: 0.7;
  }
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
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) details::details-content {
    transition: content-visibility 150ms allow-discrete;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) details .extra {
    transition: opacity 150ms ease-out, transform 150ms ease-out;
  }
  @starting-style {
    details[open] .extra {
      opacity: 0;
      transform: translateY(-6px);
    }
  }
  details:not([open]) .extra {
    opacity: 0;
    transform: translateY(-6px);
    pointer-events: none;
  }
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
.extra .mobile-support, .extra .compact-link { display: none; }
@media (min-width:681px) { .support-only { display:none; } }
@media (max-width: 680px) {
  .support-link { display: none; }
  .extra .mobile-support, .account-bar .extra .compact-link { display: flex; }
  .account-bar nav > a { display: none; }
  .account-bar .brand span { display: block; }
  .brand span { display: none; }
}
@media (max-width: 365px) {
  nav { gap: 8px; }
  .bar { gap: 6px; }
}
@media(max-width: 760px) {
  .bar:has(.member-menu) .brand span, .bar:has(.member-menu) .trail-hint { display:none }
  .bar:has(.member-menu) nav {gap:10px}
}
@media (min-width: 481px) {
  .compact-only { display: none; }
}
@media (max-width: 480px) {
  nav > a { display: none; }
  .extra .compact-link { display: flex; }
}
</style>
