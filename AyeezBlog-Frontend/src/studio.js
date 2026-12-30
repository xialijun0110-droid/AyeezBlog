import { reactive } from 'vue'
import { t } from './i18n/index.js'
import axios from 'axios'
import { publicRead } from './api/publicRead'

export const site = reactive({
  offline: true,
  // 只翻译尚未读到站点配置时的占位文案。站长填写的名字即使与词典同名，也保持原样。
  get displayName() { return this.offline && this.name === '技术博客' ? t('技术博客') : this.name },
  get displayOwner() { return this.offline && this.owner === '站长' ? t('站长') : this.owner },
  name: '技术博客', owner: '站长', github: '', bio: '', accent: '#91efc0', menu: ['explore', 'projects', 'resume', 'archive', 'about', 'open-source', 'support-me'],
  showcase: { sections: ['trail', 'wall', 'adjacent', 'sharing', 'authorWork', 'gallery', 'github'],
    filters: [], cards: [], libraries: [], writingTopic: '技术笔记', journalTopic: '生活随笔', projectTopic: '开源项目' }
})

export function sectionEnabled(name) {
  return site.showcase.sections.includes(name)
}

export async function studio(path, data) {
  const send = timeout => axios({
    method: data ? 'post' : 'get', url: '/api/studio/' + path,
    baseURL: import.meta.env.VITE_API_BASE_URL || '/', data, timeout
  })
  const response = path === 'site' && !data ? await publicRead(send) : await send(['search','reading-assistant'].includes(path) ? 180000 : 12000)
  if (response.data?.code !== 200) throw new Error(response.data?.message || '服务暂时不可用')
  return response.data.data
}

// 首页和经历页只复用尚未完成的公开查询，后续访问仍获取最新发布结果。
let pendingJourney
export function readJourney() {
  pendingJourney ??= studio('journey').finally(() => { pendingJourney = null })
  return pendingJourney
}

export async function loadSite() {
  try {
    Object.assign(site, await studio('site'), { offline: false })
    // 兼容旧站的品牌写法，其他自定义站名原样保留。
    if (/^XIA\s*·?\s*Blog$/i.test(site.name)) site.name = 'XIA'
    // 旧版默认荧光绿随主题迁移，站长主动配置的其他颜色仍然有效。
    if (site.accent && site.accent.toLowerCase() !== '#91efc0') {
      const root = document.documentElement
      root.style.setProperty('--accent', site.accent)
      const [r,g,b] = site.accent.slice(1).match(/../g).map(part => parseInt(part, 16))
      root.style.setProperty('--spot-ink', r * 299 + g * 587 + b * 114 < 125000 ? '#fff' : '#191918')
    }
    if (site.logo) document.querySelector('link[rel=icon]').href = site.logo
  } catch {
    site.offline = true
  }
}

// 仅累计可见时间，切换文章、隐藏页面或退出时发送最新进度。
export function trackReading(postId) {
  if (!site.analytics || !crypto.randomUUID) return () => {}
  const visit = crypto.randomUUID()
  let source = performance.getEntriesByType('navigation')[0]?.name === location.href ? 'direct' : 'internal'
  if (source === 'direct' && document.referrer) {
    try {
      const host = new URL(document.referrer).hostname
      source = host === location.hostname ? 'internal' : host || source
    } catch { /* 非标准来源不记录 */ }
  }
  let last = performance.now()
  let elapsed = 0
  let visible = !document.hidden
  const tick = () => {
    const now = performance.now()
    if (visible) elapsed += now - last
    last = now
    visible = !document.hidden
    const payload = { postId, visit, source, seconds: Math.min(Math.floor(elapsed / 1000), 14400) }
    fetch((import.meta.env.VITE_API_BASE_URL || '') + '/api/studio/read', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    }).catch(() => {}) // 统计服务异常不阻塞阅读
  }
  tick()
  const timer = setInterval(() => { if (visible) tick() }, 30000)
  document.addEventListener('visibilitychange', tick)
  window.addEventListener('pagehide', tick)
  return () => {
    tick()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', tick)
    window.removeEventListener('pagehide', tick)
  }
}
