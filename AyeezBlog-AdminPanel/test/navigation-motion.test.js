import test from 'node:test'
import assert from 'node:assert/strict'
import { afterPageEnter } from '../src/utils/navigation.js'

test('子页挂载后等待外层的实际入场动画，不等待无关动效', async () => {
  const animations = [{ id: 'spinner', finished: new Promise(() => {}) }]
  const page = { getAnimations: () => animations }
  const child = { closest: selector => selector === '.studio-body' ? page : null }
  let entered = false
  const ready = afterPageEnter(child).then(() => { entered = true })
  // 外层指令在子组件 mounted 之后才添加动画。
  let finish
  animations.push({ id: 'studio-fade', finished: new Promise(resolve => { finish = resolve }) })
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(entered, false)
  finish()
  await ready
  assert.equal(entered, true)
})

test('直达、无动效以及快速离开取消动画均可结束等待', async () => {
  await afterPageEnter({ closest: () => null })
  await afterPageEnter({ closest: () => ({ getAnimations: () => [] }) })
  const fade = { id: 'studio-fade', finished: Promise.reject(new DOMException('取消', 'AbortError')) }
  await afterPageEnter({ closest: () => ({ getAnimations: () => [fade] }) })
})
