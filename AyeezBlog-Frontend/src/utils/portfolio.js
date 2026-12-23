export function skillColumns(value, defaults) {
  const custom = [
    ...new Set(
      (value || '')
        .split(/[,，、\n]/)
        .map((name) => name.trim())
        .filter(Boolean)
    ),
  ]
  const skills = custom.length ? custom : defaults
  const count = Math.min(4, skills.length)
  return Array.from({ length: count }, (_, col) => skills.filter((_, i) => i % count === col))
}

// 前两条固定。留言不足时只展示实际拥有的行，绝不把示例混入真实结果。
export function splitGuestbook(items) {
  const lanes = [[], []]
  items.slice(2).forEach((item, index) => lanes[index % 2].push(item))
  return { featured: items.slice(0, 2), lanes: lanes.filter((row) => row.length) }
}

export function displayDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN')
}
