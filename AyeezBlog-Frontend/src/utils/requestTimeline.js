// 只绘制能从原文逐一配对的请求/响应时间，其他列表保持原样。
export function requestIntervals(lines) {
  const rows = new Map()
  for (const line of lines) {
    const event = /^第\s*(\d{1,9})\s*毫秒[，,]\s*(.+)$/.exec(line)
    if (!event) return []
    const start = /^发出(?:查询)?\s*(.{1,28}?)\s*的请求/.exec(event[2])
    const finish = /^(.{1,28}?)\s*的(?:结果|响应)\s*(?:抵达|到达|返回)/.exec(event[2])
    if (start && !rows.has(start[1])) rows.set(start[1], {label:start[1], start:Number(event[1])})
    else if (finish && rows.has(finish[1]) && !rows.get(finish[1]).end) rows.get(finish[1]).end = Number(event[1])
    else return []
  }
  const pairs = [...rows.values()]
  return pairs.length >= 2 && pairs.every(row => row.end > row.start) ? pairs : []
}

export function timelineBeforeList(tokens, index, escape) {
  const lines = []
  for (const token of tokens.slice(index+1,index+52)) {
    if (token.type==='bullet_list_close') break
    if (token.type==='inline') lines.push(token.content)
  }
  if (lines.length < 4 || lines.length > 10) return ''
  const rows = requestIntervals(lines)
  if (!rows.length) return ''
  const max = Math.max(...rows.map(row => row.end))
  return '<figure class="request-timing" aria-hidden="true">' + rows.map(row =>
    '<div><span>请求 ' + escape(row.label) + '</span><b><i style="left:' + row.start/max*100 +
    '%;width:' + (row.end-row.start)/max*100 + '%"></i></b><span>' + row.end + ' ms</span></div>'
  ).join('') + '</figure>'
}
