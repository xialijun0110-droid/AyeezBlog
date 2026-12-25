// 切换期间由全局色板驱动换色，避免控件的悬停过渡每帧重新起步。
export function applyTheme(dark, previous, onCleanup) {
  const root = document.documentElement
  if (previous !== undefined) root.dataset.themeChanging = ''
  root.classList.toggle('dark', dark)
  if (previous === undefined) return

  const transition = root.getAnimations?.().find(item => item.transitionProperty === '--theme-dark')
  const finish = () => { delete root.dataset.themeChanging }
  if (!transition) return finish()

  // 连点反向时旧过渡会取消，不能提前清除新过渡的标记。
  let current = true
  onCleanup(() => {
    current = false
    finish()
  })
  // 先让终态绘制一帧，再恢复控件自身的颜色过渡。
  const settle = () => requestAnimationFrame(() => { if (current) finish() })
  transition.finished.then(settle, settle)
}
