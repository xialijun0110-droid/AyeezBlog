import { ref, shallowRef } from 'vue'
import { site, readJourney } from './studio'
import { recentJourney } from './utils/journey'

// 只保留最近一次成功的公开摘要。空列表也能还原原先的简介或导航高度。
const previewLifetime = 30_000
let preview

export function useRecentJourney({ reusePreview = false, restoring = false } = {}) {
  const entries = shallowRef([])
  const journeyFailed = ref(false)
  const journeyLoading = ref(false)
  let pending = false

  async function loadJourney() {
    if (!site.menu.includes('about') || site.offline || pending) return
    pending = true
    // 从技能归档返回时，即使阅读超过 30 秒也先还原原页面，随后立即刷新。
    const showPreview = reusePreview && preview && (restoring || Date.now() < preview.expiresAt)
    restoring = false
    if (showPreview) entries.value = preview.entries
    journeyLoading.value = !showPreview
    journeyFailed.value = false
    try {
      const data = await readJourney()
      if (!Array.isArray(data?.entries)) throw new Error('经历列表格式错误')
      entries.value = recentJourney(data.entries)
      if (reusePreview) preview = { entries: entries.value, expiresAt: Date.now() + previewLifetime }
    } catch {
      if (reusePreview) preview = null
      journeyFailed.value = true
    } finally {
      pending = false
      journeyLoading.value = false
    }
  }

  return { entries, journeyFailed, journeyLoading, loadJourney }
}
