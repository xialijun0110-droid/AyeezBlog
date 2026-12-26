import { websiteAddress } from './task.js'

// 只有开发机回环地址会触发自动预览。站点绑定仍使用截图来源，预览地址不参与选目录。
export function localPreviewURL(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 4096) return ''
  try {
    const url = websiteAddress(input)
    if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return ''
    if (url.port === '45173' && /^\/(?:__siteping|tools\/siteping)(?:\/|$)/i.test(url.pathname)) return ''
    return url.href
  } catch {
    return ''
  }
}

export function previewTarget(source, items) {
  if (!source.shot || source.example) return null
  const url = localPreviewURL(source.url) || localPreviewURL(source.previewUrl)
  if (!url) return null
  // 手机截图通常含 2x / 3x 像素。按标注范围和原图比例确定 CSS 视口，避免触发桌面断点。
  const mobile = items.every(item => item.scope === 1) ||
    (source.height > source.width * 1.3 && !items.some(item => item.scope === 0))
  const width = mobile ? (source.width >= 320 && source.width <= 480 ? source.width : 390)
    : Math.min(1920, Math.max(768, source.width))
  const height = Math.min(1600, Math.max(360, Math.round(width * source.height / source.width)))
  return { url, width, height, mobile }
}
