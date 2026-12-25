export const parentPages = {
  AddArticle: '/article', EditArticle: '/article', AddTalk: '/talk', EditTalk: '/talk',
  LogsView: '/logs', AboutAnimeCards: '/about-anime', TalkSidebar: '/talk',
}

// 只回到同一个后台路由器记录的页面，直达或登录后的首个页面使用站内上级。
export function previousPage(router) {
  const current = router.currentRoute.value.fullPath
  const back = router.options.history.state?.back
  if (typeof back !== 'string' || !/^\/(?![\\/])/.test(back) || back === current) return
  if (router.resolve(back).meta.requiresAuth) return back
}

export function goBack(router, fallback = '/') {
  if (previousPage(router)) return router.back()
  return router.replace(fallback)
}

// 明确点击上级菜单时只回到对应列表，避免把详情和列表反复压入历史记录。
export function returnToParent(router) {
  const parent = parentPages[router.currentRoute.value.name]
  if (!parent) return
  const back = previousPage(router)
  if (back && router.resolve(back).path === parent) return router.back()
  return router.replace(parent)
}

// 只记录界面选择，不缓存后台响应、表单或登录信息。相同地址的不同访问各用自己的历史记录。
export function readPageState() {
  const state = history.state
  return state?.adminView?.path === state?.current ? state?.adminView?.values ?? {} : {}
}

export function savePageState(from, values) {
  // 浏览器前进或后退时，当前记录已经变为目标页，不能把离开的页面状态写过去。
  if (history.state?.current !== from.fullPath) return
  const adminView = { path: from.fullPath, values: { ...readPageState(), ...values } }
  try {
    history.replaceState({ ...history.state, adminView }, '')
  } catch (error) {
    // 浏览器限制短时间内的历史写入次数，不能因此把用户困在当前页面。
    console.warn('未能保留后台页面位置', error)
  }
}

let cancelRestore
export function scrollBehavior(to, from, saved) {
  cancelRestore?.()
  if (!saved) return to.path === from.path ? false : { top: 0, left: 0 }
  if (!saved.top || typeof ResizeObserver === 'undefined') return saved
  const root = document.documentElement
  const maxTop = () => Math.max(0, root.scrollHeight - root.clientHeight)
  // 缩放时 scrollY 可能带小数，文档和可视区域的高度却是整数。
  const target = Math.floor(saved.top)
  if (maxTop() >= target) return saved

  // 列表可能分批渲染，也可能比离开时短。先靠近原位置，待内容足够高再精确恢复。
  const input = new AbortController()
  let frame
  const observer = new ResizeObserver(() => {
    if (input.signal.aborted) return
    const limit = maxTop()
    if (limit >= target) {
      stop()
      window.scrollTo({ ...saved, behavior: 'instant' })
    } else if (limit > window.scrollY && frame === undefined) {
      frame = window.requestAnimationFrame(() => {
        frame = undefined
        if (!input.signal.aborted) window.scrollTo({ ...saved, top: Math.min(maxTop(), saved.top), behavior: 'instant' })
      })
    }
  })
  const timeout = setTimeout(stop, 10000)
  function stop() {
    clearTimeout(timeout)
    if (frame !== undefined) window.cancelAnimationFrame(frame)
    observer.disconnect()
    input.abort()
    cancelRestore = undefined
  }
  cancelRestore = stop
  for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(name, stop, { passive: true, signal: input.signal })
  }
  observer.observe(document.body)
  return saved
}
