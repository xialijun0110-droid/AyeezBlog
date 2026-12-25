<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { commentLimits as vCommentLimits, getTwikooEnvId, loadTwikoo } from '@/utils/twikoo'

const props = defineProps({ path: { type: String, required: true } })
const envId = getTwikooEnvId()
const host = ref(null)
const loading = ref(false)
const failed = ref(false)
let observer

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
    await client.init({ envId, el, path: props.path })
  } catch (error) {
    if (!host.value) return
    failed.value = true
    console.error('评论加载失败', error)
  } finally {
    loading.value = false
  }
}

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
    <template v-if="!envId">站长暂未开启评论</template>
    <template v-else>
      <div ref="host" v-comment-limits></div>
      <p v-if="loading" role="status">正在加载评论…</p>
      <p v-else-if="failed" role="alert">评论加载失败，<button type="button" @click="showComments">重试</button></p>
    </template>
  </div>
</template>
