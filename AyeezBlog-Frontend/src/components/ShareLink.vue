<script setup>
import { ref, onBeforeUnmount } from 'vue'
import Icon from './ReadingIcon.vue'
const props = defineProps({ path: String })
const copied = ref(false)
const fallback = ref('')
let timer
let request = 0
async function copy() {
  const current = ++request
  const url = new URL(props.path || location.pathname + location.search, location.origin).href
  try {
    await navigator.clipboard.writeText(url)
    if (request !== current) return
    fallback.value = ''
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, 2200)
  } catch {
    if (request !== current) return
    copied.value = false
    fallback.value = url
  }
}
onBeforeUnmount(() => {
  request++
  clearTimeout(timer)
})
</script>
<template>
  <button class="share" :class="{ copied }" type="button" aria-live="polite" @click="copy">
    <Icon v-if="copied" name="check" />{{ copied ? $t('已复制') : $t('复制链接') }}
  </button>
  <input v-if="fallback" :aria-label="$t('手动复制链接')" :value="fallback" readonly @focus="$event.target.select()">
</template>
<style scoped>
.share {
  display:inline-flex; align-items:center; justify-content:center; min-width:calc(4em + 32px);
  background:var(--base); border:1px solid var(--rule); border-radius:24px; padding:7px 15px; font-size:14px;
}
.share:hover { background:var(--wash); }
.share.copied { background:var(--tint); border-color:var(--spot); }
.share svg { width:1em; height:1em; }
input { max-width:100%; background:var(--base); }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .share {
    transition: background-color .16s, border-color .16s;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .share svg {
    animation: copied .24s var(--motion-pop, ease-out);
  }
}
@keyframes copied {
  from { opacity:0; transform:scale(.6) rotate(-18deg); }
}
</style>
