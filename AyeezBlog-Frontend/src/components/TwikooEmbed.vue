<script setup>
import { locale } from '@/i18n/index.js'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { commentLimits as vCommentLimits, getTwikooEnvId, loadTwikoo } from '@/utils/twikoo'

const props = defineProps({ path: { type: String, required: true } })
const envId = getTwikooEnvId()
const host = ref(null)
const loading = ref(false)
const failed = ref(false)
let observer, activeLanguage

async function showComments() {
  observer?.disconnect()
  if (!host.value || loading.value) return
  loading.value = true
  failed.value = false
  try {
    const client = await loadTwikoo()
    if (!host.value) return
    // Twikoo 会替换挂载节点，外层容器留给 Vue 管理，重试时只替换内部节点。
    const el = document.createElement('div')
    host.value.replaceChildren(el)
    activeLanguage = locale.value
    await client.init({ envId, el, path: props.path, lang: activeLanguage })
  } catch (error) {
    if (!host.value) return
    failed.value = true
    console.error('评论加载失败', error)
  } finally {
    loading.value = false
  }
}

// Twikoo 只在初始化时读取语言。已有未提交内容时保留表单，下次打开再应用新语言。
watch([locale, loading], ([language]) => {
  if (!activeLanguage || activeLanguage === language || !host.value || loading.value || failed.value) return
  if ([...host.value.querySelectorAll('input, textarea')].some(field => field.value)) return
  showComments()
})

onMounted(() => {
  if (!envId) return
  if (!window.IntersectionObserver) return showComments()
  // 在评论区接近视口时提前下载；直接跳到评论锚点也会触发。
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) showComments()
  }, { rootMargin: '400px 0px' })
  observer.observe(host.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div>
    <template v-if="!envId">{{ $t('站长暂未开启评论') }}</template>
    <template v-else>
      <div ref="host" v-comment-limits></div>
      <p v-if="loading" role="status">{{ $t('正在加载评论…') }}</p>
      <p v-else-if="failed" role="alert">{{ $t('评论加载失败，') }}<button type="button" @click="showComments">{{ $t('重试') }}</button></p>
    </template>
  </div>
</template>
