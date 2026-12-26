import test from 'node:test'
import assert from 'node:assert/strict'
import { nextTick } from 'vue'
import {
  prepareSmoothScroll, initSmoothScroll, getLenis, destroySmoothScroll, resolveScrollBehaviorWithLenis,
  scrollPageToElement, scrollOptions,
} from '../src/plugins/smoothScroll.js'

// 只模拟浏览器的窗口、布局和帧时钟，保留项目使用的 Lenis 实例和惯性计算。
function page(t, top = 0) {
  const frames = new Map()
  let id = 0
  const root = { className: '', dataset: {}, scrollHeight: 2500, scrollPaddingTop: '74px' }
  const env = {
    Window: class extends EventTarget {},
    HTMLElement: class { nodeType = 1 },
    ResizeObserver: class { observe() {} disconnect() {} },
    document: { documentElement: root },
    getComputedStyle: element => element,
    requestAnimationFrame: fn => { frames.set(++id, fn); return id },
    cancelAnimationFrame: key => frames.delete(key),
  }
  env.window = Object.assign(new env.Window(), {
    innerHeight: 750, innerWidth: 1200, scrollY: top,
    scrollTo({ top }) { this.scrollY = top },
    matchMedia: () => ({ matches: false }),
  })
  Object.assign(globalThis, env)
  t.after(() => {
    destroySmoothScroll()
    for (const key of Object.keys(env)) delete globalThis[key]
  })
  let time = performance.now()
  function frame(ms = 16) {
    time = Math.max(time, performance.now()) + ms
    const callbacks = [...frames.values()]
    frames.clear()
    for (const fn of callbacks) fn(time)
  }
  return { frame, root }
}

function wheel(deltaY, deltaMode = 0, extra = {}) {
  const event = Object.assign(new Event('wheel', { cancelable: true }), {
    deltaX: 0, deltaY, deltaMode, ...extra,
  })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

test('刷新后像素滚动只注册一次被动监听，行滚轮才启用缓动', t => {
  const { root } = page(t, 600)
  const listeners = t.mock.method(window, 'addEventListener')
  prepareSmoothScroll()
  prepareSmoothScroll()
  assert.equal(wheel(18), false)
  assert.equal(wheel(1, 1, { ctrlKey: true }), false)
  assert.equal(getLenis({ create: false }), null)
  const input = listeners.mock.calls.map(c => c.arguments).filter(([type]) => /^(wheel|touch)/.test(type))
  assert.deepEqual(input.map(([type, , options]) => [type, options.passive]), [['wheel', true]])
  assert.equal(root.className, '')
  wheel(1, 1)
  assert.match(root.className, /\blenis\b/)
  assert.equal(wheel(2, 1), true)
})

test('关闭动效时取消待启用的监听，再次开启后可主动请求滚动锁', t => {
  page(t, 600)
  prepareSmoothScroll()
  destroySmoothScroll()
  assert.equal(wheel(1, 1), false)
  assert.equal(getLenis(), null)
  prepareSmoothScroll()
  const scroll = getLenis()
  scroll.stop()
  assert.equal(wheel(10), true)
  assert.equal(getLenis(), scroll)
})

test('浏览器已接管的不可取消滚轮不会叠加一次缓动', t => {
  const { frame } = page(t, 600)
  const scroll = initSmoothScroll()
  window.dispatchEvent(Object.assign(new Event('wheel'), { deltaX: 0, deltaY: 3, deltaMode: 1 }))
  frame()
  assert.equal(scroll.isSmooth, false)
  assert.equal(window.scrollY, 600)
})

test('像素滚动交给浏览器，打断旧动画后不再把页面拉回', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { frame } = page(t, 600)
  const scroll = initSmoothScroll()
  scroll.scrollTo(1200)
  frame()
  assert.equal(scroll.isSmooth, true)
  assert.equal(wheel(-12.5), false)
  assert.equal(scroll.isSmooth, false)
  window.scrollY -= 12.5
  const top = window.scrollY
  window.dispatchEvent(new Event('scroll'))
  frame(250)
  // 模拟浏览器结束滚动，等 Lenis 清空原生滚动速度后再释放窗口。
  t.mock.timers.tick(500)
  assert.equal(scroll.isScrolling, false)
  assert.equal(scroll.targetScroll, top)
  assert.equal(window.scrollY, top)
})

