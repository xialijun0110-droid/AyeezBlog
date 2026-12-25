import { inject, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { readPageState, savePageState } from '@/utils/navigation'

// 分类、标签进入同一个文章编辑器。返回时重新读取列表和文章，只恢复原来的筛选与弹窗。
export function useTaxonomy(label, getList, getPosts) {
  const route = useRoute()
  const saved = readPageState()
  const keyword = ref(saved.keyword || '')
  const tableData = shallowRef([])
  const loading = ref(true)
  const failed = ref(false)
  const group = shallowRef(null)
  const postList = shallowRef([])
  const postLoading = ref(false)
  const postError = ref(false)
  let appliedKeyword = saved.appliedKeyword || ''
  let revision = 0
  const requests = new Map()

  async function load(term, restoreId) {
    const current = ++revision
    loading.value = true
    failed.value = false
    try {
      const data = await getList({ keyword: term || undefined })
      if (current !== revision) return
      if (!Array.isArray(data)) throw new Error('列表数据格式错误')
      appliedKeyword = term
      requests.clear()
      tableData.value = data
      const row = data.find(item => item.id === restoreId)
      if (row) showPosts(row)
      return data.length
    } catch {
      if (current !== revision) return
      failed.value = true
      ElMessage.error('获取' + label + '列表失败')
    } finally {
      if (current === revision) loading.value = false
    }
  }

  // 目录与弹窗共用同一次读取，刷新列表后重新获取，失败可以重试。
  function postsFor(row) {
    if (!requests.has(row.id)) {
      const task = getPosts({ id: row.id }).then(rows => {
        if (!Array.isArray(rows)) throw new Error('文章数据格式错误')
        return rows
      }).catch(error => {
        if (requests.get(row.id) === task) requests.delete(row.id)
        throw error
      })
      requests.set(row.id, task)
    }
    return requests.get(row.id)
  }
  async function showPosts(row) {
    group.value = row
    postLoading.value = true
    postError.value = false
    try {
      const posts = await postsFor(row)
      if (group.value === row) postList.value = posts
    } catch {
      if (group.value === row) postError.value = true
    } finally {
      if (group.value === row) postLoading.value = false
    }
  }

  function closePosts() {
    group.value = null
    // 关闭已恢复的弹窗后再后退/前进，不应再次打开旧分组。
    if (readPageState().groupId != null) savePageState(route, { groupId: undefined })
  }
  onMounted(() => load(appliedKeyword, saved.groupId))
  onBeforeRouteLeave((to, from) => {
    savePageState(from, { keyword: keyword.value, appliedKeyword, groupId: group.value?.id })
  })
  onBeforeUnmount(() => { revision++ })
  return {
    isMobile: inject('isMobile', false),
    keyword, tableData, loading, failed, group, postList, postLoading, postError,
    fetchList: () => load(keyword.value), showPosts, closePosts, postsFor,
  }
}
