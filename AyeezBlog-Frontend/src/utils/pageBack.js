// 只使用 Vue Router 记录的站内上一页，不依赖可能包含外站的 history.length。
export function hasPreviousPage(currentPath, back) {
  if (typeof back !== 'string' || !/^\/(?![\\/])/.test(back) || back === currentPath) return false
  const { pathname, searchParams } = new URL(back, 'https://localhost')
  if (/^\/(?:login\/)?oauth2(?:\/|$)/.test(pathname)) return false
  return pathname !== '/account' ||
    !['step', 'continue', 'admin', 'register', 'recovered'].some(key => searchParams.has(key))
}
