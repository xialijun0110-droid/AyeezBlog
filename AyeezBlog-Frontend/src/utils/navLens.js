export function createNavLens(el) {
  const baseWidth = 56
  el.style.width = baseWidth + 'px'
  let target

  function move(x, size, instant = false) {
    // 悬停、聚焦和路由更新可能指向同一项，不打断正在进行的过渡。
    if (!instant && target?.x === x && target.size === size) return
    const distance = target ? Math.abs(x - target.x) : 0
    el.toggleAttribute('data-instant', instant || !target)
    target = { x, size }
    el.hidden = false
    // 相邻项快速跟手，跨多项时稍微延长。浏览器从当前可见位置接续，无需逐帧写样式。
    const duration = Math.min(260, 185 + distance * .28)
    el.style.setProperty('--slide-time', duration + 'ms')
    el.style.translate = `${x - baseWidth / 2}px -50%`
    el.style.transform = `scaleX(${size / baseWidth})`
  }

  function hide() {
    target = null
    el.hidden = true
  }

  return { move, hide }
}
