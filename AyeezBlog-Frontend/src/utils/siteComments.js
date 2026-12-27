import { fetchTwikooComments, forEachCommentUrl, htmlToText, mapCommentPathToPagePath } from '../../../AyeezBlog-AuthUI/twikoo.mjs'
import { fetchAllPosts, fetchAllTalks } from '../api/index.js'

// 两类公开列表独立读取，任一失败时仍展示其余页面的评论，并提示缺失的范围。
export async function loadCommentUrls(signal) {
  const [posts, talks] = await Promise.allSettled([fetchAllPosts({ signal }), fetchAllTalks({ signal })])
  signal.throwIfAborted()
  const urls = new Set(['/comments', '/link'])
  const errors = []
  if (posts.status === 'fulfilled') {
    for (const post of posts.value) {
      const id = post?.id ?? post?.postId
      if (id || id === 0) urls.add(`/posts/${id}`)
    }
  } else errors.push('文章列表加载失败')
  if (talks.status === 'fulfilled') {
    for (const talk of talks.value) {
      if (talk?.id || talk?.id === 0) urls.add(`/talks/${talk.id}`)
    }
  } else errors.push('说说列表加载失败')
  return { urls: [...urls], errors }
}

// 公开站按原路径、原路径的完整网址、映射路径、映射后的完整网址依次查询。
export function twikooKeysForUrl(rawUrl) {
  const origin = window.location?.origin || ''
  const raw = (rawUrl || '').toString()
  const keys = new Set()
  for (const path of [raw, mapCommentPathToPagePath(raw)]) {
    if (!path) continue
    keys.add(path)
    if (origin && !/^https?:\/\//i.test(path)) keys.add(origin + path)
  }
  return [...keys]
}

function oldestCreated(nodes) {
  let oldest = 0
  function visit(items) {
    for (const node of items) {
      const created = node?.created
      if (typeof created === 'number' || typeof created === 'string') {
        const time = Number(created)
        if (time && (!oldest || time < oldest)) oldest = time
      }
      if (Array.isArray(node?.replies)) visit(node.replies)
    }
  }
  visit(nodes)
  return oldest
}

// 回复也参与游标计算。服务端仍返回 more 但游标不再前进时，保留本页并停止翻页。
async function* commentPages(url, getEnvId, signal) {
  let before
  for (let page = 0; page < 10000; page++) {
    signal?.throwIfAborted()
    const result = await fetchTwikooComments(getEnvId(), { url, before, signal })
    signal?.throwIfAborted()
    const items = Array.isArray(result?.data) ? result.data : []
    yield { items, count: result.count }
    if (!result.more) return
    const next = oldestCreated(items)
    if (!next || (before && next >= before)) return
    before = next
  }
}

function commentTree(nodes, url, seen) {
  const items = []
  for (const node of nodes) {
    if (!node?.id || seen.has(node.id)) continue
    seen.add(node.id)
    const replies = Array.isArray(node.replies) ? commentTree(node.replies, url, seen) : []
    const item = { ...node, url, replies }
    if (!item.commentText) {
      if (typeof item.text === 'string') item.commentText = item.text
      else if (typeof item.comment === 'string') item.commentText = htmlToText(item.comment)
    }
    items.push(item)
  }
  return items
}

async function loadCommentGroup(url, getEnvId, signal) {
  const nodes = []
  let count = 0
  for (const key of twikooKeysForUrl(url)) {
    let keyCount = 0
    for await (const page of commentPages(key, getEnvId, signal)) {
      nodes.push(...page.items)
      if (typeof page.count === 'number') keyCount = page.count
    }
    // 同一页面的历史地址可能包含相同评论，取各地址最后报告总数的最大值。
    if (keyCount > count) count = keyCount
  }
  const seen = new Set()
  const items = commentTree(nodes, url, seen)
  return { url, items, count: count || seen.size }
}

export async function loadSiteComments(urls, getEnvId, onProgress, signal) {
  const groups = new Map()
  await forEachCommentUrl(urls, async url => {
    let failure
    try {
      groups.set(url, await loadCommentGroup(url, getEnvId, signal))
    } catch (error) {
      signal?.throwIfAborted()
      const message = error?.message || '未知错误'
      failure = { url, message }
      groups.set(url, { url, items: [], count: 0, _error: message })
    }
    if (!signal?.aborted) onProgress?.(failure)
  }, () => signal?.aborted)
  signal?.throwIfAborted()
  return groups
}
