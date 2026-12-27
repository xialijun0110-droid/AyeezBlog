export const skillColumnCount = 4

// 对应 .page-width 的桌面边距、PostFeed 的手机卡片和英文窄屏标题换行。
function feedLayout(width, locale) {
  if (width >= 1024) return 'desktop'
  if (width > 740) return 'tablet'
  return locale === 'en' && width <= 400 ? 'narrow' : 'mobile'
}

// 宽度微调不会使整个占位失效。文章返回后仍以最新实测高度为准。
export function homeFeedHeight(saved, { width, locale, label, page }) {
  if (!saved || saved.label !== label || saved.page !== page || (saved.locale ?? 'zh-CN') !== locale ||
      !Number.isFinite(saved.height) || saved.height <= 0 || !Number.isFinite(saved.width) || saved.width <= 0) return 0
  return feedLayout(saved.width, locale) === feedLayout(width, locale) ? saved.height : 0
}

// 后退或前进时，旧组件可能仍在转场。只写挂载时所在的历史记录，并保留最新的路由和筛选信息。
export function portfolioEntry(browserHistory = history) {
  const { position, current, skillReturn } = browserHistory.state ?? {}
  return {
    saved: skillReturn,
    save(value) {
      const state = browserHistory.state
      if (!state || state.position !== position || state.current !== current) return
      browserHistory.replaceState({ ...state, skillReturn: value }, '')
    },
  }
}

// 临时接住即将消失的键盘焦点，不新增 Tab 停靠点，也不改变读者的滚动位置。
export function focusPortfolioFallback(element) {
  if (!element?.isConnected) return
  if (!element.hasAttribute('tabindex')) {
    element.tabIndex = -1
    element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true })
  }
  element.focus({ preventScroll: true })
  return element
}

// 吸顶栏在个人页可能包含第二行导航，按实际高度计算。
function headerBottom(viewport) {
  return Math.max(0, viewport.document.querySelector('.blog-header')?.getBoundingClientRect().bottom ?? 0)
}

export function isPortfolioItemVisible(element, viewport = window) {
  if (!element?.isConnected) return false
  const { top, bottom } = element.getBoundingClientRect()
  return bottom > headerBottom(viewport) && top < viewport.innerHeight && bottom > top
}

// 只补足被遮挡的距离，给键盘焦点轮廓留出空间。
export function skillFocusDelta(link, viewport = window) {
  const { top, bottom } = link.getBoundingClientRect()
  const style = viewport.getComputedStyle(link)
  const ring = Math.max(0, (parseFloat(style.outlineWidth) || 0) + (parseFloat(style.outlineOffset) || 0))
  const above = top - ring - headerBottom(viewport)
  if (above < 0) return Math.floor(above)
  return Math.max(0, Math.ceil(bottom + ring - viewport.innerHeight))
}

// 各列独立轮播，按原顺序分配完整技能项，保留关联的文章主题和篇数。
export function skillColumns(skills) {
  const count = Math.min(skillColumnCount, skills.length)
  return Array.from({ length: count }, (_, col) => skills.filter((_, i) => i % count === col))
}

// 静态模式展示全部技能，仍按轮次和已交接的列记录轮播画面。主动选中其他技能时优先按名称定位。
export function skillFrameNames(columns, step, pending, selectedName) {
  const frame = columns.map((column, index) => {
    const current = pending.has(index) ? step - 1 : step
    return column[current % column.length].name
  })
  return selectedName && !frame.includes(selectedName) ? undefined : frame
}

// 各列长度可能不同，优先恢复原轮次。技能顺序或动效偏好改变时，按名称找回被点击的项。
export function skillReturnStep(columns, saved) {
  if (!saved) return 0
  const step = Number.isSafeInteger(saved.step) && saved.step >= 0 ? saved.step : 0
  for (const column of columns) {
    const index = column.findIndex(skill => skill.name === saved.name)
    if (index !== -1) return step % column.length === index ? step : index
  }
  return 0
}

// 错峰切换时可以停在两组之间。仅在各列仍能对应上时复用画面，后台改过顺序则按技能名定位。
export function skillReturnFrame(columns, saved) {
  const step = saved?.step
  const frame = saved?.frame
  if (Number.isSafeInteger(step) && step >= 0 && Array.isArray(frame) && frame.length === columns.length) {
    const pending = []
    const matches = columns.every((column, index) => {
      if (column[step % column.length].name === frame[index]) return true
      if (!step || column[(step - 1) % column.length].name !== frame[index]) return false
      pending.push(index)
      return true
    })
    // 旧版手动暂停的画面可能不含静态模式下选中的技能，需按名称找回键盘焦点。
    const restoreFocus = saved.keyboard && saved.followSkill !== false && saved.name
    if (matches && (!restoreFocus || frame.includes(saved.name))) return { step, pending }
  }
  return { step: skillReturnStep(columns, saved), pending: [] }
}

// 前两条用大卡片，其余留言分到下方两行。留言不足时不混入示例。
export function splitGuestbook(items) {
  const lanes = [[], []]
  items.slice(2).forEach((item, index) => lanes[index % 2].push(item))
  return { featured: items.slice(0, 2), lanes: lanes.filter((row) => row.length) }
}

// 动画每次平移半条轨道。每半段保留原来的至少四张卡，宽屏上按整组补满可视区域。
export function guestbookRepeats(length, width, cardWidth) {
  if (!length) return 0
  const capacity = width > 0 && cardWidth > 0 ? width / cardWidth : 0
  return Math.ceil(Math.max(4, capacity) / length)
}

export function displayDate(value, locale = 'zh-CN') {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale)
}
