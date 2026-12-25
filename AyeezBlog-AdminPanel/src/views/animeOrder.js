import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getAboutAnimeList, reorderAboutAnime } from '@/api'
import { pendingRoute } from '@/router'

// 编辑内容不会修改排序。保留已调整项目的相对顺序，去掉已删除项，新项目仍排在末尾。
function mergeRows(current, rows) {
  const remaining = new Map(rows.map(row => [row.id, row]))
  const ordered = []
  for (const { id } of current) {
    if (remaining.has(id)) ordered.push(remaining.get(id))
    remaining.delete(id)
  }
  return ordered.concat([...remaining.values()])
}

export function useAnimeOrder() {
  const list = ref([])
  const savedIds = ref([])
  const loading = ref(false)
  const loadFailed = ref(false)
  const savingOrder = ref(false)
  const submitting = ref(false)
  // 离开确认之后还要等待会话校验，此时不再接受新的排序操作。
  const busy = computed(() => loading.value || submitting.value || savingOrder.value || !!pendingRoute.value)
  const sortDirty = computed(() => list.value.some((row, index) => row.id !== savedIds.value[index]))
  let disposed = false
  let confirming = false

  async function fetchList(keepOrder = false) {
    if (loading.value || savingOrder.value || disposed) return
    loading.value = true
    loadFailed.value = false
    try {
      const rows = await getAboutAnimeList()
      if (disposed) return
      if (!Array.isArray(rows)) throw new Error('追番列表格式异常')
      list.value = keepOrder && sortDirty.value ? mergeRows(list.value, rows) : rows
      savedIds.value = rows.map(row => row.id)
    } catch (error) {
      if (disposed) return
      loadFailed.value = true
      ElMessage.error(error.message || '加载追番列表失败')
    } finally {
      loading.value = false
    }
  }

  async function confirmDiscard(action) {
    if (savingOrder.value || submitting.value) {
      ElMessage.warning('正在保存，请稍后再试')
      return false
    }
    if (!sortDirty.value) return true
    if (confirming) return false
    confirming = true
    try {
      await ElMessageBox.confirm(`当前排序尚未保存，${action}将丢失本次调整。`, '放弃排序？', {
        type: 'warning', confirmButtonText: '放弃并' + action, cancelButtonText: '继续调整'
      })
      return true
    } catch {
      return false
    } finally {
      confirming = false
    }
  }

  async function onRefreshClick() {
    if (!busy.value && await confirmDiscard('刷新')) await fetchList()
  }

  async function saveOrder() {
    if (busy.value || !sortDirty.value) return
    savingOrder.value = true
    const ids = list.value.map(row => row.id)
    try {
      await reorderAboutAnime({ ids })
      savedIds.value = ids
      ElMessage.success('排序已保存')
    } catch (error) {
      const reason = error.response?.data?.message || error.message
      ElMessage.error('排序保存失败，已保留本次调整。' + (reason || '请重试。'))
    } finally {
      savingOrder.value = false
    }
  }

  function warnOnUnload(event) {
    event.preventDefault()
    event.returnValue = ''
  }
  watch(sortDirty, dirty => {
    if (dirty) window.addEventListener('beforeunload', warnOnUnload)
    else window.removeEventListener('beforeunload', warnOnUnload)
  })
  onMounted(() => fetchList())
  onBeforeRouteLeave(to => to.name === 'Login' || confirmDiscard('离开'))
  onBeforeUnmount(() => {
    disposed = true
    window.removeEventListener('beforeunload', warnOnUnload)
  })
  return { list, loading, loadFailed, busy, sortDirty, submitting, savingOrder, fetchList, onRefreshClick, saveOrder }
}