test('行滚轮同向累加，轻微反拨也从当前帧立刻回退，短缓动后停止', t => {
  const { frame } = page(t, 600)
  const scroll = initSmoothScroll()
  assert.equal(wheel(6, 1), true)
  const step = scroll.targetScroll - 600
  assert.ok(step > 0)
  frame()
  wheel(6, 1)
  assert.equal(scroll.targetScroll, 600 + 2 * step)
  frame()
  const before = window.scrollY
  assert.ok(scroll.targetScroll - before > step / 6)
  wheel(-1, 1)
  frame()
  assert.ok(window.scrollY < before)
  frame(210)
  assert.equal(scroll.isSmooth, false)
  assert.equal(window.scrollY, Math.round(before - step / 6))
})

test('原生滚动到边界未派发 scroll 时，下一次滚轮不继承旧目标', t => {
  const { frame } = page(t)
  const scroll = initSmoothScroll()
  wheel(1, 2)
  assert.equal(scroll.targetScroll, window.innerHeight)
  assert.equal(wheel(-10), false)
  frame()
  wheel(1, 1)
  assert.ok(scroll.targetScroll > 0 && scroll.targetScroll < window.innerHeight)
})

test('像素输入仍遵守滚动锁定，缩放手势和嵌套区域不接管外层动画', t => {
  page(t, 600)
  const scroll = initSmoothScroll()
  scroll.scrollTo(1000)
  assert.equal(wheel(1, 0, { ctrlKey: true }), false)
  assert.equal(wheel(1, 0, { lenisStopPropagation: true }), false)
  const inner = new HTMLElement()
  inner.hasAttribute = name => name === 'data-lenis-prevent'
  assert.equal(wheel(10, 0, { composedPath: () => [inner, document.documentElement, window] }), false)
  assert.equal(scroll.isSmooth, true)
  scroll.stop()
  assert.equal(wheel(12), true)
  assert.equal(scroll.isStopped, true)
  scroll.start()
  scroll.scrollTo(1200, { lock: true })
  assert.equal(wheel(-20), true)
  assert.equal(scroll.isLocked, true)
})

test('搜索结果定位使用新高度和滚动边距，不被上一段滚轮惯性拉回', t => {
  const { frame, root } = page(t)
  const scroll = initSmoothScroll()
  scroll.scrollTo(1200, { ...scrollOptions, programmatic: false })
  frame()
  assert.ok(window.scrollY > 0 && window.scrollY < 1200)
  root.scrollHeight = 4200
  const list = new HTMLElement()
  list.scrollMarginTop = '14px'
  list.getBoundingClientRect = () => ({ top: 2400 - window.scrollY })
  scrollPageToElement(list)
  assert.equal(window.scrollY, 2400 - 74 - 14)
  frame()
  assert.equal(window.scrollY, 2400 - 74 - 14)
  assert.equal(scroll.isSmooth, false)
})

test('即时回顶与尚未结束的滚轮目标相同时立即完成', t => {
  const { frame } = page(t, 1200)
  const scroll = initSmoothScroll()
  scroll.scrollTo(0, { ...scrollOptions, programmatic: false })
  frame()
  assert.ok(window.scrollY > 0 && window.scrollY < 1200)
  scroll.scrollTo(0, { immediate: true })
  assert.equal(window.scrollY, 0)
  frame()
  assert.equal(window.scrollY, 0)
})

test('主动定位搜索结果后，上一条路由的待执行恢复不再覆盖位置', async t => {
  const { frame } = page(t)
  initSmoothScroll()
  const pending = resolveScrollBehaviorWithLenis({ top: 1300, left: 0 })
  await nextTick()
  const list = new HTMLElement()
  list.scrollMarginTop = '0px'
  list.getBoundingClientRect = () => ({ top: 500 - window.scrollY })
  scrollPageToElement(list)
  frame()
  assert.equal(await pending, false)
  assert.equal(window.scrollY, 500 - 74)
})

test('滚动已锁定时，搜索定位保留原有锁和位置', t => {
  page(t)
  const scroll = initSmoothScroll()
  scroll.scrollTo(1200, { lock: true })
  assert.equal(scroll.isLocked, true)
  scrollPageToElement(new HTMLElement())
  assert.equal(scroll.isLocked, true)
  assert.equal(window.scrollY, 0)
})

test('减弱动效时搜索沿用原生定位', t => {
  const { root } = page(t)
  root.dataset.motion = 'reduced'
  assert.equal(initSmoothScroll(), null)
  const scrollIntoView = t.mock.fn()
  scrollPageToElement({ scrollIntoView })
  assert.deepEqual(scrollIntoView.mock.calls.map(c => c.arguments), [[{ block: 'start' }]])
})
