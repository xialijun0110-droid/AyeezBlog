<script setup>
import { watch } from 'vue'
import { saveSettings, settings } from '../center/member'
import { ref, onBeforeUnmount, watchEffect } from 'vue'

const system = window.matchMedia('(prefers-color-scheme: dark)')
const storageKey = 'xia-appearance'
const choice = ref(localStorage.getItem(storageKey))
const dark = ref(choice.value ? choice.value === 'dark' : system.matches)

watch(() => settings.value.theme, theme => {
  if (theme) {
    choice.value = theme === 'system' ? null : theme
    dark.value = choice.value ? theme === 'dark' : system.matches
  }
}, { immediate: true })
function followSystem() {
  if (!choice.value) dark.value = system.matches
}
function toggle() {
  dark.value = !dark.value
  choice.value = dark.value ? 'dark' : 'light'
  localStorage.setItem(storageKey, choice.value)
  saveSettings({theme: choice.value}).catch(e => window.alert(e.message))
}
system.addEventListener('change', followSystem)
onBeforeUnmount(() => system.removeEventListener('change', followSystem))
watchEffect(() => {
  document.documentElement.classList.toggle('dark', dark.value)
})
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
<style scoped>
.theme-switch {
  width: 44px;
  height: 24px;
  position: relative;
  border: 1px solid var(--rule);
  border-radius: 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1px;
  background: none;
  cursor: pointer;
}
.theme-switch::before {
  content: '';
  position: absolute;
  inset: -9px 0;
}
span {
  width: 19px;
  height: 19px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--quiet);
}
svg {
  width: 12px;
  height: 12px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
  stroke-linecap: round;
}
.selected {
  background: var(--ink);
  color: var(--base);
}
</style>
