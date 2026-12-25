import { ref, watch } from 'vue'
import { motionEnabled } from '../utils/motion'

// 只动画更新后的结果区域，快速切换时取消上次动效，不重建仍在列表中的简历预览。
export function useResultMotion(source, enterFrom) {
  const target = ref()
  watch(source, (value, previous, onCleanup) => {
    if (!target.value?.animate || !motionEnabled()) return
    const motion = target.value.animate([
      { opacity: .84, transform: enterFrom(value, previous) },
      { opacity: 1, transform: 'none' },
    ], { duration: 130, easing: 'cubic-bezier(.2,.75,.25,1)' })
    onCleanup(() => motion.cancel())
  }, { flush: 'post' })
  return target
}
