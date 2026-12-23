<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'

const props = defineProps({ src: { type: String, required: true } })
const image = ref(null)
const visible = ref(false)
let observer

// 只给站内自带封面请求缩略图，不改第三方 URL 或签名参数。
const cardUrl = computed(() => {
  if (!visible.value) return undefined
  const src = props.src
  if (src.startsWith('/api/media/images/')) return src + '?size=card'
  if (!src.includes('/demo-covers/')) return src
  try {
    const url = new URL(src, location.href)
    if (url.origin === location.origin && /^\/demo-covers\/[\w-]+\.png$/.test(url.pathname) && !url.search) {
      url.searchParams.set('size', 'card')
      return url.href
    }
  } catch { /* 无法解析的地址沿用原有图片错误处理 */ }
  return src
})

onMounted(() => {
  if (!('IntersectionObserver' in window)) {
    visible.value = true
    return
  }
  observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return
    visible.value = true
    observer.disconnect()
  }, { rootMargin: '200px 0px' })
  observer.observe(image.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <img ref="image" :src="cardUrl" alt="" loading="lazy" decoding="async">
</template>
