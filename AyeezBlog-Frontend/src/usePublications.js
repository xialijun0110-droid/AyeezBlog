import { onMounted, ref, shallowRef } from 'vue'
import { fetchAllPosts } from './api'
import { publications } from './utils/publications'

// 同一页面内多个栏目共享正在进行的请求，重新进入后读取最新发布内容。
let pending
export function readPublications() {
  pending ??= fetchAllPosts({ includeTopics: true }).then(publications).finally(() => { pending = null })
  return pending
}

export function usePublications(enabled = true) {
  const posts = shallowRef([])
  const loading = ref(enabled)
  const failed = ref(false)
  async function reload() {
    loading.value = true
    failed.value = false
    try {
      posts.value = await readPublications()
    } catch {
      failed.value = true
    } finally {
      loading.value = false
    }
  }
  if (enabled) onMounted(reload)
  return { posts, loading, failed, reload }
}
