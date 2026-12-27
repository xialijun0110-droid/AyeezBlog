import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSiteComments, twikooKeysForUrl } from '../src/utils/siteComments.js'

const origin = 'https://blog.test'
const env = () => 'https://comments.test'

test.beforeEach(t => {
  globalThis.window = { location: { origin } }
  t.after(() => { delete globalThis.window })
})

test('前台友链先查历史路径及完整网址，已含协议的地址不重复拼接', () => {
  assert.deepEqual(twikooKeysForUrl('/link'), ['/link', origin + '/link', '/links', origin + '/links'])
  assert.deepEqual(twikooKeysForUrl('HTTPS://blog.test/a'), ['HTTPS://blog.test/a'])
})

test('按回复时间翻页，游标停滞时保留本页，跨历史地址按首次出现的 ID 去重', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    const query = JSON.parse(body)
    calls.push(query)
    if (query.before) return Response.json({ data: [{ id: 'b', created: 20 }], more: true, count: 4 })
    if (query.url === '/posts/1') return Response.json({
      data: [{ id: 'a', text: '首条', created: 50, replies: [{ id: 'r', created: '20', comment: '回复' }] }],
      more: true, count: 9,
    })
    return Response.json({ data: [{ id: 'a' }, { id: 'r' }, { id: 'c' }], count: 5 })
  })
  const groups = await loadSiteComments(['/posts/1'], env)
  assert.deepEqual(calls, [
    { event: 'COMMENT_GET', url: '/posts/1' },
    { event: 'COMMENT_GET', url: '/posts/1', before: 20 },
    { event: 'COMMENT_GET', url: origin + '/posts/1' },
  ])
  const group = groups.get('/posts/1')
  assert.equal(group.count, 5)
  assert.deepEqual(group.items.map(item => item.id), ['a', 'b', 'c'])
  assert.equal(group.items[0].commentText, '首条')
  assert.equal(group.items[0].replies[0].commentText, '回复')
  assert.equal(group.items[0].replies[0].url, '/posts/1')
})

test('缺少有效游标时停止翻页，未报告总数时统计去重后的完整回复树', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    data: [{ id: 1, created: 0, replies: [{ id: 2, created: '无时间' }] }, { id: 2 }, {}], more: true,
  }))
  const groups = await loadSiteComments(['/comments'], env)
  assert.equal(fetch.mock.callCount(), 2)
  assert.equal(groups.get('/comments').count, 2)
})

test('全站聚合最多并发三个页面，失败页仍报告进度并保留其他结果', async t => {
  const urls = ['/comments', '/posts/1', '/posts/2', '/posts/3']
  let active = 0, peak = 0
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    peak = Math.max(peak, ++active)
    await new Promise(resolve => setImmediate(resolve))
    active--
    if (JSON.parse(body).url === '/posts/2') return new Response('稍后重试', { status: 503 })
    return Response.json({ data: [{ id: 1 }] })
  })
  const progress = []
  const groups = await loadSiteComments(urls, env, failure => progress.push(failure))
  assert.equal(peak, 3)
  assert.equal(progress.length, urls.length)
  assert.deepEqual(progress.filter(Boolean), [{ url: '/posts/2', message: 'Twikoo 请求失败：503 稍后重试' }])
  assert.equal(groups.size, urls.length)
  assert.equal(groups.get('/posts/2')._error, progress.find(Boolean).message)
  assert.equal(groups.get('/posts/3').count, 1)
})

test('离开留言板时中断在途请求，停止分页、历史地址和后续页面，取消不算加载失败', async t => {
  const controller = new AbortController()
  const calls = [], progress = []
  t.mock.method(globalThis, 'fetch', async (_, { body, signal }) => {
    assert.equal(signal, controller.signal)
    calls.push(JSON.parse(body).url)
    if (calls.length === 3) controller.abort()
    // 即使传输层已经收到下一页游标，也不能再派发请求。
    return Response.json({ data: [{ id: 'c', created: 50 }], more: true })
  })
  const urls = ['/link', '/talks/1', '/posts/2', '/posts/3']
  await assert.rejects(loadSiteComments(urls, env, value => progress.push(value), controller.signal), { name: 'AbortError' })
  assert.deepEqual(calls, urls.slice(0, 3))
  assert.deepEqual(progress, [])
})
