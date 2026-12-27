import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope } from 'vue'
import { useResumeDialog } from '../src/utils/useResumeDialog.js'

function setup(t, reduced = false) {
  const scope = effectScope()
  t.after(() => scope.stop())
  let visible = false
  let leaveCount = 0
  const timers = new Map()
  const locks = new Set()
  const doc = {
    documentElement: { classList: { add: k => locks.add(k), remove: k => locks.delete(k) } },
    body: {},
  }
  const focusCalls = []
  const opener = { isConnected: true, focus(options) { focusCalls.push(options); doc.activeElement = opener } }
  const field = {}
  const host = {
    document: doc,
    matchMedia: () => ({ matches: reduced }),
    setTimeout(fn, delay) { timers.set(fn, delay); return fn },
    clearTimeout(fn) { timers.delete(fn) },
  }
  const animations = []
  function animate(keyframes, { duration }) {
    const animation = {
      keyframes, duration, currentTime: 50, playState: 'running',
      reverse() { this.reversed = true },
      updatePlaybackRate(rate) { this.rate = rate },
      finish() { this.playState = 'finished'; this.onfinish() },
      cancel() { this.cancelled = true },
    }
    animations.push(animation)
    return animation
  }
  const el = Object.assign(new EventTarget(), { animate, contains: node => node === field })
  const events = []
  const { editorTransition, unlocking } = scope.run(() => useResumeDialog(() => events.push('stop'), host))
  return {
    events, locks, animations, scope, host, doc, opener, field, focusCalls, timers, unlocking,
    get visible() { return visible },
    get leaveCount() { return leaveCount },
    enter() {
      doc.activeElement = opener
      editorTransition.onBeforeEnter(el)
      visible = true
      editorTransition.onEnter(el, () => events.push('opened'))
      doc.activeElement = field
    },
    close() {
      // 模拟 v-show，只有完成回调才能真正隐藏遮罩。
      editorTransition.onLeave(el, () => { visible = false; leaveCount++ })
    },
    cancelLeave: () => editorTransition.onLeaveCancelled(el),
    click: () => el.dispatchEvent(new Event('click', { cancelable: true })),
    hidden: () => editorTransition.onAfterLeave(el),
    flush() { for (const fn of [...timers.keys()]) { timers.delete(fn); fn() } },
  }
}

test('入场中途关闭沿原动画折返，拦截重复操作，退出后才隐藏且不再启动预览', async t => {
  const d = setup(t)
  await d.enter()
  await d.close()
  assert.equal(d.animations.length, 1)
  assert.deepEqual(d.animations[0].keyframes, { opacity: [0, 1] })
  assert.ok(d.animations.every(a => a.reversed))
  assert.equal(d.animations[0].rate, -180 / 120)
  assert.equal(d.click(), false)
  assert.equal(d.visible, true)
  d.animations[0].finish()
  assert.equal(d.doc.activeElement, d.field)
  assert.equal(d.timers.size, 0)
  assert.equal(d.visible, false)
  assert.equal(d.click(), false)
  assert.ok(!d.animations[0].cancelled)
  assert.deepEqual(d.focusCalls, [])
  assert.deepEqual(d.events, ['stop'])
  d.hidden()
  assert.equal(d.unlocking.value, true)
  assert.equal(d.click(), true)
  assert.ok(d.animations[0].cancelled)
  assert.equal(d.doc.activeElement, d.opener)
  assert.deepEqual(d.focusCalls, [{ preventScroll: true }])
  await d.enter()
  assert.equal(d.unlocking.value, false)
  d.flush()
  assert.equal(d.locks.size, 1)
  d.scope.stop()
  assert.equal(d.locks.size, 0)
  assert.ok(d.animations.every(a => a.cancelled))
})

test('退场时尊重新焦点和组件的焦点恢复，原按钮移除后不再尝试聚焦', async t => {
  for (const state of ['outside', 'restored', 'moved', 'removed']) {
    const d = setup(t)
    await d.enter()
    d.animations[0].finish()
    await d.close()
    const other = {}
    if (state === 'outside') d.doc.activeElement = other
    assert.deepEqual(d.animations[1].keyframes, { opacity: [1, 0] })
    d.animations[1].finish()
    assert.equal(d.doc.activeElement, state === 'outside' ? other : d.field)
    d.flush()
    if (state === 'restored') d.doc.activeElement = d.opener
    if (state === 'moved') d.doc.activeElement = other
    if (state === 'removed') d.opener.isConnected = false
    const focused = d.doc.activeElement
    d.hidden()
    assert.equal(d.doc.activeElement, focused)
    assert.deepEqual(d.focusCalls, [])
  }
})

