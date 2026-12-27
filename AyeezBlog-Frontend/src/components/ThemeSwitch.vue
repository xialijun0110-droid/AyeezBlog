<script setup>
import { t } from '@/i18n/index.js'
import { computed, ref, onBeforeUnmount, watch } from 'vue'
import { applyTheme } from '../../../AyeezBlog-AuthUI/theme'
import { rememberTheme, saveSettings, syncTheme, theme } from '../center/member'

const system = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(system.matches)
const dark = computed(() => theme.value === 'system' ? systemDark.value : theme.value === 'dark')

function followSystem() {
  systemDark.value = system.matches
}
function toggle() {
  const next = dark.value ? 'light' : 'dark'
  rememberTheme(next)
  saveSettings({ theme: next }).catch(e => window.alert(t(e.message)))
}
system.addEventListener('change', followSystem)
window.addEventListener('storage', syncTheme)
onBeforeUnmount(() => {
  system.removeEventListener('change', followSystem)
  window.removeEventListener('storage', syncTheme)
})
watch(dark, applyTheme, { immediate: true })
</script>
<template>
  <button type="button" class="theme-switch" :aria-label="$t('切换明暗主题')" :aria-pressed="dark" @click="toggle">
    <span :class="{ selected: !dark }"
      ><svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" /></svg
    ></span>
    <span :class="{ selected: dark }"
      ><svg viewBox="0 0 24 24"><path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z" /></svg
    ></span>
  </button>
</template>
<style scoped src="../../../AyeezBlog-AuthUI/themeSwitch.css"></style>
<style scoped>
/* 博客沿用原有尺寸和日月图标，滑块复用导航的透色，不叠加第二层模糊。 */
.blog-header .theme-switch {
  flex: none;
  border-color: color-mix(in srgb, var(--ink) 16%, transparent);
  background: linear-gradient(165deg, #ffffff12, transparent),
    color-mix(in srgb, var(--base) 66%, transparent);
  box-shadow: inset 0 1px 3px #0002, 0 1px 0 #ffffff35;
}
.blog-header .theme-switch::before {
  inset-block: -11px;
}
.blog-header .theme-switch::after {
  background:
    radial-gradient(ellipse at 30% 0%, #fff9, transparent 52%),
    linear-gradient(145deg, transparent 55%, #fff3),
    color-mix(in srgb, var(--ink) 92%, transparent);
  box-shadow: inset 0 1px 1px #fffb, inset 0 -1px 1px #0003, 0 1px 3px #0003;
}
</style>
