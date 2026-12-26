import { websiteAddress } from './task.js'

// 嵌入其他页面时也不开放本机入口。
export const local = import.meta.env.DEV && typeof window !== 'undefined' && window.top === window &&
  ['http://localhost:45173', 'http://127.0.0.1:45173'].includes(location.origin)

export function canSend(source) {
  return local && source.shot && !source.example
}

// 只使用截图来源匹配站点，不从模型输出或可编辑任务文字中推断磁盘目录。
export function sitePage(raw) {
  const address = raw?.trim().split(/[?#]/)[0]
  if (!address) return ''
  const url = websiteAddress(address)
  return url.origin + url.pathname
}

export async function connectLocal(signal) {
  if (!local) throw new LocalError('请从本机 SitePing 开发页面使用。')
  const response = await fetch('/__siteping/connect', {
    method: 'POST', headers: { 'X-SitePing': 'connect' }, signal,
    credentials: 'omit', referrerPolicy: 'same-origin', redirect: 'error', cache: 'no-store'
  })
  const result = await response.json()
  const pair = parseCode(result?.port + '.' + result?.key)
  if (!response.ok || !pair) throw new LocalError(result?.error || '本机连接失败，请检查博客前台。')
  return { ...pair, automatic: true }
}

// 配对码不进入任务、日志或浏览器存储。
export function parseCode(value) {
  const match = /^([1-9]\d{3,4})\.([a-f\d]{32})$/i.exec(value.trim())
  if (match && +match[1] >= 1024 && +match[1] <= 65535) return { port: match[1], key: match[2] }
}

export function taskError({ text, image, shot }) {
  if (!text.trim()) return '请先填写任务内容。'
  if (text.length > 16000) return '任务文字不能超过 16,000 个字符。'
  if (shot && !image) return '需要先生成标注图才能发送。'
  if (image && (image.type !== 'image/png' || !image.size)) return '标注图无效，请返回标注重新生成。'
  return ''
}

export function taskForm({ text, image }) {
  const body = new FormData()
  body.append('task', text)
  if (image) body.append('image', image, 'SitePing.png')
  return body
}

export class LocalError extends Error {
  constructor(message, sessionEnded = false) {
    super(message)
    this.sessionEnded = sessionEnded
  }
}

// 地址固定在环回接口，不跟随重定向，也不附带博客登录信息。
export async function requestLocal(pair, action, data, signal) {
  const multipart = data instanceof FormData
  const headers = { Authorization: 'Bearer ' + pair.key }
  if (!multipart) headers['Content-Type'] = 'application/json'
  const response = await fetch('http://127.0.0.1:' + pair.port + '/' + action, {
    method: 'POST', body: multipart ? data : JSON.stringify(data), signal, headers,
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
  })
  const result = await response.json()
  if (!response.ok) {
    throw new LocalError(typeof result?.error === 'string' ? result.error : '本机请求失败，请检查终端。', result?.sessionEnded)
  }
  return result
}
