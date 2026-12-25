import { motionEnabled } from './motion.js'

// 临界阻尼的解析解。按实际帧间隔推进，换目标时沿用当前速度。
function advance(axis, target, dt) {
  const frequency = 28
  const decay = Math.exp(-frequency * dt)
  const delta = axis.value - target
  const step = (axis.speed + frequency * delta) * dt
  axis.value = target + (delta + step) * decay
  axis.speed = (axis.speed - frequency * step) * decay
  return Math.abs(axis.value - target) < .08 && Math.abs(axis.speed) < 2
}

export function createNavLens(el) {
  const baseWidth = 56
  el.style.width = baseWidth + 'px'
  const center = { value: 0, speed: 0 }
  const width = { value: 0, speed: 0 }
  let target, frame, lastTime

  function paint() {
    // 速度越快越扁长，约束形变量，跨越整个菜单时也不会盖住多项。
    const flow = Math.tanh(center.speed / 850)
    const stretch = Math.abs(flow)
    const scaleX = width.value / baseWidth * (1 + .42 * stretch)
    el.style.translate = `${center.value - baseWidth / 2}px -50%`
    el.style.transform = `scale(${scaleX},${1 - .11 * stretch})`
    el.style.setProperty('--glint', `${-flow * 32}%`)
  }

  function settle() {
    cancelAnimationFrame(frame)
    frame = null
    center.value = target.center
    width.value = target.width
    center.speed = width.speed = 0
    paint()
  }

  function tick(time) {
    const dt = Math.max(0, time - lastTime) / 1000
    lastTime = time
    const arrived = advance(center, target.center, dt)
    const sized = advance(width, target.width, dt)
    if ((arrived && sized) || !motionEnabled()) return settle()
    paint()
    frame = requestAnimationFrame(tick)
  }

  function move(x, size, instant = false) {
    const initial = !target
    target = { center: x, width: size }
    el.hidden = false
    if (initial || instant || !motionEnabled()) return settle()
    if (!frame && (center.value !== x || width.value !== size)) {
      lastTime = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function hide() {
    cancelAnimationFrame(frame)
    frame = target = null
    el.hidden = true
  }

  return { move, hide }
}
