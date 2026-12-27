<script setup>
import { t } from '@/i18n/index.js'
import AccountMenu from '../center/AccountMenu.vue'
import { loadAuthOptions, member } from '../center/member'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { preloadPage } from '../router'
import { site, sectionEnabled } from '../studio'
import { useCompactNav } from '../useCompactNav'
import { brandLabel } from '../../../AyeezBlog-AuthUI/brand.js'
import { isResumeReturn } from '../resume/navigation'
import ResumeNav from '../resume/ResumeNav.vue'
import GlassNav from './GlassNav.vue'
import resumeLogo from '@/assets/imgs/resume-logo.png'
import Icon from './ReadingIcon.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import ThemeSwitch from './ThemeSwitch.vue'
import ImageTrail from './ImageTrail.vue'

const labels = {
  home: '首页',
  explore: '搜索与问答',
  projects: '作品',
  journey: '经历',
  'open-source': '我的开源',
  picks: '开源推荐',
  'support-me': '支持作者',
  resume: '简历制作',
  about: '关于我',
  archive: '技术',
  links: '友链',
  talks: '生活',
  comments: '留言',
  albums: '相册',
  logs: '日志',
}
// 经历和简历制作只在小屏提供快捷入口，桌面端也不将它们放入「更多」。
const compact = useCompactNav()
// 手机快捷入口和桌面导航使用短标签，页面标题保留完整名称。
const shortLabels = {
  home: 'Home', journey: 'Journey', projects: 'Projects', archive: 'Tech',
  picks: 'Picks', talks: 'Life', resume: 'Résumé', about: 'About',
}
const navLabel = key => t(labels[key], shortLabels[key])
// 两个开源入口共用开关。小屏将它们排在一起，桌面仍从「更多」进入个人仓库。
const primaryKeys = computed(() => [
  'journey', 'projects', 'archive', 'picks', ...(compact.value ? ['open-source'] : []), 'talks', 'resume', 'about',
])
const primary = computed(() => primaryKeys.value.filter(key => {
  if (key === 'picks') return site.menu.includes('open-source')
  if (key === 'journey') return compact.value && site.menu.includes('about')
  if (key === 'resume' && !compact.value) return false
  return site.menu.includes(key)
}))
const more = computed(() => site.menu.filter(key => {
  // 未开启生活时，保留相册原有的独立入口。
  if (key === 'albums' && site.menu.includes('talks')) return false
  return key !== 'explore' && !primaryKeys.value.includes(key) && labels[key]
}))
const menu = ref(null)
const identityEnabled = ref(false)
// 刷新沿用本标签页上次的头像占位，只记布局，不用它判断登录状态。
const avatarSlotKey = 'xia-nav-avatar-slot'
const reserveAvatar = ref(false)
try {
  reserveAvatar.value = sessionStorage.getItem(avatarSlotKey) === '1'
} catch { reserveAvatar.value = true }
function syncAvatarSlot() {
  const visible = Boolean(member.value)
  if (reserveAvatar.value === visible) return
  reserveAvatar.value = visible
  try {
    if (visible) sessionStorage.setItem(avatarSlotKey, '1')
    else sessionStorage.removeItem(avatarSlotKey)
  } catch { /* 存储不可用不影响当前布局 */ }
}
watch(() => Boolean(member.value), syncAvatarSlot)
const hasMore = computed(() => more.value.length > 0 || (identityEnabled.value && !member.value && !reserveAvatar.value))
onMounted(async () => {
  try {
    identityEnabled.value = Boolean((await loadAuthOptions())?.issuer)
  } catch { /* 认证服务离线时仍允许阅读 */ }
  if (!identityEnabled.value) reserveAvatar.value = false
})
const route = useRoute()
const isResumeIntro = computed(() => route.name === 'ResumeIntro')
const standalone = computed(() => route.meta.resumeTool)
const router = useRouter()

// 博客菜单先展示产品介绍，原 /resume 仍是「关于我」里的站长个人简历。
function primaryTarget(key) {
  if (key === 'home') return '/'
  if (key === 'picks') return { name: 'OpenSourcePicks' }
  return key === 'resume' ? { name: 'ResumeIntro' } : '/' + key
}

// 懒加载期间移出导航，仍停在刚点击的栏目。旧导航结束时不能清掉后一次点击。
const pendingTab = shallowRef(null)
async function switchTab(event, navigate) {
  const task = navigate(event)
  if (!event.defaultPrevented) return // 新标签页等原生操作不改变当前高亮
  const tab = { link: event.currentTarget }
  pendingTab.value = tab
  try {
    await task
  } finally {
    if (pendingTab.value === tab) pendingTab.value = null
  }
}

