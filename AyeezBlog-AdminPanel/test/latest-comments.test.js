import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchLatestComments, setCommentsUrl, twikooKeysForUrl } from '../src/utils/twikoo.js'

const origin = 'https://admin.test'
const posts = Array.from({ length: 12 }, (_, id) => ({ id }))

test.beforeEach(t => {
  globalThis.window = { location: { origin } }
  setCommentsUrl('https://comments.test')
  t.after(() => { delete globalThis.window; setCommentsUrl('') })
})

test('工作台优先查相对路径，沿用对小写 http 和 https 前缀的判断', () => {
  assert.deepEqual(twikooKeysForUrl('/link'), ['/link', '/links', origin + '/link', origin + '/links'])
  assert.deepEqual(twikooKeysForUrl('https://blog.test'), ['https://blog.test'])
  assert.deepEqual(twikooKeysForUrl('HTTPS://blog.test'), ['HTTPS://blog.test', origin + 'HTTPS://blog.test'])
})

test('工作台只查首屏顶层评论，单页去重后最多三条，友链指向实际页面', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    const query = JSON.parse(body)
    requests.push(query)
    if (query.url === '/link') return Response.json({
      more: true, data: [{ id: 1, created: 3, text: '原评论', replies: [{ id: 9, created: 100 }] }],
    })
    if (query.url === '/links') return Response.json({
      data: [{ id: 1, text: '重复' }, { id: 2, created: 2 }, { id: 3, created: 1 }, { id: 4, created: 99 }],
    })
    return Response.json({ data: [] })
  })
  const { items, failed } = await fetchLatestComments([])
  assert.equal(failed, false)
  assert.deepEqual(items.map(item => item.id), [1, 2, 3])
  assert.deepEqual(items[0], { id: 1, nick: '匿名', created: 3, page: '/links', text: '原评论' })
  assert.equal(requests.length, 4)
  assert.ok(requests.every(query => query.event === 'COMMENT_GET' && !('before' in query)))
})

test('只取最近八篇文章、留言和友链，按时间倒序最多展示十条', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    const { url } = JSON.parse(body)
    const index = calls.push(url)
    const data = [1, 2, 3].map(n => ({ id: url + n, created: index * 10 + n }))
    return Response.json({ data })
  })
  const { items } = await fetchLatestComments(posts)
  assert.deepEqual(calls, ['/comments', '/link', ...posts.slice(0, 8).map(post => '/posts/' + post.id)])
  assert.deepEqual(items.map(item => item.created), [103, 102, 101, 93, 92, 91, 83, 82, 81, 73])
})

test('部分失败保留成功结果，全部失败才显示错误', async t => {
  const warn = t.mock.method(console, 'warn', () => {})
  let allFail = false
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    if (allFail || JSON.parse(body).url === '/link') return new Response('', { status: 503 })
    return Response.json({ data: [{ id: 1 }] })
  })
  const partial = await fetchLatestComments([])
  assert.equal(partial.failed, false)
  assert.equal(partial.items.length, 1)
  allFail = true
  assert.deepEqual(await fetchLatestComments([]), { items: [], failed: true })
  assert.equal(warn.mock.callCount(), 3)
})

test('卸载后不再请求后续文章和备用地址', async t => {
  let disposed = false
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    await new Promise(resolve => setImmediate(resolve))
    disposed = true
    return Response.json({ data: [] })
  })
  await fetchLatestComments(posts, () => disposed)
  assert.equal(fetch.mock.callCount(), 3)
})
