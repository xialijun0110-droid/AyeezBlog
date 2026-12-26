import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { localPreviewURL } from '../src/tools/siteping/previewTarget.js'

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const loadLimit = 15000
class PreviewError extends Error {}

export function parsePreview(raw, page) {
  if (raw == null) return null
  if (typeof raw !== 'string' || raw.length > 5200) throw new Error()
  const { url, width, height, mobile } = JSON.parse(raw)
  if (!url || localPreviewURL(url) !== url || typeof mobile !== 'boolean' ||
      !Number.isInteger(width) || width < 320 || width > 1920 ||
      !Number.isInteger(height) || height < 360 || height > 1600) throw new Error()
  // 已有本地来源时，不允许单独指定另一个项目或端口。
  if (localPreviewURL(page) && new URL(url).origin !== new URL(page).origin) throw new Error()
  return { url, width, height, mobile }
}

// Chrome 使用临时用户目录和父子进程管道，不连接日常浏览器，也不暴露调试端口。
function launch(profile, signal) {
  const child = spawn(chrome, [
    '--headless', '--remote-debugging-pipe', '--user-data-dir=' + profile,
    // 临时预览不保存凭据，避免新建浏览器配置时唤起 macOS 登录钥匙串。
    '--use-mock-keychain', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--no-proxy-server', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const input = child.stdio[3], output = child.stdio[4]
  const pending = new Map()
  const closed = new Promise(resolve => child.once('close', resolve))
  const session = { onEvent: null }
  let id = 0, buffer = '', failure
  function fail(reason) {
    failure ??= reason
    for (const promise of pending.values()) promise.reject(failure)
    pending.clear()
    if (child.exitCode === null && !child.killed) child.kill()
  }
  const abort = () => fail(new Error())
  child.on('error', abort)
  child.on('close', abort)
  input.on('error', abort)
  output.on('error', abort)
  signal.addEventListener('abort', abort, { once: true })
  output.setEncoding('utf8')
  output.on('data', chunk => {
    buffer += chunk
    if (buffer.length > 12 * 1024 * 1024) return abort()
    let end
    while ((end = buffer.indexOf('\0')) !== -1) {
      try {
        const packet = JSON.parse(buffer.slice(0, end))
        buffer = buffer.slice(end + 1)
        const p = pending.get(packet.id)
        if (p) {
          pending.delete(packet.id)
          if (packet.error) p.reject(new Error())
          else p.resolve(packet.result)
        } else if (packet.sessionId === session.id) {
          session.onEvent?.(packet.method, packet.params)
        }
      } catch (error) {
        return fail(error)
      }
    }
  })
  session.call = (method, params, sessionId = session.id) => new Promise((resolve, reject) => {
    if (failure) return reject(failure)
    pending.set(++id, { resolve, reject })
    input.write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
  session.close = async () => {
    signal.removeEventListener('abort', abort)
    if (!failure) session.call('Browser.close', {}, null).catch(abort)
    const force = setTimeout(() => child.kill('SIGKILL'), 1500)
    await closed
    clearTimeout(force)
  }
  session.fail = fail
  return session
}

async function openPage(session, target) {
  const { call } = session
  const { url, width, height, mobile } = target
  const origin = new URL(url).origin
  const documentUrl = url.split('#', 1)[0]
  await call('Browser.setDownloadBehavior', { behavior: 'deny' })
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  session.id = (await call('Target.attachToTarget', { targetId, flatten: true })).sessionId
  await call('Page.enable')
  await call('Network.enable')
  await call('Network.setCacheDisabled', { cacheDisabled: true })
  await call('Network.setBypassServiceWorker', { bypass: true })
  await call('Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] })
  await call('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 })
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await call('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
  const frame = (await call('Page.getFrameTree')).frameTree.frame.id
  let loaded = false, validResponse = false, lastResponse = 0
  session.onEvent = (event, data) => {
    if (event === 'Fetch.requestPaused') {
      const { requestId, request, resourceType, frameId } = data
      // 只截批准的页面，跳转到登录页或其他地址时不可将其当成修改结果。
      const dest = new URL(request.url)
      if (resourceType === 'Document' && frameId === frame &&
          (dest.href !== documentUrl || data.redirectedRequestId)) {
        throw new PreviewError('预览地址发生跳转，请检查是否需要登录。')
      }
      const allow = dest.origin === origin && ['GET', 'HEAD'].includes(request.method) &&
        (resourceType !== 'Document' || frameId === frame)
      const answer = allow ? call('Fetch.continueRequest', { requestId })
        : call('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
      answer.catch(session.fail)
    } else if (event === 'Network.responseReceived') {
      lastResponse = Date.now()
      if (data.type === 'Document' && data.frameId === frame) {
        validResponse = data.response.status >= 200 && data.response.status < 300 &&
          ['text/html', 'application/xhtml+xml'].includes(data.response.mimeType)
      }
    } else if (event === 'Network.loadingFailed' && data.type === 'Document' && !data.canceled) {
      throw new PreviewError('本地预览不可用，请检查地址和开发服务。')
    } else if (event === 'Page.loadEventFired') loaded = true
    else if (event === 'Page.javascriptDialogOpening') throw new PreviewError('预览页需要交互，无法自动截图。')
  }

  return async (reload = false) => {
    loaded = validResponse = false
    const result = reload ? await call('Page.reload', { ignoreCache: true }) : await call('Page.navigate', { url })
    if (result.errorText) throw new PreviewError('本地预览不可用，请检查地址和开发服务。')
    // 等待页面加载、前端渲染及字体就绪，避免只拍到空白的 SPA 外壳。
    const started = Date.now()
    for (;;) {
      await pause(120)
      const { result } = await call('Runtime.evaluate', {
        expression: 'document.readyState === "complete" && document.fonts.status === "loaded" && !!document.body?.getBoundingClientRect().height',
        returnByValue: true,
      })
      if (loaded && validResponse && result?.value && Date.now() - Math.max(lastResponse, started) >= 550) break
      if (loaded && !validResponse) throw new PreviewError('本地预览未返回正常网页，请核对路由和服务状态。')
    }
    const current = (await call('Page.getFrameTree')).frameTree.frame
    if (current.url + (current.urlFragment || '') !== url || current.unreachableUrl) {
      throw new PreviewError('预览地址发生跳转，请检查是否需要登录。')
    }
    const { data } = await call('Page.captureScreenshot', { format: 'jpeg', quality: 92, fromSurface: true })
    if (!data?.startsWith('/9j/') || data.length > 6 * 1024 * 1024) throw new PreviewError('预览截图过大或无效。')
    return 'data:image/jpeg;base64,' + data
  }
}

// 截图失败不能吞掉写入错误，也不能把成功的写入误报为失败并再次执行。
export async function compareOnWrite(target, signal, write) {
  signal.throwIfAborted()
  if (!target) return write()
  let profile, session, timer, capture, before
  const warning = error => ({ warning: error instanceof PreviewError ? error.message : '自动截图未完成，请检查本机 Chrome 和预览页面。' })
  function deadline() {
    timer = setTimeout(() => session.fail(new PreviewError('本地预览加载超时。')), loadLimit)
  }
  try {
    let failure
    try {
      if (!existsSync(chrome)) throw new PreviewError('未找到本机 Google Chrome，无法自动截图。')
      profile = await mkdtemp(join(tmpdir(), 'siteping-preview-'))
      signal.throwIfAborted()
      session = launch(profile, signal)
      deadline()
      capture = await openPage(session, target)
      before = await capture()
    } catch (error) {
      failure = warning(error)
    } finally {
      clearTimeout(timer)
    }
    signal.throwIfAborted()
    await write()
    if (failure) return failure
    try {
      deadline()
      await pause(650, undefined, { signal })
      let after = await capture(true)
      // 有些开发服务晚于文件落盘完成构建。只重试刷新，不重复写文件。
      if (after === before) {
        await pause(1500, undefined, { signal })
        after = await capture(true)
      }
      return { before, after, unchanged: before === after }
    } catch (error) {
      return warning(error)
    }
  } finally {
    clearTimeout(timer)
    await session?.close()
    if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 3 }).catch(() => console.warn('预览临时目录清理失败。'))
  }
}
