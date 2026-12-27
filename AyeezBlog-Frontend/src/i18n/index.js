import { ref } from 'vue'

const storageKey = 'xia-locale'
export const locale = ref('zh-CN')
let english
let englishRequest
let requested

// 预取和实际切换共享请求。词典就绪不改变当前语言，失败后允许点击重试。
export function loadEnglish() {
  englishRequest ??= import('./english.js').then(module => {
    english = module.default
  }).catch(error => {
    englishRequest = undefined
    throw error
  })
  return englishRequest
}

// 只对界面文案调用，后台内容、筛选值和路由标识始终保留原文。
export function t(text, translation) {
  if (locale.value !== 'en' || typeof text !== 'string') return text
  if (typeof translation === 'string') return translation
  return Object.hasOwn(english, text) ? english[text] : text
}

export async function setLocale(language, remember = true) {
  const next = language === 'en' ? 'en' : 'zh-CN'
  requested = next
  // 中文首屏不加载英文词典。加载期间再次切换，以最后一次选择为准。
  if (next === 'en' && !english) {
    await loadEnglish()
    if (requested !== next) return
  }
  locale.value = next
  if (typeof document !== 'undefined') document.documentElement.lang = next
  if (remember) {
    try { localStorage.setItem(storageKey, next) } catch { /* 本机禁止存储时仍可切换当前页 */ }
  }
}

export function installLocale(app) {
  app.config.globalProperties.$t = t
  Object.defineProperty(app.config.globalProperties, '$locale', { get: () => locale.value })
  app.provide('authTranslate', t)
  // 首屏由 index.html 读取本机偏好，挂载前等待对应词典。
  return setLocale(document.documentElement.lang, false).catch(error => {
    console.error('英文界面加载失败', error)
    return setLocale('zh-CN', false)
  })
}

// 按自然月显示，避免把年月字符串解析成跨时区的日期。
const monthNames = new Intl.DateTimeFormat('en', { month: 'short' })
export function monthLabel(month) {
  return locale.value === 'en' ? monthNames.format(new Date(2000, Number(month) - 1, 1)) : month + ' 月'
}
