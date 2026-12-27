import { computed } from 'vue'
import { site } from './studio'
import { usePublications } from './usePublications'
import { createSkillTopicLookup } from './utils/authorProfile'
import { focusPortfolioFallback } from './utils/portfolio'
import { names, topicCounts } from './utils/publications'

// 文章栏目和技能链接独立开关，共用一份公开文章，避免按技能逐项请求。
export function useSkills({ showWork = false } = {}) {
  const labels = computed(() => names(site.skills))
  const linkable = computed(() => site.menu.includes('archive') && labels.value.length > 0)
  const publications = usePublications(showWork || linkable.value, { reusePreview: true })
  const topics = computed(() => publications.loading.value || publications.failed.value
    ? [] : topicCounts(publications.posts.value))
  const skills = computed(() => {
    const topicFor = createSkillTopicLookup(linkable.value ? topics.value : [])
    return labels.value.map(name => ({ name, topic: topicFor(name) }))
  })
  function reload(event) {
    // 键盘重试时错误提示会立刻卸载，只在操作当下转交焦点，响应回来后不再抢焦点。
    const button = event?.currentTarget
    if (button && event.detail === 0 && document.activeElement === button) {
      focusPortfolioFallback(button.closest('[role="alert"]')?.parentElement)
    }
    return publications.reload()
  }
  return { ...publications, topics, skills, reload }
}
