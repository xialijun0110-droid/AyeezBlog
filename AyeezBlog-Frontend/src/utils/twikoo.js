/**
 * Twikoo：Vite 动态 import 时 UMD 的 default / 命名空间形态不一致，需多路径解析。
 * 本地 localhost 直连 https://twikoo 会 CORS，开发/预览走 /twikoo-proxy（见 vite.config.js）。
 */

import { site } from '../studio.js'

let _twikooApiCache = null;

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
  if (_twikooApiCache) return _twikooApiCache;

  const tryImports = [
    () => import('twikoo'),
    () => import('twikoo/dist/twikoo.all.min.js')
  ];

  let lastErr = null;
  for (const load of tryImports) {
    try {
      const mod = await load();
      const api = pickTwikooApi(mod);
      if (api) {
        _twikooApiCache = api;
        return api;
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(
    `Twikoo 模块无效：缺少 init${lastErr ? `（${lastErr.message || lastErr}）` : ''}`
  );
}

export function getTwikooEnvId() {
  return site.comments || import.meta.env?.VITE_TWIKOO_URL || ''
}

export function mapCommentPathToPagePath(raw) {
  const s = (raw || '').toString();
  if (!s) return s;
  // 友链页：历史评论聚合在 /link，但实际页面是 /links
  if (s === '/link') return '/links';
  return s;
}

// Twikoo 拉取评论时，尝试的 url key 集合（兼容相对路径 / 完整 URL / 历史映射）
export function twikooKeysForUrl(rawUrl) {
  const origin = (window && window.location && window.location.origin) ? window.location.origin : '';
  const raw = (rawUrl || '').toString();
  const pagePath = mapCommentPathToPagePath(raw);

  const candidates = [];
  if (raw) candidates.push(raw);
  if (origin && raw && !/^https?:\/\//i.test(raw)) candidates.push(`${origin}${raw}`);
  if (pagePath && pagePath !== raw) candidates.push(pagePath);
  if (origin && pagePath && pagePath !== raw && !/^https?:\/\//i.test(pagePath)) candidates.push(`${origin}${pagePath}`);

  return Array.from(new Set(candidates.filter(Boolean)));
}

export function htmlToText(html) {
  const s = (html || '').toString();
  if (!s) return '';
  if (typeof document === 'undefined') return s;
  // 评论来自第三方，只在惰性的模板中解析 HTML，避免触发资源事件。
  const template = document.createElement('template');
  template.innerHTML = s;
  return template.content.textContent.trim();
}

export async function fetchTwikooComments(envId, { url, before }) {
  const payload = { event: 'COMMENT_GET', url };
  if (before) payload.before = before;
  const r = await fetch(envId, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!r.ok) {
    let detail = '';
    try {
      detail = await r.text();
    } catch (_) {
      // ignore
    }
    throw new Error(`Twikoo 请求失败：${r.status}${detail ? ` ${detail}` : ''}`);
  }
  return await r.json();
}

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