const currentSection = computed(() => {
  if (['PostDetail', 'Columns'].includes(route.name)) return 'archive'
  if (route.name === 'opensource') return compact.value ? 'open-source' : 'projects'
  if (route.meta.projectTool || route.name === 'ProjectDetail') return 'projects'
  if (route.meta.life || ['TalkDetail', 'AlbumDetail'].includes(route.name)) return 'talks'
  if (isResumeIntro.value) return compact.value ? 'resume' : 'projects'
  if (route.name === 'resume' || (route.name === 'Journey' && !compact.value)) return 'about'
})

// 支持滚动时间轴时，页头背景跟随浏览器的滚动位置，无需等待主线程回写状态。
const scrollLinked = CSS.supports('(animation-timeline: scroll(root)) and (animation-range: 0px 32px)')
const pageStart = ref(null)
const header = ref(null)
let edgeObserver
onMounted(() => {
  if (scrollLinked) return
  edgeObserver = new IntersectionObserver(entries => {
    header.value?.toggleAttribute('data-floating', !entries.at(-1).isIntersecting)
  })
  edgeObserver.observe(pageStart.value)
})
onBeforeUnmount(() => {
  edgeObserver?.disconnect()
  cancelPrefetch()
})

// 鼠标横扫菜单时不同时加载途经的所有模块。键盘聚焦和实际点击无需等待。
let prefetchTimer
function cancelPrefetch() {
  clearTimeout(prefetchTimer)
}
function prefetchPage(event) {
  cancelPrefetch()
  const link = event.target.closest('a')
  if (!link || event.pointerType === 'touch' || navigator.connection?.saveData || link.pathname === route.path) return
  if (event.type === 'focusin') loadPage(link)
  else prefetchTimer = setTimeout(() => loadPage(link), 90)
}
function loadPage(link) {
  const target = router.resolve(link.pathname)
  if (!link.closest('.extra') && !['Home', 'Journey', 'Talks', 'opensource', 'Archive', 'OpenSourcePicks', 'projects', 'ResumeIntro', 'About', 'support'].includes(target.name)) return
  preloadPage(target)
}

function closeFromKeyboard() {
  if (!menu.value?.open) return
  close()
  menu.value.querySelector('summary').focus()
}
function close(event) {
  if (menu.value && !menu.value.contains(event?.target)) menu.value.open = false
}
function leaveMenu(event) {
  if (event.relatedTarget && !menu.value.contains(event.relatedTarget)) close()
}
watch(
  () => route.fullPath,
  () => {
    // 返回、搜索等其他入口也可能抢先完成导航。
    pendingTab.value = null
    cancelPrefetch()
    close()
  }
)
onMounted(() => document.addEventListener('click', close))
onBeforeUnmount(() => document.removeEventListener('click', close))
</script>

