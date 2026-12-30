import test from 'node:test'
import assert from 'node:assert/strict'
import { publicRead } from '../src/api/publicRead.js'
import { api } from '../../AyeezBlog-AuthUI/authRequest.js'

test('冷启动时兼容 axios 和 fetch 网关错误，退避后重试', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const times = []
  const request = publicRead(() => {
    times.push(Date.now())
    if (times.length === 1) throw { response: { status: 502 } }
    if (times.length === 2) throw { status: 503 }
    return 'ready'
  })
  t.mock.timers.tick(600)
  await Promise.resolve()
  t.mock.timers.tick(1200)
  assert.equal(await request, 'ready')
  assert.deepEqual(times, [0, 600, 1800])
})

test('网络断连和超时只补试一次，并限制在剩余预算内', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  for (const error of [new TypeError('Failed to fetch'), new DOMException('', 'TimeoutError'), { code: 'ETIMEDOUT' }]) {
    const timeouts = []
    const request = publicRead(timeout => {
      timeouts.push(timeout)
      t.mock.timers.tick(timeout)
      throw error
    })
    t.mock.timers.tick(600)
    await assert.rejects(request, reason => reason === error)
    assert.deepEqual(timeouts, [22000, 7400])
  }
})

test('权限、限流、主动取消和响应格式错误直接交回调用方', async () => {
  for (const error of [{ status: 401 }, { response: { status: 403 } }, { status: 429 },
    new DOMException('', 'AbortError'), new SyntaxError('invalid JSON')]) {
    let attempts = 0
    await assert.rejects(publicRead(() => {
      attempts++
      throw error
    }), reason => reason === error)
    assert.equal(attempts, 1)
  }
})

test('认证接口返回空错误体时保留状态码，网络重试不重放权限错误', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(null, { status: 403 }))
  await assert.rejects(publicRead(() => api('options')), { status: 403 })
  assert.equal(request.mock.callCount(), 1)
})

test('只有明确的 401 才按访客处理，空会话和错误页面不能进入账号中心', async t => {
  const replies = [
    new Response(null, { status: 401 }), Response.json({}), new Response('<html>'), Response.json({}),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  assert.equal(await api('me'), null)
  await assert.rejects(api('me'), /认证服务暂不可用/)
  await assert.rejects(api('me'), SyntaxError)
  await assert.rejects(api('options'), /认证服务暂不可用/)
})
