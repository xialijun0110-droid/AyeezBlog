<script setup>
import { computed, provide, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { site } from './studio'
import { useCompactNav, useMediaQuery } from './useCompactNav'
import { motionEnabled } from './utils/motion'
import { isAuthorPage } from './utils/authorProfile'
import { member, clearMember } from './center/member'
import { useGuestMerge } from './tools/useGuestMerge'
import GuestMerge from './tools/GuestMerge.vue'
import { resumeActionsKey, resumeTabs } from './resume/navigation'
import SessionActivity from '../../AyeezBlog-AuthUI/SessionActivity.vue'
import TechSymbols from './components/TechSymbols.vue'
import Header from './components/header.vue'
import AuthorNav from './components/AuthorNav.vue'
import PageBack from './components/PageBack.vue'
import Footer from './components/Footer.vue'

const route = useRoute()
// 生活子页共用一层导航，切换内容时不重复触发整页转场。
const mainTab = computed(() => route.meta.life ? 'Talks' : route.name)
const mergeGuest = useGuestMerge(member)
const main = ref(null)
const authorPage = computed(() => isAuthorPage(route.name))
const detailPage = computed(() => ['PostDetail', 'ProjectDetail'].includes(route.name))
const compact = useCompactNav()
// 手机横屏时仍可从归档返回技能列表，不改变主导航的折叠断点。
const phoneLandscape = useMediaQuery('(pointer: coarse) and (max-height: 500px) and (orientation: landscape)')
const secondaryPages = ['explore', 'Links', 'Comments', 'Logs', 'Privacy', 'support']
const showPageBack = computed(() => {
  // 桌面主导航栏目不再重复显示返回，小屏个人信息页由 AuthorNav 提供返回。
  if (authorPage.value) return !compact.value && !['projects', 'About'].includes(route.name)
  if (route.name === 'Archive') return compact.value || phoneLandscape.value
  return secondaryPages.includes(route.name) || (compact.value && ['OpenSourcePicks', 'Talks'].includes(mainTab.value))
})
// 页头和简历页独立挂载，只共享当前可用的导入、新建操作。
provide(resumeActionsKey, shallowRef(null))
// 按导航顺序决定转场方向，站长的个人简历从「关于我」进入。
const tabs = ['Home', 'Journey', 'projects', 'opensource', 'Archive', 'OpenSourcePicks', 'Talks', 'ResumeIntro', 'About', 'resume', 'support']
const isPrimary = name => tabs.includes(name) && !isAuthorPage(name) && name !== 'support'

function sessionChanged() {
  clearMember()
  // 按当前会话重新加载，清除旧账号的个人资料、笔记和简历。
  location.reload()
}

// 更多菜单按站点配置排序，登录入口固定在菜单首位。
const moreTabs = ['explore', 'Links', 'Comments', 'Logs']
// 三个简历标签共用导航，只切换下方内容。编辑器和分享页仍按路径独立挂载。
const isResumeTab = name => resumeTabs.some(([tab]) => tab === name)
const pageKey = computed(() => {
  if (route.meta.life) return 'life-tabs'
  if (isResumeTab(route.name)) return 'resume-tabs'
  if (route.meta.projectTool) return route.name
  // 连续查看模板或切换专栏时保留已加载的目录。
  return ['ResumeTemplatePreview', 'Columns'].includes(route.name) ? route.name : route.path
})
// 每条首页记录独立恢复文章筛选和技能。只重建内容，避免同页参数变化时重播外层转场。
const homeEntryKey = computed(() => route.name === 'Home' ? `${history.state?.position}:${route.fullPath}` : undefined)
// 阅读页和账号页包含固定定位的侧栏或画布，避免给它们的父级添加位移。
const fadePages = ['PostDetail', 'Columns', 'ProjectDetail', 'AlbumDetail', 'TalkDetail', 'Account', 'MemberPage', 'Privacy']

function tabIndex(name) {
  if (name === 'Account') return tabs.length
  if (moreTabs.includes(name)) return tabs.length + 1 + site.menu.indexOf(name.toLowerCase())
  const index = tabs.indexOf(name === 'PostDetail' ? 'Archive' : name)
  return index < 0 ? tabs.length + 1 + site.menu.length : index
}

// 新页立即接管布局，旧页仅在页首短暂覆盖，不参与滚动测量或交互。
let leaving
function leaveTab(el, done) {
  // 连点时直接更新下层目标，避免中间页反复以完全不透明的状态盖回来。
  if (leaving || !motionEnabled() || !el.animate || window.scrollY || el.querySelector('[aria-modal="true"]')) {
    done()
    return
  }
  el.inert = true
  leaving = el.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 165, easing: 'cubic-bezier(.35, 0, .25, 1)', fill: 'forwards'
  })
  leaving.onfinish = leaving.oncancel = () => {
    leaving = null
    done()
  }
}

