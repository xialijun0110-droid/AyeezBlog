import { ref, computed, watch } from 'vue'
import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'
import { loadSite } from '@/studio'
import './member.css'
import { initSmoothScroll, destroySmoothScroll } from '@/plugins/smoothScroll'

export const center = (key, data) => api('center/' + key, data)
export const member = ref(null)
export const messages = ref([])
export const unread = ref(0)
export const messageTotal = ref(0)
export const latestEvent = ref(null)
export const inboxPage = ref(1)
export const inboxSize = 5
export const inboxLoading = ref(false)
export const inboxError = ref('')
let inboxFilter = null
export const settings = computed(() => member.value?.prefs || {})
export const stamp = (value) =>
  value ? new Date(Number(value) * 1000).toLocaleString('zh-CN', { hour12: false }) : '—'
export const allowed = (key) => member.value?.features[key] !== '0'
export const article = (id) => '/posts/' + encodeURIComponent(id)
export const home = (name) => '/u/' + encodeURIComponent(name)

let revision = 0
let inboxRevision = 0
let connectingUid
// 仅跨标签通知资料失效，不广播昵称、头像地址或私密字段。
const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('xia-member') : null
if (updates) {
  updates.onmessage = ({ data }) => {
    if (data === 'site:profile') return void loadSite()
    if (!data || data !== member.value?.id) return
    refreshMember().catch(error => console.warn('账号资料刷新失败', error))
  }
  if (import.meta.hot) import.meta.hot.dispose(() => updates.close())
}

// 保存接口返回完整快照。只合并本次修改的字段，避免并行上传和偏好保存相互覆盖。
export function applyMemberChange(id, patch) {
  if (!id || id !== member.value?.id) return
  revision++
  Object.assign(member.value, patch)
  updates?.postMessage(id)
}

export function refreshSiteProfile() {
  updates?.postMessage('site:profile')
  return loadSite()
}

export function clearMember() {
  revision++
  member.value = null
}

export async function refreshMember() {
  const request = ++revision
  const data = await center('self')
  if (request !== revision) return
  member.value = data
  // 新连接会在打开时读取列表，避免初始化时重复查询。
  if (connectingUid !== data.id) await inbox()
}
function resetInbox() {
  inboxRevision++
  messages.value = []
  unread.value = messageTotal.value = 0
  latestEvent.value = null
  inboxPage.value = 1
  inboxLoading.value = false
  inboxError.value = ''
}

// 离开消息中心后，实时通知只刷新全局计数和最新安全事件。
export function selectInbox(filter, page = 1) {
  if (filter === null && inboxFilter === null) return
  inboxFilter = filter
  inboxPage.value = page
  messages.value = []
  inboxError.value = ''
  if (filter !== null || inboxLoading.value) {
    inbox().catch(error => console.warn('消息读取失败', error))
  }
}

export async function inbox() {
  const current = member.value?.id
  if (!current) return
  const request = ++inboxRevision
  const params = new URLSearchParams({ viewer: current })
  if (inboxFilter === null) params.set('summaryOnly', 'true')
  else {
    params.set('onlyUnread', inboxFilter)
    params.set('page', inboxPage.value)
    params.set('size', inboxSize)
  }
  inboxLoading.value = true
  try {
    const data = await center('messages?' + params)
    if (request !== inboxRevision || current !== member.value?.id) return
    if (!Array.isArray(data?.items)) throw new Error('消息接口版本不匹配')
    unread.value = data.unread
    messageTotal.value = data.total
    latestEvent.value = data.latestEvent
    inboxPage.value = data.page
    messages.value = data.items
    inboxError.value = ''
  } catch (error) {
    if (request !== inboxRevision || current !== member.value?.id) return
    inboxError.value = error.message || '消息读取失败'
    throw error
  } finally {
    if (request === inboxRevision) inboxLoading.value = false
  }
}

// 每个页面只维护一条连接，切换个人中心子页时复用。
export function useMessageStream() {
  watch(() => member.value?.id, (uid, previous, onCleanup) => {
    resetInbox()
    if (!uid || !window.EventSource) return

    let stream
    let retry
    function disconnect() {
      connectingUid = undefined
      clearTimeout(retry)
      stream?.close()
      stream = null
    }
    async function sync() {
      const source = stream
      if (!source || member.value?.id !== uid) return
      connectingUid = undefined
      clearTimeout(retry)
      try {
        await inbox()
      } catch (error) {
        if (stream !== source) return
        if (source.readyState === EventSource.CLOSED) {
          console.warn('消息连接已关闭，无法同步未读状态', error)
          disconnect()
          return
        }
        console.warn('消息同步失败，将自动重试', error)
        retry = setTimeout(sync, 5000)
      }
    }
    function connect() {
      if (stream || member.value?.id !== uid) return
      stream = new EventSource('/api/auth/center/messages/stream?viewer=' + encodeURIComponent(uid))
      // 慢连接或代理暂不支持 SSE 时也能显示首屏未读数。
      connectingUid = uid
      retry = setTimeout(sync, 1200)
      // 首次连接和原生自动重连均补读一次，覆盖建立连接前的消息空档。
      stream.onopen = sync
      stream.addEventListener('inbox', sync)
      stream.addEventListener('expired', () => {
        disconnect()
        resetInbox()
      })
    }
    connect()
    window.addEventListener('pagehide', disconnect)
    window.addEventListener('pageshow', connect)
    onCleanup(() => {
      disconnect()
      window.removeEventListener('pagehide', disconnect)
      window.removeEventListener('pageshow', connect)
    })
  }, { immediate: true, flush: 'sync' })
}
export async function saveSettings(values) {
  const user = member.value
  if (!user) return
  const prefs = await center('prefs', values)
  applyMemberChange(user.id, { prefs })
}
watch(settings, (p) => {
  const root = document.documentElement
  const custom = p.accent && p.accent !== 'default'
  if (custom && !root.hasAttribute('data-old-ink')) root.dataset.oldInk = root.style.getPropertyValue('--spot-ink')
  if (custom) root.style.setProperty('--spot-ink', '#191918')
  else if (root.hasAttribute('data-old-ink')) {
    root.style.setProperty('--spot-ink', root.dataset.oldInk)
    delete root.dataset.oldInk
  }
  if (p.motion === 'off' || p.motion === 'reduced') destroySmoothScroll()
  else if (p.motion === 'full') initSmoothScroll()
  const styles = {
    '--spot': p.accent === 'default' ? '' : p.accent,
    '--user-width': p.width && p.width + 'px',
    '--user-size': p.size && p.size + 'px',
    '--user-font': { serif: 'var(--serif)', mono: 'var(--mono)', system: 'system-ui,sans-serif' }[p.font],
  }
  for (const [k, v] of Object.entries(styles)) root.style.setProperty(k, v || '')
  for (const k of ['layout', 'motion', 'code']) root.dataset[k] = p[k] || ''
})

export function useAction() {
  const busy = ref(false),
    error = ref(''),
    status = ref('')
  async function run(action, success = '') {
    if (busy.value) return
    busy.value = true
    status.value = error.value = ''
    try {
      await action()
      status.value = success
    } catch (e) {
      error.value = e.message || '操作失败，请重试'
    } finally {
      busy.value = false
    }
  }
  return { busy, error, status, run }
}
