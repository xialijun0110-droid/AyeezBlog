<script>
import { marks } from '@/assets/portfolioMarks'

// 技术名称以后台录入为准，优先匹配本地图标，其余使用通用线稿。
const icons = import.meta.glob('../assets/imgs/icon/*', { eager: true, import: 'default', query: '?url' })
const aliases = new Map([
  ['c++', 'cplusplus'], ['vue', 'vuejs'], ['vue.js', 'vuejs'], ['vue 3', 'vuejs'], ['vue3', 'vuejs'],
  ['spring boot', 'spring'], ['springboot', 'spring'], ['spring-boot', 'spring'],
  ['spring cloud', 'spring-cloud'], ['springcloud', 'spring-cloud'],
  ['claude code', 'claude-code'], ['claudecode', 'claude-code'], ['openai codex', 'codex'],
  ['mybatis plus', 'mybatis-plus'], ['mybatisplus', 'mybatis-plus'],
  ['intellij idea', 'intellij'], ['vs code', 'vscode'],
])
const symbols = new Map(Object.entries(marks).map(([key, id]) => [key.toLowerCase(), id]))
</script>

<script setup>
import { computed, ref } from 'vue'
import Icon from './ReadingIcon.vue'

const props = defineProps({ name: { type: String, required: true } })
const key = computed(() => props.name.trim().toLowerCase())
const icon = computed(() => aliases.get(key.value) || key.value)
const mark = computed(() => symbols.get(key.value))
const failed = ref(null)
const src = computed(() => {
  const file = icon.value === 'uniapp' ? 'uniapp.png' : icon.value + '-original.svg'
  return icons['../assets/imgs/icon/' + file]
})
</script>

<template>
  <span class="symbol" :data-icon="icon" aria-hidden="true">
    <img v-if="src && src !== failed" :src="src" alt="" @error="failed = src">
    <svg v-else-if="mark" fill="currentColor"><use :href="'#' + mark" /></svg>
    <i v-else-if="icon === 'linux' || icon === 'react'" :class="icon" />
    <Icon v-else :name="icon.startsWith('mybatis') ? 'stack' : 'code'" />
  </span>
</template>

<style scoped>
.symbol img { object-fit: contain; }
.symbol { display: inline-grid; place-items: center; flex-shrink: 0; width: 24px; height: 24px; }
.symbol > * { width: 100%; height: 100%; }
.symbol i { background: currentColor; mask: center/contain no-repeat; }
.symbol .react { color:color-mix(in srgb, #06799a, #70d7ed var(--theme-dark)); mask-image:url('@fortawesome/fontawesome-free/svgs/brands/react.svg'); }
.symbol .linux { mask-image:url('@fortawesome/fontawesome-free/svgs/brands/linux.svg'); }
.symbol[data-icon="docker"] { color: #2496ed; }
.symbol[data-icon="redis"] { color: #dc382d; }
@media screen {
  html.dark .symbol[data-icon="mysql"] img { filter: brightness(2) saturate(.65); }
  html.dark .symbol[data-icon="mybatis-plus"] img { filter: drop-shadow(0 0 1px #fff9); }
}
@media print {
  .personal-resume .symbol .react { color: #06799a; }
}
</style>
