import { locale, t } from '../../i18n/index.js'
import { LocalError, requestLocal } from './localConnection.js'

// 使用连接器独立来源的选择页。外层工作台只接收完成通知，绑定/发送由服务端消费一次性选择。
export async function chooseFolder(pair, mode, page, signal) {
  const result = await requestLocal(pair, 'pick', { mode, page }, signal)
  if (result.matched && mode === 'auto') return
  if (!/^\/folder\/[0-9a-f]{40}$/.test(result.picker)) throw new LocalError('无法打开本机目录选择器。')
  signal.throwIfAborted()
  const origin = 'http://127.0.0.1:' + pair.port
  const dialog = document.createElement('dialog')
  const frame = document.createElement('iframe')
  dialog.setAttribute('aria-label', t('选择本地项目目录'))
  dialog.className = 'sp-folder-dialog'
  frame.title = t('选择项目目录')
  frame.referrerPolicy = 'origin'
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms')
  // 片段仅供选择页读取，不改变连接器核验的一次性地址。
  frame.src = origin + result.picker + (locale.value === 'en' ? '#en' : '')
  dialog.append(frame)
  document.body.append(dialog)
  try {
    await new Promise((resolve, reject) => {
      const loading = setTimeout(() => finish(new LocalError('目录选择器未能加载，请检查浏览器是否允许访问本机后重试。')), 10000)
      const timer = setTimeout(() => finish(new LocalError('目录选择已超时，请重试。')), 150000)
      function finish(error) {
        clearTimeout(loading)
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        window.removeEventListener('message', receive)
        if (error) reject(error)
        else resolve()
      }
      function cancel() { finish(new LocalError('已取消选择，原绑定不变。')) }
      function receive(event) {
        if (event.origin !== origin || event.source !== frame.contentWindow) return
        if (event.data === 'siteping-picker-ready') clearTimeout(loading)
        if (event.data === 'siteping-picker-cancel') cancel()
        if (event.data === 'siteping-picker-done') finish()
      }
      signal.addEventListener('abort', cancel, { once: true })
      window.addEventListener('message', receive)
      dialog.oncancel = cancel
      dialog.onclick = event => { if (event.target === dialog) cancel() }
      try { dialog.showModal() } catch { finish(new LocalError('浏览器无法显示目录选择器，请更新浏览器后重试。')) }
    })
  } catch (error) {
    if (pair.automatic) await requestLocal(pair, 'close', {}).catch(() => {})
    throw new LocalError(error.message, pair.automatic)
  } finally {
    dialog.close()
    dialog.remove()
  }
}
