// 章节序号始终使用编排顺序，切换倒序只改变列表显示。
export function columnReading(chapters, progress) {
  const byId = new Map(progress.map(row => [row.id, row]))
  const rows = chapters.map((post, index) => {
    const item = byId.get(post.id)
    return { ...post, number: index + 1, visited: item?.visited || 0, done: item?.progress === 100 }
  })
  const last = rows.reduce((current, row) => row.visited > (current?.visited || 0) ? row : current, null)
  const next = last && !last.done ? last : rows.find(row => !row.done)
  return {
    rows, last, next: next || rows[0],
    minutes: rows.reduce((sum,row) => sum + row.minutes, 0),
    count: rows.filter(row => row.done).length,
  }
}