// 滚动后切换栏目时旧页不会覆盖新页，沿用短淡入。页首已有淡出时不叠加。
watch(mainTab, (name, previous, onCleanup) => {
  const switchingTabs = isPrimary(name) && isPrimary(previous)
  if (switchingTabs && leaving) return
  if (!previous || isResumeTab(name) || !main.value?.animate || !motionEnabled()) return
  const fade = switchingTabs || fadePages.includes(name) || authorPage.value || (isAuthorPage(previous) && isPrimary(name))
  if (!fade && !tabs.includes(name) && !moreTabs.includes(name)) return
  const start = { opacity: .76 }
  if (!fade) {
    const direction = Math.sign(tabIndex(name) - tabIndex(previous))
    start.transform = `translateX(${direction * 10}px)`
  }
  const animation = main.value.animate([start, { opacity: 1 }], {
    duration: 175, easing: 'cubic-bezier(.2, .75, .25, 1)'
  })
  onCleanup(() => animation.cancel())
}, { flush: 'post' })
</script>

<template>
  <div class="app-root" :class="{ 'author-section': authorPage }">
    <SessionActivity :key="member?.id" :guest="!member" @expired="sessionChanged" @changed="sessionChanged" />
    <GuestMerge v-if="mergeGuest" :key="mergeGuest.uid" :uid="mergeGuest.uid"
      :name="member?.id === mergeGuest.uid ? member.nickname || member.username : ''" @done="mergeGuest.finish" />
    <TechSymbols />
    <Header>
      <AuthorNav v-if="authorPage" />
    </Header>
    <main ref="main" class="app-main"
      :class="{ 'tab-stack': isPrimary(mainTab), 'tab-layout': tabs.includes(mainTab) || moreTabs.includes(mainTab) }"
      :aria-label="route.meta.resumeTool ? $t(route.meta.title) : undefined">
      <div v-if="showPageBack" class="page-width page-tools">
        <PageBack v-if="authorPage && site.menu.includes('about')" fallback="/about" :fallback-label="$t('返回关于我')" />
        <PageBack v-else />
      </div>
      <!-- 查看详情时保留来源页。阅读计时和详情页的事件监听仍随页面销毁。 -->
      <router-view v-if="authorPage || detailPage || route.name === 'explore'" v-slot="{ Component }">
        <KeepAlive v-if="authorPage || detailPage">
          <component v-if="authorPage" :is="Component" :key="route.name" />
        </KeepAlive>
        <KeepAlive v-if="route.name === 'explore' || route.name === 'PostDetail'" :max="1">
          <component v-if="route.name === 'explore'" :is="Component" :key="$router.options.history.state.position" />
        </KeepAlive>
        <component v-if="detailPage" :is="Component" :key="pageKey" />
      </router-view>
      <router-view v-else-if="isPrimary(mainTab)" v-slot="{ Component }">
        <Transition :css="false" @leave="leaveTab">
          <div :key="pageKey" class="tab-page">
            <component :is="Component" :key="homeEntryKey" />
          </div>
        </Transition>
      </router-view>
      <router-view v-else :key="pageKey" />
    </main>
    <Footer />
  </div>
</template>

<style scoped>
.page-tools { margin-top: 12px; }
@media print { .page-tools { display: none; } }
.author-section {
  --author-nav-height: 0px;
  --author-gap: clamp(24px, 3vw, 40px);
  --author-title: clamp(32px, 4.5vw, 48px);
}
@media (max-width: 780px) {
  .author-section { --author-nav-height: 52px; }
}
@media (max-width: 600px) {
  .author-section { --author-nav-height: 46px; }
}
.tab-stack { position: relative; }
.tab-page { display: flow-root; }
.tab-page[inert] {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: clip;
  pointer-events: none;
  background: var(--paper);
}
</style>
