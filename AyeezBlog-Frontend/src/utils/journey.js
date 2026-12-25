export const categories = {
  work: '工作经历',
  tech: '技术成长',
  project: '个人作品',
  life: '生活点滴',
}

export function categoryKey(value) {
  return typeof value === 'string' && Object.hasOwn(categories, value) ? value : ''
}

// 日期按自然月展示，不经 Date 解析，以免时区导致月份偏移。
export function journeyYears(entries, filter) {
  const years = new Map()
  for (const item of entries) {
    if (item.published !== true || (filter && item.category !== filter)) continue
    const year = item.date.slice(0, 4)
    if (!years.has(year)) years.set(year, [])
    years.get(year).push(item)
  }
  return [...years]
}

// 公开接口已按月份倒序排列，同月沿用后台的展示顺序。
export function recentJourney(entries) {
  return entries.filter(item => item.published === true && categoryKey(item.category) && item.title && item.date).slice(0, 3)
}