test('首帧之前关闭和减少动态效果时即时结束，不残留滚动锁', async t => {
  for (const reduced of [false, true]) {
    const d = setup(t, reduced)
    await d.enter()
    if (!reduced) d.animations[0].currentTime = 0
    await d.close()
    assert.equal(d.visible, false)
    assert.deepEqual(d.events, reduced ? ['opened', 'stop'] : ['stop'])
    assert.equal(d.doc.activeElement, d.field)
    d.doc.activeElement = d.doc.body
    d.hidden()
    assert.equal(d.unlocking.value, true)
    d.flush()
    assert.equal(d.unlocking.value, false)
    assert.deepEqual(d.focusCalls, [])
    assert.equal(d.locks.size, 0)
  }
})

test('正常入场后退出，切页时清理待执行的收尾任务和输入拦截', async t => {
  const d = setup(t)
  await d.enter()
  d.animations[0].finish()
  await d.close()
  assert.deepEqual(d.events, ['opened', 'stop'])
  const lateFinish = d.animations[1].onfinish
  assert.equal(d.timers.size, 1)
  d.scope.stop()
  assert.equal(d.timers.size, 0)
  lateFinish()
  assert.equal(d.visible, true)
  d.flush()
  assert.equal(d.locks.size, 0)
  assert.deepEqual(d.focusCalls, [])
  assert.equal(d.click(), true)
  assert.ok(d.animations.every(a => a.cancelled))
})

test('完成事件迟到时按退场时长兜底，旧回调不会关闭重开的弹窗或再次转移焦点', async t => {
  const d = setup(t)
  await d.enter()
  d.animations[0].finish()
  await d.close()
  const leaving = d.animations[1]
  const lateFinish = leaving.onfinish
  assert.deepEqual([...d.timers.values()], [Math.ceil(leaving.duration + 1000 / 60)])
  d.flush()
  assert.equal(d.visible, false)
  assert.equal(d.click(), false)
  leaving.playState = 'finished'
  lateFinish()
  assert.equal(d.doc.activeElement, d.field)
  d.doc.activeElement = d.opener
  d.hidden()
  await d.enter()
  lateFinish()
  assert.equal(d.leaveCount, 1)
  assert.equal(d.visible, true)
  assert.equal(d.doc.activeElement, d.field)
  assert.equal(d.locks.size, 1)
  assert.deepEqual(d.focusCalls, [])
})

test('不支持调速时按原进度折返，取消动画后也能清除计时器和滚动锁', async t => {
  const d = setup(t)
  await d.enter()
  const entering = d.animations[0]
  delete entering.updatePlaybackRate
  await d.close()
  assert.ok(entering.reversed)
  assert.deepEqual([...d.timers.values()], [Math.ceil(entering.currentTime + 1000 / 60)])
  entering.oncancel()
  assert.equal(d.timers.size, 0)
  assert.equal(d.visible, false)
  d.hidden()
  d.flush()
  assert.equal(d.locks.size, 0)
})

test('退场中断后不拦截输入，旧的入场、退场回调都不能结束新动画', async t => {
  const d = setup(t)
  await d.enter()
  const entered = d.animations[0].onfinish
  await d.close()
  const left = d.animations[0].onfinish
  entered()
  assert.deepEqual(d.events, ['stop'])
  assert.equal(d.click(), false)
  d.cancelLeave()
  assert.equal(d.timers.size, 0)
  assert.equal(d.click(), true)
  await d.enter()
  left()
  assert.equal(d.visible, true)
  d.animations[1].finish()
  assert.deepEqual(d.events, ['stop', 'opened'])
  assert.equal(d.leaveCount, 0)
})

test('仅支持滚动隔离且滚动条不占宽的桌面浏览器跳过根节点锁定', t => {
  for (const [supports, desktop, gutter, locked] of [
    [true, true, 0, false],
    [true, true, 15, true],
    [true, false, 0, true],
    [false, true, 0, true],
  ]) {
    const d = setup(t)
    d.host.CSS = { supports: () => supports }
    d.host.matchMedia = query => ({ matches: desktop && query.includes('pointer: fine') })
    d.host.innerWidth = 1200
    d.doc.documentElement.clientWidth = 1200 - gutter
    d.enter()
    assert.equal(d.locks.has('resume-editor-open'), locked)
    d.close()
    d.animations[0].finish()
    d.hidden()
    assert.equal(d.unlocking.value, locked)
    assert.equal(d.timers.size, locked ? 1 : 0)
    d.flush()
    assert.equal(d.locks.size, 0)
  }
})
