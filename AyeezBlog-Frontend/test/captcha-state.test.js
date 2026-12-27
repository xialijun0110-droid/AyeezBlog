import test from 'node:test'
import assert from 'node:assert/strict'
import { reactive, toRefs } from 'vue'
import { createCaptchaState } from '../../AyeezBlog-AuthUI/captchaState.mjs'

test('前台换图清空输入并保留旧图，只允许一个请求完成换图', () => {
  const captcha = reactive(createCaptchaState())
  const { challenge, answer, refreshing } = toRefs(captcha)
  captcha.beginRefresh()
  captcha.finishRefresh({ id: 'first', image: 'a' })
  answer.value = '0123'
  assert.equal(captcha.beginRefresh({ keepImage: true }), true)
  assert.equal(refreshing.value, true)
  assert.equal(answer.value, '')
  assert.equal(challenge.value.id, 'first')
  assert.equal(captcha.beginRefresh(), false)
  captcha.finishRefresh({ id: 'second', image: 'b' })
  assert.equal(refreshing.value, false)
  assert.deepEqual(challenge.value, { id: 'second', image: 'b' })
  captcha.beginRefresh({ keepImage: true })
  captcha.finishRefresh(null)
  assert.equal(challenge.value, null)
})

test('后台刷新时立即移除旧图，失败后可重试，前后台状态相互独立', () => {
  const admin = createCaptchaState()
  const account = createCaptchaState()
  admin.beginRefresh()
  admin.finishRefresh({ id: 'first' })
  admin.beginRefresh()
  assert.equal(admin.challenge, null)
  admin.finishRefresh()
  assert.equal(admin.beginRefresh(), true)
  admin.lock(60)
  assert.equal(account.beginRefresh(), true)
  assert.equal(account.cooldown, 0)
})

test('限流后请求收尾不解除冷却，按实际截止时间计算，只触发一次到期刷新', t => {
  let now = 10000
  t.mock.method(Date, 'now', () => now)
  const captcha = reactive(createCaptchaState())
  const { retryLabel, cooldown } = toRefs(captcha)
  captcha.beginRefresh()
  captcha.lock(61)
  captcha.finishRefresh()
  assert.equal(captcha.beginRefresh(), false)
  assert.equal(retryLabel.value, '1:01')
  now += 1500
  assert.equal(captcha.tick(), false)
  assert.equal(cooldown.value, 60)
  now += 60000
  assert.equal(captcha.tick(), true)
  assert.equal(captcha.tick(), false)
  assert.equal(cooldown.value, 0)
  assert.equal(captcha.beginRefresh(), true)
})

test('二次验证往返保留冷却，切换登录和注册会重查锁定', t => {
  let now = 10000
  t.mock.method(Date, 'now', () => now)
  const captcha = createCaptchaState()
  captcha.lock(120)
  const until = captcha.retryAt
  captcha.clear()
  now += 30000
  assert.equal(captcha.tick(), false)
  captcha.clear()
  assert.equal(captcha.retryAt, until)
  assert.equal(captcha.cooldown, 90)
  assert.equal(captcha.beginRefresh(), false)
  captcha.reset()
  assert.equal(captcha.beginRefresh(), true)
})

test('通行密钥进入二次验证后可立即返回，旧图和旧请求收尾不影响新请求', () => {
  const captcha = reactive(createCaptchaState())
  captcha.beginRefresh()
  captcha.finishRefresh({ id: 'first' })
  captcha.beginRefresh({ keepImage: true })
  const old = captcha.refreshId
  assert.equal(captcha.isCurrent(old), true)
  captcha.clear()
  assert.equal(captcha.refreshing, false)
  assert.equal(captcha.challenge, null)
  assert.equal(captcha.isCurrent(old), false)
  assert.equal(captcha.beginRefresh(), true)
  const current = captcha.refreshId
  assert.equal(captcha.isCurrent(old), false)
  captcha.finishRefresh({ id: 'late' }, old)
  assert.equal(captcha.refreshing, true)
  assert.equal(captcha.challenge, null)
  captcha.finishRefresh({ id: 'new' }, current)
  captcha.finishRefresh(null, old)
  assert.equal(captcha.refreshing, false)
  assert.equal(captcha.challenge.id, 'new')
})
