<script setup>
import { nextTick, ref } from 'vue'
import { loadEnglish, locale, setLocale } from '../i18n/index.js'
import { motionEnabled } from '../utils/motion.js'

const loading = ref(false)

function prefetch() {
  if (locale.value === 'en' || navigator.connection?.saveData) return
  loadEnglish().catch(() => { /* 点击时再重试并提示加载错误 */ })
}

async function switchLanguage(next) {
  // 先等词典，避免网络延迟期间冻结旧画面。
  if (next === 'en') await loadEnglish()
  if (document.hidden || !motionEnabled()) return setLocale(next)
  if (!document.startViewTransition || !CSS.supports('selector(:active-view-transition-type(locale))')) {
    await setLocale(next)
    document.querySelector('.app-main')?.animate?.([{ opacity: .82 }, { opacity: 1 }], {
      duration: 160, easing: 'ease-out'
    })
    return
  }
  const view = document.startViewTransition(async () => {
    await setLocale(next)
    await nextTick()
  })
  view.types?.add('locale')
  view.ready.catch(() => { /* 快速连点或切到后台时，浏览器可以跳过快照 */ })
  // 文案就绪即可再次切换，无需等待动画结束。
  await view.updateCallbackDone
}

async function toggle() {
  if (loading.value) return
  loading.value = true
  try {
    await switchLanguage(locale.value === 'en' ? 'zh-CN' : 'en')
  } catch (error) {
    console.error('英文界面加载失败', error)
    window.alert('英文界面加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <button type="button" class="language-switch" :aria-busy="loading"
    :aria-label="$t('切换到英文', 'Switch to Chinese')" :title="$t('切换到英文', 'Switch to Chinese')"
    @pointerenter="prefetch" @focus="prefetch" @click="toggle">
    <span lang="en" :aria-hidden="locale === 'en'">EN</span>
    <span lang="zh-CN" :aria-hidden="locale !== 'en'">中</span>
  </button>
</template>

<style scoped>
.language-switch {
  flex: none;
  display: grid;
  place-items: center;
  min-width: 32px;
  min-height: 40px;
  padding: 0;
  background: none;
  border: 0;
  color: var(--quiet);
  font: inherit;
  font-weight: 600;
  font-size: 14px;
}
.language-switch:is(:hover, :focus-visible) { color: var(--ink); }
.language-switch[aria-busy=true] { cursor: progress; }
.language-switch span { grid-area: 1 / 1; line-height: 1; }
.language-switch [aria-hidden=true] { visibility: hidden; opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .language-switch {
    transition: color .14s, scale .16s var(--motion-out);
    &:active { scale: .93; }
    & span { transition: visibility .14s, opacity .14s ease, transform .2s var(--motion-out); }
    & [lang=en][aria-hidden=true] { transform: translateY(-.9em); }
    & [lang=zh-CN][aria-hidden=true] { transform: translateY(.9em); }
  }
}
@media print { .language-switch { display: none; } }
</style>

<style>
/* 按钮文字自身滑动，单独绘制，避免和整页淡化叠出重影。 */
html:active-view-transition-type(locale) .language-switch { view-transition-name: language-switch; }
html:active-view-transition-type(locale)::view-transition-group(*) {
  animation-duration: .18s;
  animation-timing-function: var(--motion-out);
}
html::view-transition-old(language-switch) { display: none; }
html::view-transition-new(language-switch) { animation: none; }
</style>
