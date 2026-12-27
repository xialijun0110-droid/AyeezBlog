import { watch } from 'vue'
import { scrollPageTo } from './plugins/smoothScroll.js'
import { isPortfolioItemVisible, skillFocusDelta } from './utils/portfolio.js'

// 只跟随原本看得见的键盘焦点。转屏和内容变高都可能触发 scroll，不能用新布局覆盖旧可见性。
export function usePortfolioFocus(focused, onScrollAway) {
  let frame, recheck
  watch(focused, (target, previous, onCleanup) => {
    if (!target) return
    let width = window.innerWidth
    let height = window.innerHeight
    let wasVisible = isPortfolioItemVisible(target)
    let scrolling = false
    const input = new AbortController()
    function remember() {
      if (!frame && width === window.innerWidth && height === window.innerHeight) {
        wasVisible = isPortfolioItemVisible(target)
      }
    }
    function schedule() {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = undefined
        if (document.activeElement !== target || !target.isConnected) return
        width = window.innerWidth
        height = window.innerHeight
        // 鼠标点中按钮再按空格不会重新触发 focus，校正时再判断当前的键盘焦点。
        if (!scrolling && wasVisible && target.matches(':focus-visible')) {
          const delta = skillFocusDelta(target)
          if (delta) scrollPageTo(window.scrollY + delta, { immediate: true })
        }
        remember()
        if (scrolling && !wasVisible) onScrollAway?.()
        scrolling = false
      })
    }
    function onInput(event) {
      // 同一帧到达时手动滚动优先，触控板缩放仍按窗口变化处理。
      if (event.type === 'wheel' && event.ctrlKey) return
      if (event.key === ' ' && target.tagName === 'BUTTON') return
      if (event.type === 'keydown' && !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return
      scrolling = true
      schedule()
    }
    recheck = schedule
    const options = { passive: true, signal: input.signal }
    window.addEventListener('scroll', remember, options)
    window.addEventListener('resize', schedule, options)
    for (const event of ['wheel', 'touchmove', 'keydown']) {
      window.addEventListener(event, onInput, options)
    }
    onCleanup(() => {
      input.abort()
      cancelAnimationFrame(frame)
      frame = recheck = undefined
    })
  }, { flush: 'post' })

  return { checkFocus: () => recheck?.(), isAdjusting: () => Boolean(frame) }
}
