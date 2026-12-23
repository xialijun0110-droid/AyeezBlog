// 按行求最长公共子序列。超长稿件只比较共同前后缀，避免阻塞页面。
export function lineDiff(before, after) {
  const a = before.split('\n')
  const b = after.split('\n')
  const out = []
  let start = 0
  let x = a.length
  let y = b.length
  while (start < x && start < y && a[start] === b[start]) start++
  while (x > start && y > start && a[x - 1] === b[y - 1]) { x--; y-- }
  if (start === x && start === y) return []
  const push = (kind, line) => out.push({ kind, line })
  if (start) push('=', '… ' + start + ' 行未变')
  if ((x - start + 1) * (y - start + 1) > 500000) {
    for (const line of a.slice(start, x)) push('-', line)
    for (const line of b.slice(start, y)) push('+', line)
  } else {
    const lengths = Array.from({ length: x - start + 1 }, () => new Uint32Array(y - start + 1))
    for (let i = x - start - 1; i >= 0; i--) {
      for (let j = y - start - 1; j >= 0; j--) {
        lengths[i][j] = a[start + i] === b[start + j] ? lengths[i+1][j+1] + 1 :
          Math.max(lengths[i+1][j], lengths[i][j+1])
      }
    }
    let i = 0
    let j = 0
    while (i + start < x || j + start < y) {
      if (i + start < x && j + start < y && a[i+start] === b[j+start]) {
        push(' ', a[start + i++])
        j++
      } else if (j + start === y || (i + start < x && lengths[i+1][j] >= lengths[i][j+1])) {
        push('-', a[start + i++])
      } else push('+', b[start + j++])
    }
  }
  if (x < a.length) push('=', '… ' + (a.length - x) + ' 行未变')
  return out
}