<template>
  <span v-if="!scrollLinked" ref="pageStart" class="page-start" aria-hidden="true"></span>
  <header ref="header" data-no-trail :class="standalone ? 'resume-header' : ['blog-header', { 'scroll-linked': scrollLinked }]" @keydown.esc="closeFromKeyboard">
    <div class="bar page-width" :class="{ 'support-bar': route.name === 'support', 'account-bar': route.name === 'Account' }">
      <ResumeNav v-if="standalone" />
      <router-link v-else to="/" class="brand" :aria-label="site.displayName + $t(' 首页')">
        <img :src="isResumeIntro ? resumeLogo : site.logo || '/mark.svg'"
          :class="{ 'resume-logo': isResumeIntro }" alt="" width="36" height="36" />
        <span v-if="brandLabel(site.name)">{{ site.displayName }}</span>
      </router-link>
      <!-- 首页由页脚提供拖尾，其余页面共用这里的图层，只有支持页显示导航栏开关。 -->
      <ImageTrail v-if="route.name && route.name !== 'Home' && sectionEnabled('trail')"
        :show-switch="route.name === 'support'" />
      <span v-if="route.name === 'support'" class="trail-hint" aria-hidden="true">
        <svg viewBox="0 0 44 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M42 5C35 16 17 16 20 6C23 -2 36 9 24 14Q18 17 3 15M7 11L2 15L7 20" />
        </svg>
        Magic Click!
      </span>
      <GlassNav :disabled="standalone" :pending-link="pendingTab?.link" :aria-label="standalone ? $t('外观与账号') : $t('主导航')"
        @pointerover="prefetchPage" @pointerleave="cancelPrefetch" @focusin="prefetchPage">
        <template v-if="!standalone">
          <router-link v-for="key in ['home', ...primary]" :key="key" :to="primaryTarget(key)"
            custom v-slot="{ href, navigate, isActive, isExactActive }">
            <a :href="href" :aria-current="isExactActive ? 'page' : undefined" @click="switchTab($event, navigate)"
              :data-alt-label="$locale === 'en' ? labels[key] : shortLabels[key]"
              :class="{ 'router-link-active': isActive, 'router-link-exact-active': isExactActive,
                active: key === currentSection, shortcut: key === 'resume' || key === 'journey', journey: key === 'journey' }">
              <span data-nav-label>{{ navLabel(key) }}</span>
            </a>
          </router-link>
          <router-link v-if="site.menu.includes('explore')" to="/explore" class="search-link"
            :title="$t('搜索与问答')" :aria-label="$t('搜索与问答')"><Icon name="search" /></router-link>
          <details ref="menu" @focusout="leaveMenu" :class="{ 'compact-only': !hasMore }">
            <summary :aria-label="$t('更多导航')" :title="$t('更多导航')">•••</summary>
            <div class="extra" data-lenis-prevent>
              <router-link class="compact-link" to="/" @click="close()">{{ $t('首页') }}</router-link>
              <router-link v-for="key in primary" :key="key" class="compact-link"
                :class="{ active: key === currentSection, duplicate: key === 'resume' || key === 'journey', journey: key === 'journey' }"
                :to="primaryTarget(key)" @click="close()">{{ key === 'about' ? $t('关于') : navLabel(key) }}</router-link>
              <router-link v-if="site.menu.includes('explore')" class="compact-link compact-search" to="/explore" @click="close()">{{ $t('搜索与问答') }}</router-link>
              <router-link v-if="identityEnabled && !member" to="/account" @click="close()">{{ $t('登录与账号') }}</router-link>
              <router-link v-for="key in more" :key="key" :to="'/' + key" @click="close()">{{
                navLabel(key)
              }}</router-link>
            </div>
          </details>
        </template>
        <router-link v-else-if="identityEnabled && !member && isResumeReturn(route.path)"
          :to="{ name: 'Account', query: { continue: route.path } }">{{ $t('登录') }}</router-link>
        <LanguageSwitch />
        <ThemeSwitch />
        <span v-if="!standalone && !compact && reserveAvatar && !member" class="avatar-slot" aria-hidden="true"></span>
        <AccountMenu v-if="identityEnabled" @ready="syncAvatarSlot" />
      </GlassNav>
    </div>
    <slot />
  </header>
</template>

