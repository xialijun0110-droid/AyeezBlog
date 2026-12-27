/**
 * Twikoo：Vite 动态 import 时 UMD 的 default / 命名空间形态不一致，需多路径解析。
 * 本地 localhost 直连 https://twikoo 会 CORS，开发/预览走 /twikoo-proxy（见 vite.config.js）。
 */

import { site } from '../studio.js'

function pickTwikooApi(mod) {
  if (!mod || typeof mod !== 'object') return null;
  const candidates = [mod, mod.default, mod.twikoo, mod.default?.default];
  for (const c of candidates) {
    if (c && typeof c.init === 'function') return c;
  }
  return null;
}

/**
 * @returns {Promise<{ init: Function }>}
 */
export async function loadTwikoo() {
  const api = pickTwikooApi(await import('twikoo-client'));
  if (!api) throw new Error('Twikoo 模块无效：缺少 init');
  return api;
}

export function getTwikooEnvId() {
  return site.comments || import.meta.env?.VITE_TWIKOO_URL || ''
}

export { fetchTwikooComments, htmlToText, mapCommentPathToPagePath } from '../../../AyeezBlog-AuthUI/twikoo.mjs'
export { twikooKeysForUrl } from './siteComments.js'

// Twikoo 在初始化和点击回复时动态创建表单，仅补充访客字段与缺少原生计数的正文。
const visitorLimits = { nick: 40, mail: 254, link: 240 }
const observers = new WeakMap()
function updateCommentCount(input) {
  const field = input.closest('.tk-meta-input .el-input, .tk-input.el-textarea')
  if (!field) return
  if (field.querySelector('.el-input__count')) {
    delete field.dataset.inputCount
    return
  }
  const limit = input.tagName === 'TEXTAREA' ? 500 : visitorLimits[input.name]
  if (!limit) return
  if (input.maxLength < 0) input.maxLength = limit
  field.dataset.inputCount = input.value.length + ' / ' + input.maxLength
}

function onCommentInput(event) {
  updateCommentCount(event.target)
}

export const commentLimits = {
  mounted(root) {
    const scan = () => root.querySelectorAll('.tk-meta-input input, .tk-input textarea').forEach(updateCommentCount)
    const observer = new MutationObserver(scan)
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['maxlength'] })
    observers.set(root, observer)
    root.addEventListener('input', onCommentInput)
    scan()
  },
  unmounted(root) {
    observers.get(root)?.disconnect()
    observers.delete(root)
    root.removeEventListener('input', onCommentInput)
  },
}
