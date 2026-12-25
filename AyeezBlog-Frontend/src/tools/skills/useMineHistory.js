import { watch } from 'vue'
import { mineTabs } from './library.js'

// 每条「我的技能」历史记录独立记页，只保存分类和页码，不保存搜索词和技能内容。
export function useMineHistory(route, library, history = window.history) {
  function currentEntry() {
    const state = history.state
    if (route.params.section === 'mine' && state?.current === route.fullPath) return state
  }

  // 先恢复目标记录，避免后退时被刚离开的分类覆盖。兼容原来只记住「我创建的」的记录。
  watch(() => route.fullPath, () => {
    const state = currentEntry()
    if (!state) return
    const tab = state.skillTab ?? (state.createdSkills ? mineTabs[1] : null)
    if (!mineTabs.includes(tab)) return
    library.mineTab = tab
    if (Number.isSafeInteger(state.skillPage) && state.skillPage > 0) library.pages[tab] = state.skillPage
  }, { immediate: true })

  watch([() => route.fullPath, () => library.mineTab, () => library.pages[library.mineTab] || 1], ([, tab, page]) => {
    const state = currentEntry()
    if (!state || (state.skillTab === tab && state.skillPage === page)) return
    history.replaceState({ ...state, skillTab: tab, skillPage: page }, '')
  }, { immediate: true })
}