<style scoped>
.page-start {
  position: absolute;
  inset: 0 auto auto 0;
  width: 1px;
  height: 16px;
  pointer-events: none;
}
.blog-header {
  border-bottom: 1px solid transparent;
  z-index: 50;
  position: sticky;
  top: 0;
  pointer-events: none;
}
.blog-header::before {
  content: '';
  position: absolute;
  inset: 0 0 -1px;
  z-index: -1;
  pointer-events: none;
  background: var(--paper);
  border-bottom: 1px solid var(--thin);
}
.blog-header .bar {
  min-height: 74px;
  position: relative;
  isolation: isolate;
  pointer-events: auto;
}
/* 玻璃层保持固定大小，只淡入淡出，避免首滑时逐帧缩放模糊区域。 */
.blog-header .bar::before {
  content: '';
  position: absolute;
  z-index: -1;
  pointer-events: none;
  inset: 8px -8px;
  border-radius: 28px;
  --glass-opacity: calc(74% + .06 * var(--theme-dark));
  opacity: 0;
}
@media (min-width: 1240px) {
  .blog-header .bar::before { inset-inline: -18px; }
}
/* 跨过页首时只有两层背景改变透明度，避免所有链接重新计算颜色并逐帧绘制文字。 */
.blog-header[data-floating]::before {
  opacity: 0;
}
.blog-header[data-floating] .bar::before {
  opacity: 1;
}
.blog-header nav > a:not(:hover, :focus-visible, .active, .router-link-exact-active) {
  color: color-mix(in srgb, var(--ink) 84%, var(--base));
}
/* 减弱动效时沿用 16px 处直接切换，正常动效围绕这个位置交叉淡化。 */
@keyframes paper-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes glass-in { from { opacity: 0; } to { opacity: 1; } }
.blog-header.scroll-linked::before,
.blog-header.scroll-linked .bar::before {
  animation-name: paper-out;
  animation-timing-function: step-end;
  animation-fill-mode: both;
  animation-timeline: scroll(root);
  animation-range: 0px 16px;
}
.blog-header.scroll-linked .bar::before { animation-name: glass-in; }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .blog-header:not(.scroll-linked) {
    &::before, & .bar::before { transition: opacity .16s; }
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .blog-header.scroll-linked {
    &::before, & .bar::before { animation-timing-function: linear; animation-range: 0px 32px; }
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
  color: var(--ink);
  font-size: 22px;
  font-weight: 740;
  letter-spacing: -.045em;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.support-bar:has(.trail-switch) .brand span,
.trail-hint {
  display: none;
}
@media (min-width: 1500px) {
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
.brand img:not(.resume-logo) {
  border-radius: 50%;
  object-fit: cover;
}
a {
  color: var(--quiet);
  text-decoration: none;
}
nav {
  font-size: 14px;
  --nav-gap: clamp(16px, 3vw, 30px);
  gap: var(--nav-gap);
  white-space: nowrap;
}
.blog-header nav > a {
  position: relative;
  font-weight: 500;
  line-height: 1.5;
}
/* 两种语言共用较宽标签的占位，导航高亮仍按当前文字测量。 */
.blog-header nav > a[data-alt-label] { display: grid; place-items: center; }
.blog-header nav > a[data-alt-label]::before {
  content: attr(data-alt-label);
  visibility: hidden;
  grid-area: 1 / 1;
}
[data-nav-label] { grid-area: 1 / 1; }
.blog-header nav > a::after {
  content: '';
  position: absolute;
  inset: 0 calc(var(--nav-gap) / -2);
}
nav a,
summary {
  display: flex;
  align-items: center;
  min-height: 40px;
}
a:is(:hover, :focus-visible, .router-link-exact-active, .active) {
  color: var(--ink);
}
nav .extra a:is(.router-link-exact-active, .active) {
  text-shadow: 0 0 .45px currentColor;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) nav a {
    transition: color 140ms ease-out;
  }
}
details { position: relative; }
.blog-header nav > a, .blog-header summary { min-height: 44px; }
/* 与账号头像等宽，间距跟随导航断点的 gap。 */
.avatar-slot { flex: 0 0 30px; }
@media (pointer: coarse) {
  .avatar-slot { margin-left: 4px; }
}
.search-link { font-size: 17px; justify-content: center; }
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
  top: calc(100% + 14px);
  transform-origin: top right;
  border-radius: 17px;
  padding: 6px;
  max-height: min(70dvh, 100dvh - 92px);
  overflow: auto;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) details::details-content {
    transition: content-visibility 150ms allow-discrete;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) details .extra {
    transition: opacity .13s, transform .19s var(--motion-pop);
  }
  @starting-style {
    details[open] .extra {
      opacity: 0;
      transform: translateY(-5px) scale(.955);
    }
  }
  details:not([open]) .extra {
    opacity: 0;
    transform: translateY(-5px) scale(.955);
    transition: opacity .11s, transform .12s var(--motion-out);
    pointer-events: none;
  }
}
.extra a {
  color: var(--ink);
  border-radius: 11px;
  padding-inline: 12px;
}
.extra a:is(:hover, :focus-visible) {
  background: color-mix(in srgb, var(--ink) 7%, transparent);
}
@media (min-width: 781px) and (max-width: 1210px) {
  .blog-header nav { --nav-gap: 14px; }
  .support-bar .brand:lang(en) span { display: none; }
}
@media (max-width: 900px), (1024px <= width < 1200px) {
  .bar:has(.member-menu) .trail-hint { display: none; }
}
@media (1024px <= width < 1200px) {
  .support-bar nav { --nav-gap: 10px; }
}
.extra .compact-link { display: none; }
@media (min-width: 781px) { .compact-only { display: none; } }
@media (max-width: 780px) {
  .blog-header .bar { min-height: 60px; gap: 6px; }
  .blog-header .bar::before { inset-block: 4px; }
  .blog-header .brand img { width: 32px; height: 32px; }
  .blog-header .brand span { font-size: 18px; }
  .blog-header nav { --nav-gap: 12px; }
  .blog-header nav > a:not(.shortcut, .search-link) { display: none; }
  .blog-header nav > a, .blog-header summary { justify-content:center; min-width: 36px; }
  .extra .compact-link:not(.duplicate, .compact-search) { display: flex; }
  .extra { width: 172px; max-height: min(76dvh, 520px, 100dvh - 84px); }
  .extra a { min-height: 44px; }
}
@media (max-width: 500px) {
  .blog-header nav { --nav-gap: 5px; }
  .blog-header nav > a, .blog-header summary { min-width: 42px; }
  .blog-header nav > .search-link { display: none; }
  .extra .compact-search { display: flex; }
}
@media (max-width: 380px) {
  .blog-header .brand span { display: none; }
  .blog-header nav { --nav-gap: 3px; }
  .blog-header .bar:has(.member-menu) nav > a.journey { display: none; }
  .bar:has(.member-menu) .extra .compact-link.journey { display: flex; }
}
.extra:lang(en) { width: 178px; }
</style>
