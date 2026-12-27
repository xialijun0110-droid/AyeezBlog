// 友链页的历史评论保存在 /link，实际访问页面为 /links。
export function mapCommentPathToPagePath(raw) {
  const path = (raw || '').toString()
  return path === '/link' ? '/links' : path
}

export function htmlToText(html) {
  const text = (html || '').toString()
  if (!text || typeof document === 'undefined') return text
  // 评论来自第三方，只在惰性的模板中解析 HTML，避免触发资源事件。
  const template = document.createElement('template')
  template.innerHTML = text
  return template.content.textContent.trim()
}

export async function fetchTwikooComments(envId, { url, before, signal }) {
  const payload = { event: 'COMMENT_GET', url }
  if (before) payload.before = before
  const response = await fetch(envId, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    let detail = ''
    try {
      detail = await response.text()
    } catch {
      // 无法读取错误正文时仍保留 HTTP 状态码。
    }
    throw new Error(`Twikoo 请求失败：${response.status}${detail ? ` ${detail}` : ''}`)
  }
  return response.json()
}

// 每个页面内按顺序查历史地址，跨页面最多并发 3 个，管理端卸载后停止分派。
export async function forEachCommentUrl(urls, visit, disposed = () => false) {
  let next = 0
  async function worker() {
    while (!disposed() && next < urls.length) await visit(urls[next++])
  }
  await Promise.all(Array.from({ length: Math.min(3, urls.length) }, worker))
}
