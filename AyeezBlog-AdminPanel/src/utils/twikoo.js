import { fetchTwikooComments, forEachCommentUrl, htmlToText, mapCommentPathToPagePath } from '../../../AyeezBlog-AuthUI/twikoo.mjs'

export { htmlToText, mapCommentPathToPagePath }

let commentsUrl = ''
export function setCommentsUrl(url) {
  commentsUrl = url
}
function getTwikooEnvId() {
  return commentsUrl || import.meta.env.VITE_TWIKOO_URL || ''
}

// 工作台先检查两个相对地址，再检查完整网址，保持历史评论优先顺序。
export function twikooKeysForUrl(rawUrl) {
  const pagePath = mapCommentPathToPagePath(rawUrl)
  const origin = window.location.origin
  const raw = (rawUrl || '').toString()

  const keys = new Set()
  if (raw) keys.add(raw)
  if (pagePath && pagePath !== raw) keys.add(pagePath)
  const rawIsAbs = raw.startsWith('http://') || raw.startsWith('https://')
  const pagePathIsAbs = pagePath && (pagePath.startsWith('http://') || pagePath.startsWith('https://'))
  if (raw && !rawIsAbs) keys.add(`${origin}${raw}`)
  if (pagePath && pagePath !== raw && !pagePathIsAbs) keys.add(`${origin}${pagePath}`)

  return Array.from(keys).filter(Boolean)
}

export async function twikooCommentGet({ url, before }) {
  const envId = getTwikooEnvId()
  if (!envId) return { data: [], count: 0 }
  return fetchTwikooComments(envId, { url, before })
}

// 工作台只查每个地址的第一页顶层评论，每个页面最多保留 3 条。
async function fetchTopCommentsForUrl(rawUrl, disposed, limit = 3) {
  const dedup = new Map()
  for (const url of twikooKeysForUrl(rawUrl)) {
    if (disposed() || dedup.size >= limit) break
    const response = await twikooCommentGet({ url })
    const data = Array.isArray(response?.data) ? response.data : []
    for (const comment of data) {
      if (!comment?.id || dedup.has(comment.id)) continue
      dedup.set(comment.id, {
        id: comment.id,
        nick: comment.nick || '匿名',
        created: comment.created,
        page: mapCommentPathToPagePath(rawUrl),
        text: comment.commentText || comment.text || htmlToText(comment.comment),
      })
    }
  }
  return Array.from(dedup.values()).slice(0, limit)
}

export async function fetchLatestComments(posts, disposed = () => false) {
  const urls = ['/comments', '/link', ...posts.slice(0, 8).map(post => `/posts/${post.id}`)]
  const comments = new Map()
  let failedPages = 0
  await forEachCommentUrl(urls, async url => {
    try {
      const items = await fetchTopCommentsForUrl(url, disposed)
      // 页内保留最先命中的记录，跨页重复 ID 以最后完成的页面为准。
      for (const item of items) comments.set(item.id, item)
    } catch (error) {
      failedPages++
      console.warn('拉取评论失败:', url, error)
    }
  }, disposed)
  const items = Array.from(comments.values())
    .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
    .slice(0, 10)
  return { items, failed: failedPages === urls.length }
}
