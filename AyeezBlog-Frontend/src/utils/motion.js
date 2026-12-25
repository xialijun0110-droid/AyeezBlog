export function motionEnabled() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !['off', 'reduced'].includes(document.documentElement.dataset?.motion)
}

// 元素始终可读，只在首次进入视口时播放一次。无需量行高、监听窗口或重复隐藏列表。
let observer
export const reveal = {
  mounted(el) {
    if (!motionEnabled() || !window.IntersectionObserver) return
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        observer.unobserve(entry.target)
        entry.target.classList.add('motion-revealed')
      }
    }, { rootMargin: '0px 0px 40px' })
    observer.observe(el)
  },
  unmounted(el) {
    observer?.unobserve(el)
  },
}
