import { watch } from 'vue'
import { mineTabs } from './library.js'

// 每条「我的技能」历史记录独立记页，只保存分类和页码，不保存搜索词和技能内容。
export function useMineHistory(route, library, history = window.history) {
  function currentEntry() {
    const state = history.state
    if (route.params.section === 'mine' && state?.current === route.fullPath) return state
  }

  // 保存技能后相邻两条记录都可能是 /mine。后退时路径不变，但路由参数对象会更新。
  const navigation = [() => route.fullPath, () => route.params]
  // 先恢复目标记录的所有分类，避免后退时被刚离开的页码覆盖。
  watch(navigation, () => {
    const state = currentEntry()
    if (!state) return
    const tab = state.skillTab ?? (state.createdSkills ? mineTabs[1] : null)
    if (!mineTabs.includes(tab)) return
    library.mineTab = tab
    for (const key of mineTabs) {
      const page = state.skillPages?.[key] ?? (key === tab ? state.skillPage : undefined)
      if (Number.isSafeInteger(page) && page > 0) library.pages[key] = page
    }
  }, { immediate: true })

  const pages = () => Object.fromEntries(mineTabs.map(key => [key, library.pages[key] || 1]))
  watch([...navigation, () => library.mineTab, pages], ([, , tab, skillPages]) => {
    const state = currentEntry()
    if (!state || (state.skillTab === tab && mineTabs.every(key => state.skillPages?.[key] === skillPages[key]))) return
    history.replaceState({ ...state, skillTab: tab, skillPage: skillPages[tab], skillPages }, '')
  }, { immediate: true })
}
