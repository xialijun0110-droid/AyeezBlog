// 分类路径和标签来自后台。兼容 Markdown 里的数组、单个名称和逗号分隔的写法。
export function names(value) {
  const parts = Array.isArray(value) ? value : String(value || '').split(/[,，、\n]/)
  return [...new Set(parts.map(item => String(item).trim()).filter(Boolean))]
}

export function publications(rows) {
  return rows.filter(row => !row.editing).map(row => ({
    ...row,
    topics: [...new Set([...names(row.category), ...names(row.tags)])],
    date: row.updateTime || row.createTime,
  })).sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
}

export function topicCounts(posts) {
  const counts = new Map()
  for (const post of posts) {
    for (const name of post.topics) counts.set(name, (counts.get(name) || 0) + 1)
  }
  return Array.from(counts, ([name, count]) => ({ name, count })).sort((a,b) => b.count - a.count)
}

export function searchPreview(snippet, query) {
  const text = String(snippet || '').replace(/^---\s*\n[\s\S]*?\n---\s*/, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^`{3}[^\n]*|^#+\s+|^\s*\|[\s\-:|]+\|\s*$/gm, ' ')
    .replace(/<[^>]+>|\*\*|`/g, '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim()
  const start = Math.max(0, text.toLowerCase().indexOf(query.toLowerCase()) - 45)
  return (start ? '…' : '') + text.slice(start, start + 170) + (text.length > start + 170 ? '…' : '')
}

// 仅处理文件管理生成的站内地址，保留外链和带签名参数的原始地址。
export function mediaCardUrl(src) {
  return /^\/api\/media\/images\/[\w-]+$/.test(src) ? src + '?size=card' : src
}

// 只预解码已由浏览器懒加载完成的本地卡片，不改变请求距离或重复下载原图。
export function decodeLocalCard(img) {
  if (!img.decode || navigator.connection?.saveData) return
  const src = img.getAttribute('src')
  if (!/^\/api\/media\/images\/[\w-]+\?size=card$/.test(src)) return
  img.decode().catch(error => {
    // 快速切换筛选时旧图可能已被替换。预解码失败仍由 img 原生显示和 error 兜底。
    if (img.isConnected && img.getAttribute('src') === src) console.warn('封面预解码失败', error)
  })
}

export function coverAlbum(posts) {
  const photos = posts.filter(p => p.cover).map(p => ({
    id: p.id, postId: p.id, caption: p.title, imageUrl: p.cover,
  }))
  return {
    id: 'covers', title: '文章封面', description: photos.length + ' 张封面 · 点击标题阅读原文',
    coverImages: photos.slice(0,3).map(photo => photo.imageUrl), photos,
  }
}
