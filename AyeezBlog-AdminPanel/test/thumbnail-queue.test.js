import test from 'node:test'
import assert from 'node:assert/strict'
import { createThumbnailQueue } from '../src/utils/thumbnailQueue.js'

// 手动推进浏览器调度，避免测试受机器负载影响。
function callbacks() {
  const pending = new Set()
  return {
    add(fn) { pending.add(fn); return fn },
    cancel(fn) { pending.delete(fn) },
    run(arg) {
      const current = [...pending]
      pending.clear()
      for (const fn of current) fn(arg)
    },
  }
}

function setup(useIdle = true) {
  let time = 0
  const frames = callbacks(), idle = callbacks(), timers = callbacks()
  const queue = createThumbnailQueue({
    performance: { now: () => time },
    requestAnimationFrame: frames.add, cancelAnimationFrame: frames.cancel,
    requestIdleCallback: useIdle ? idle.add : undefined, cancelIdleCallback: idle.cancel,
    setTimeout: timers.add, clearTimeout: timers.cancel,
  })
  return {
    queue, frames, idle,
    advance(ms) { time += ms; timers.run() },
    tick(deadline) { frames.run(); idle.run(deadline) },
  }
}

test('开关动画中暂停待绘任务，恢复后逐帧绘制，滚出视口的任务不再执行', () => {
  const { queue, frames, idle, tick } = setup()
  const drawn = []
  queue.enqueue(() => drawn.push(1))
  const cancel = queue.enqueue(() => drawn.push(2))
  queue.enqueue(() => drawn.push(3))
  tick()
  queue.resume()
  frames.run()
  queue.pause()
  idle.run()
  assert.deepEqual(drawn, [])
  cancel()
  queue.resume()
  tick()
  assert.deepEqual(drawn, [1])
  tick()
  assert.deepEqual(drawn, [1, 3])
})

test('输入打断补画，关闭弹窗后过期的定时任务不能重启队列', () => {
  const { queue, advance, tick } = setup(false)
  let count = 0
  queue.resume()
  queue.enqueue(() => count++)
  queue.yieldToInput()
  tick()
  assert.equal(count, 0)
  advance(180)
  tick()
  assert.equal(count, 1)
  queue.enqueue(() => count++)
  queue.yieldToInput()
  queue.pause()
  advance(180)
  tick()
  assert.equal(count, 1)
  queue.resume()
  tick()
  assert.equal(count, 2)
})

test('刷新或输入发生时即使队列为空、尚未恢复，后入队的缩略图也会让步', () => {
  const { queue, advance, tick } = setup()
  let count = 0
  queue.yieldToInput()
  queue.resume()
  advance(100)
  queue.enqueue(() => count++)
  tick()
  assert.equal(count, 0)
  queue.yieldToInput()
  queue.pause()
  advance(80)
  queue.resume()
  tick()
  assert.equal(count, 0)
  advance(100)
  tick()
  assert.equal(count, 1)
})

test('空闲预算不足时让出当前帧，达到截止时间逐张补齐，各张独立计时', () => {
  const { queue, advance, tick } = setup()
  const busy = { didTimeout: false, timeRemaining: () => 0 }
  const drawn = []
  queue.resume()
  for (const i of [1, 2, 3]) queue.enqueue(() => drawn.push(i))
  tick(busy)
  advance(160)
  tick(busy)
  assert.deepEqual(drawn, [])
  advance(90)
  tick(busy)
  tick(busy)
  assert.deepEqual(drawn, [1])
  tick({ didTimeout: true, timeRemaining: () => 0 })
  assert.deepEqual(drawn, [1, 2])
  tick({ didTimeout: false, timeRemaining: () => 8 })
  assert.deepEqual(drawn, [1, 2, 3])
})

test('刷新后帧回调迟到时先让步，恢复流畅或达到截止时间后继续补图', () => {
  for (const useIdle of [true, false]) {
    const { queue, advance, tick } = setup(useIdle)
    const available = { didTimeout: false, timeRemaining: () => 12 }
    const drawn = []
    queue.resume()
    for (const i of [1, 2]) queue.enqueue(() => drawn.push(i))
    advance(55)
    tick(available)
    assert.deepEqual(drawn, [])
    advance(16)
    tick(available)
    assert.deepEqual(drawn, [1])
    for (let i = 0; i < 4; i++) {
      advance(50)
      tick(available)
      assert.deepEqual(drawn, [1])
    }
    advance(50)
    tick(available)
    assert.deepEqual(drawn, [1, 2])
  }
})
