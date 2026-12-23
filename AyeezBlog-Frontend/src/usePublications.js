import { onMounted, ref, shallowRef } from 'vue'
import { fetchAllPosts } from './api'
import { publications } from './utils/publications'

// 同一页面内多个栏目共享正在进行的请求，重新进入后读取最新发布内容。
let pending
export function readPublications() {
  pending ??= fetchAllPosts({ includeTopics: true }).then(publications).finally(() => { pending = null })
  return pending
}

// 文章和项目切换时复用最近一次公开列表，仍在挂载时请求最新数据。
const previewLifetime = 30_000
let preview
let expiryTimer

export function usePublications(enabled = true, { reusePreview = false } = {}) {
  const initial = enabled && reusePreview ? preview : null
  const posts = shallowRef(initial ?? [])
  const loading = ref(enabled && !initial)
  const failed = ref(false)
  async function reload() {
    loading.value = !initial || failed.value
    failed.value = false
    try {
      posts.value = await readPublications()
      if (reusePreview) {
        preview = posts.value
        clearTimeout(expiryTimer)
        expiryTimer = setTimeout(() => { preview = null }, previewLifetime)
      }
    } catch {
      if (reusePreview) preview = null
      failed.value = true
    } finally {
      loading.value = false
    }
  }
  if (enabled) onMounted(reload)
  return { posts, loading, failed, reload }
}
