const frameMs = 1000 / 60
const retention = 0.9

// 只在鼠标移动时更新追随位置，已经放出的图标由浏览器独立完成动画。
export function createTrailMotion(render) {
  let frame = null, previous, follow, updatedAt
  let x, y, target

  function move(clientX, clientY, element) {
    x = clientX
    y = clientY
    target = element
    frame ??= requestAnimationFrame(tick)
  }

  function tick(now) {
    frame = null
    if (!previous) {
      follow = { x, y }
    } else {
      // 空档内鼠标仍在上一个位置。最后一帧再追向新位置，沿用 60Hz 下每帧追上 10% 的速度。
      const frames = Math.max(0, now - updatedAt) / frameMs
      const idle = 1 - retention ** Math.max(0, frames - 1)
      const step = 1 - retention ** Math.min(1, frames)
      follow.x += (previous.x - follow.x) * idle
      follow.y += (previous.y - follow.y) * idle
      follow.x += (x - follow.x) * step
      follow.y += (y - follow.y) * step
    }
    updatedAt = now
    previous = { x, y }
    render(previous, follow, target)
    target = null
  }

  function reset() {
    if (frame !== null) cancelAnimationFrame(frame)
    frame = previous = follow = target = null
  }

  return { move, reset }
}
