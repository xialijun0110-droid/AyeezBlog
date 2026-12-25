import { ref } from 'vue'
import { skills } from './examples.js'
import { matches } from './library.js'

const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ')

export function useSkillSearches(request) {
  const popular = ref([])
  const terms = new Map()
  let revision = 0
  function show(list) {
    popular.value = list.filter(term => terms.get(normalize(term)) === term).slice(0, 4)
  }

  // 只有公开词表中能命中内置技能的词才允许上报，个人技能和自由输入不参与统计。
  const ready = request('skill-searches').then(data => {
    for (const term of data.terms) {
      if (skills.some(skill => matches(skill, term))) terms.set(normalize(term), term)
    }
    show(data.popular)
  }).catch(() => {
    terms.clear()
    popular.value = []
  })

  async function record(value, personal) {
    if (personal || !value.trim()) return
    await ready
    const term = terms.get(normalize(value))
    if (!term) return
    const current = ++revision
    try {
      const list = await request('skill-searches', { term })
      if (current === revision) show(list)
    } catch {
      // 统计不可用时仍可正常搜索，不在浏览器里自行累加热度。
    }
  }

  return { popular, record }
}
