const reportInterval = 30_000
const warningTime = 60_000
const sessionChange = 'xia-session-change'
let activeMonitor

// 每个页面复用同一个通道，发起登录的页面不会收到自己的通知。
export function notifySessionChange() {
  if (activeMonitor?.channel) return activeMonitor.channel.postMessage(sessionChange)
  try {
    window.localStorage.setItem(sessionChange, String(Math.random()))
  } catch {
    // 禁用站点存储时仍可在页面恢复可见时向服务端复核。
  }
}

// 旧页面可能先收到业务请求的 401，再收到其它页面发来的会话变化通知。
export function verifyCurrentSession() {
  activeMonitor?.verify()
}

// scroll 会被页面自动定位和动画触发，只监听用户发起滚动的输入。
const gestures = ['keydown', 'input', 'paste', 'pointerdown', 'click', 'wheel', 'touchmove']

export function monitorSession(endpoint, warn, expired, { guest = false, changed = expired } = {}) {
  const listeners = new AbortController()
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('xia-session-activity') : null
  let session, deadline, lastInput, request, checkTimer, reportTimer
  let nextReport = 0
  let stopped = false
  let recheck = false

  function stop() {
    if (stopped) return
    stopped = true
    listeners.abort()
    request?.abort()
    channel?.close()
    if (activeMonitor?.verify === verify) activeMonitor = undefined
    clearTimeout(checkTimer)
    clearTimeout(reportTimer)
  }

  function expire() {
    stop()
    expired()
  }

  // 退出后可能紧接着登录。旧请求返回时只复核最新会话，不应用过时的结果。
  function verify() {
    if (request) {
      recheck = true
      request.abort()
    } else sync(undefined, true)
  }

  // 以服务端剩余时长计时。提醒和退出前只读复核，兼容其它标签页已续期和浏览器休眠。
  function schedule(data) {
    const remaining = (Math.min(data.idleAt, data.expires) - data.now) * 1000
    if (remaining <= 0) return expire()
    session = data.session
    deadline = Date.now() + remaining
    const near = remaining <= warningTime
    warn(near ? (data.expires <= data.idleAt ? 'absolute' : 'idle') : '')
    clearTimeout(checkTimer)
    checkTimer = setTimeout(() => sync(), near ? remaining : remaining - warningTime)
  }

  async function sync(activity, notified = false) {
    if (stopped || request) return
    request = new AbortController()
    const timeout = setTimeout(() => request.abort(), 10_000)
    try {
      const response = await fetch(endpoint, {
        method: activity ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Ayeez-Admin-Request': '1' },
        cache: 'no-store',
        body: activity && JSON.stringify(activity),
        signal: request.signal,
      })
      if (stopped || recheck) return
      if ([401, 403, 409].includes(response.status)) {
        if (!guest) expire()
        return
      }
      if (!response.ok) throw new Error('会话服务暂不可用')
      const data = await response.json()
      if (stopped || recheck) return
      if (!data.session || ![data.now, data.idleAt, data.expires].every(Number.isSafeInteger))
        throw new Error('会话时间无效')
      // 首次校验尚未完成就收到换号通知时，不能把新会话绑定到旧页面。
      if (guest || (session ? session !== data.session : notified)) {
        stop()
        return changed()
      }
      schedule(data)
      if (activity && !stopped) channel?.postMessage(session)
    } catch (error) {
      if (stopped || recheck) return
      if (guest) {
        console.warn('暂时无法确认登录状态', error)
        return
      }
      if (Date.now() >= deadline) return expire()
      console.warn('会话时间同步失败，将重试', error)
      clearTimeout(checkTimer)
      checkTimer = setTimeout(() => sync(), Math.min(10_000, (deadline ?? Infinity) - Date.now()))
    } finally {
      clearTimeout(timeout)
      request = null
      if (recheck && !stopped) {
        recheck = false
        sync(undefined, true)
      } else queueReport()
    }
  }

  // 连续打字只发送操作时间。补报末次输入时扣除等待时间，避免用户离开后再多续半分钟。
  function queueReport() {
    if (stopped || !session || request || lastInput == null || reportTimer) return
    const wait = nextReport - Date.now()
    if (wait > 0) {
      reportTimer = setTimeout(() => {
        reportTimer = null
        queueReport()
      }, wait)
      return
    }
    const now = Date.now()
    const age = Math.floor((now - lastInput) / 1000)
    lastInput = null
    if (age < 0 || age > reportInterval / 1000) return sync()
    nextReport = now + reportInterval
    sync({ session, age })
  }

  function input(event) {
    if (!event.isTrusted || document.hidden) return
    lastInput = Date.now()
    queueReport()
  }

  activeMonitor = { channel, verify }
  const options = { capture: true, passive: true, signal: listeners.signal }
  window.addEventListener('storage', event => { if (event.key === sessionChange) verify() }, options)
  window.addEventListener('pageshow', event => { if (event.persisted) sync() }, options)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync() }, options)
  // 通知不携带身份信息，也不延长会话。普通操作只需复核即将过期的提醒。
  if (channel) channel.onmessage = ({ data }) => {
    if (data === sessionChange) verify()
    else if (session === data && deadline - Date.now() <= warningTime) sync()
  }
  // 访客只监听状态变化，不启动活跃上报和到期计时。
  if (guest) return stop
  for (const type of gestures) window.addEventListener(type, input, options)
  window.addEventListener('online', () => sync(), options)
  sync()
  return stop
}
