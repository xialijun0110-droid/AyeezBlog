<script setup>
import { ref, onBeforeUnmount } from 'vue'
const props = defineProps({ path: String })
const copied = ref(false)
const fallback = ref('')
let timer
async function copy() {
  const url = new URL(props.path || location.pathname + location.search, location.origin).href
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, 2200)
  } catch {
    fallback.value = url
  }
}
onBeforeUnmount(() => clearTimeout(timer))
</script>
<template>
  <button class="share" type="button" aria-live="polite" @click="copy">{{ copied ? '已复制' : '复制链接' }}</button>
  <input v-if="fallback" aria-label="手动复制链接" :value="fallback" readonly @focus="$event.target.select()">
</template>
<style scoped>
.share { background:var(--base); border:1px solid var(--rule); border-radius:24px; padding:7px 15px; font-size:14px; }
.share:hover { background:var(--wash); }
input { max-width:100%; background:var(--base); }
</style>
