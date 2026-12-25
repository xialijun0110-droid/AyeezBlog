import { ref, shallowRef } from 'vue'
import { site, readJourney } from './studio'
import { recentJourney } from './utils/journey'

export function useRecentJourney() {
  const entries = shallowRef([])
  const journeyFailed = ref(false)
  const journeyLoading = ref(false)

  async function loadJourney() {
    if (!site.menu.includes('about') || site.offline || journeyLoading.value) return
    journeyLoading.value = true
    journeyFailed.value = false
    try {
      const data = await readJourney()
      if (!Array.isArray(data?.entries)) throw new Error('经历列表格式错误')
      entries.value = recentJourney(data.entries)
    } catch {
      journeyFailed.value = true
    } finally {
      journeyLoading.value = false
    }
  }

  return { entries, journeyFailed, journeyLoading, loadJourney }
}
