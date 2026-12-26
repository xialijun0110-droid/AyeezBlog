import test from 'node:test'
import assert from 'node:assert/strict'
import { createNavLens } from '../src/utils/navLens.js'

test('导航快速折返保持连续，系统和站内减弱动效设置实时生效', t => {
  const media = { matches: false }
  const matchMedia = t.mock.fn(() => media)
  const frames = new Map()
  let id = 0, now = 0
  t.mock.method(performance, 'now', () => now)
  const env = {
    window: { matchMedia },
    document: { documentElement: { dataset: {} } },
    requestAnimationFrame: fn => { frames.set(++id, fn); return id },
    cancelAnimationFrame: key => frames.delete(key),
  }
  Object.assign(globalThis, env)
  t.after(() => {
    for (const key of Object.keys(env)) delete globalThis[key]
  })
  function tick() {
    now += 1000 / 120
    const callbacks = [...frames.values()]
    frames.clear()
    for (const fn of callbacks) fn(now)
  }
  const el = { style: { setProperty() {} } }
  const lens = createNavLens(el)
  const center = () => parseFloat(el.style.translate) + parseFloat(el.style.width) / 2
  lens.move(50, 52)
  lens.move(370, 72)
  for (let i = 0; i < 7; i++) tick()
  const before = center()
  assert.ok(before > 50 && before < 370)
  lens.move(95, 52)
  assert.equal(center(), before)
  assert.equal(frames.size, 1)
  for (let i = 0; i < 120 && frames.size; i++) tick()
  assert.equal(frames.size, 0)
  assert.equal(center(), 95)
  assert.equal(matchMedia.mock.callCount(), 1)

  lens.move(370, 72)
  media.matches = true
  tick()
  assert.equal(center(), 370)
  assert.equal(frames.size, 0)
  media.matches = false
  document.documentElement.dataset.motion = 'off'
  lens.move(170, 52)
  assert.equal(center(), 170)
  assert.equal(frames.size, 0)
})
