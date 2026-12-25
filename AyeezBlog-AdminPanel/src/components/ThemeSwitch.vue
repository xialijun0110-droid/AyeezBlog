<script setup>
import { ref, onBeforeUnmount, watch } from 'vue'
import { applyTheme } from '../../../AyeezBlog-AuthUI/theme'

const system = window.matchMedia('(prefers-color-scheme: dark)')
const storageKey = 'xia-appearance'
const choice = ref(localStorage.getItem(storageKey))
const dark = ref(choice.value ? choice.value === 'dark' : system.matches)

function followSystem() {
  if (!choice.value) dark.value = system.matches
}
function toggle() {
  dark.value = !dark.value
  choice.value = dark.value ? 'dark' : 'light'
  localStorage.setItem(storageKey, choice.value)
}
system.addEventListener('change', followSystem)
onBeforeUnmount(() => system.removeEventListener('change', followSystem))
watch(dark, applyTheme, { immediate: true })
</script>
<template>
  <button type="button" class="theme-switch" aria-label="切换明暗主题" :aria-pressed="dark" @click="toggle">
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
