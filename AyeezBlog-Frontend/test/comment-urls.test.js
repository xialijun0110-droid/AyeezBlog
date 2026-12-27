import test from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'

test('评论地址覆盖全部公开分页，文章和说说独立去重，单侧不可用时保留其余页面', async t => {
  const requests = []
  let failTalks = false
  const controller = new AbortController()
  t.mock.method(axios, 'create', () => async ({ url, signal }) => {
    assert.equal(signal, controller.signal)
    const { pathname, searchParams } = new URL(url, 'https://blog.test')
    const page = Number(searchParams.get('page'))
    requests.push([pathname, page])
    const posts = pathname === '/api/post/list'
    if (!posts && failTalks) return { data: { code: 500 } }
    const rows = posts ? [{ postId: 7 }, { id: 7 }] : [{ id: page }]
    return { data: { code: 200, data: { rows, total: 2, pageSize: rows.length } } }
  })
  const { loadCommentUrls } = await import('../src/utils/siteComments.js')
  assert.deepEqual(await loadCommentUrls(controller.signal), {
    urls: ['/comments', '/link', '/posts/7', '/talks/1', '/talks/2'], errors: [],
  })
  assert.deepEqual(requests, [['/api/post/list', 1], ['/api/talk/list', 1], ['/api/talk/list', 2]])
  failTalks = true
  assert.deepEqual(await loadCommentUrls(controller.signal), {
    urls: ['/comments', '/link', '/posts/7'], errors: ['说说列表加载失败'],
  })
  controller.abort()
  const count = requests.length
  await assert.rejects(loadCommentUrls(controller.signal), { name: 'AbortError' })
  assert.equal(requests.length, count)
})
