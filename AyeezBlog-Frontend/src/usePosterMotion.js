import { onBeforeUnmount } from 'vue'
import { motionEnabled } from './utils/motion.js'
import { createTrailMotion } from './utils/trailMotion.js'

// 用固定的卡片或海报计算坐标，避免插画移动后反过来改变跟随位置。
export function usePosterMotion() {
  const pointer = createTrailMotion(({ x, y }, _, poster) => {
    if (!motionEnabled()) return
    const rect = poster.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    poster.style.setProperty('--tool-x', (x - rect.left) / rect.width - .5)
    poster.style.setProperty('--tool-y', (y - rect.top) / rect.height - .5)
  })
  function rest({ currentTarget }) {
    pointer.reset()
    currentTarget.style.removeProperty('--tool-x')
    currentTarget.style.removeProperty('--tool-y')
  }
  onBeforeUnmount(pointer.reset)
  return {
    pointermove(event) {
      if (event.pointerType === 'mouse') pointer.move(event.clientX, event.clientY, event.currentTarget)
    },
    pointerleave: rest,
    pointercancel: rest,
  }
}
