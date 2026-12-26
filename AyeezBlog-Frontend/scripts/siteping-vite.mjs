import { fork } from 'node:child_process'
import { resolve } from 'node:path'

const endpoint = '/__siteping/connect'
const hosts = new Set(['localhost:45173', '127.0.0.1:45173'])
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const maxSessions = 3
const startupTimeout = 10000

function authorized(req) {
  const h = req.headers
  // 只信任直连的本机请求，不根据代理头放行。
  return loopback.has(req.socket.remoteAddress) &&
    hosts.has(h.host) && h.origin === 'http://' + h.host &&
    h['sec-fetch-site'] === 'same-origin' && h['x-siteping'] === 'connect' &&
    h.referer?.split('?', 1)[0] === h.origin + '/tools/siteping' &&
    !h.forwarded && !h['x-forwarded-for']
}

function reply(res, status, data) {
  if (res.destroyed || res.writableEnded) return
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(JSON.stringify(data))
}

function stop(child) {
  if (!child.pid || child.killed || child.exitCode !== null || child.signalCode) return
  child.kill('SIGTERM')
  const force = setTimeout(() => child.kill('SIGKILL'), 5000)
  force.unref()
  child.once('close', () => clearTimeout(force))
}

export const sitepingLocal = {
  name: 'siteping-local',
  apply: 'serve',
  configureServer(server) {
    const root = server.config.root
    const entry = resolve(root, 'scripts/siteping-codex.mjs')
    const sessions = new Set()
    let closing = false
    server.httpServer?.once('close', () => {
      closing = true
      sessions.forEach(stop)
    })
    server.middlewares.use((req, res, next) => {
      if (req.url?.split('?', 1)[0] !== endpoint) return next()
      if (req.method !== 'POST') return reply(res, 405, { error: '仅支持 POST 请求。' })
      if (!authorized(req)) return reply(res, 403, { error: '请从本机 SitePing 开发页面连接。' })
      if (req.url !== endpoint || req.headers['transfer-encoding'] || (req.headers['content-length'] ?? '0') !== '0') {
        return reply(res, 400, { error: '配对请求不接受任何参数。' })
      }
      if (closing) return reply(res, 503, { error: '开发服务正在关闭。' })
      if (sessions.size >= maxSessions) return reply(res, 429, { error: '本机连接已满，请结束现有会话或稍后再试。' })

      // 脚本和参数固定在开发服务器一侧。配对后子进程自行处理审批与到期退出。
      const unavailable = { error: '本机连接启动失败，请重试或手动配对。' }
      let child
      try {
        child = fork(entry, [], { cwd: root, execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
      } catch {
        return reply(res, 503, unavailable)
      }
      sessions.add(child)
      const timer = setTimeout(() => finish(504, { error: '本机连接启动超时，请重试。' }), startupTimeout)
      let pending = true
      function finish(status, data) {
        if (!pending) return
        pending = false
        clearTimeout(timer)
        if (status !== 200 || res.destroyed) stop(child)
        reply(res, status, data)
      }
      res.once('close', () => {
        if (!res.writableFinished) {
          clearTimeout(timer)
          pending = false
          stop(child)
        }
      })
      child.once('error', () => finish(503, unavailable))
      child.once('close', () => {
        sessions.delete(child)
        finish(503, unavailable)
      })
      child.once('message', (message) => {
        const { port, key } = message ?? {}
        if (closing || !Number.isInteger(port) || port < 1024 || port > 65535 ||
            typeof key !== 'string' || !/^[a-f0-9]{32}$/i.test(key)) {
          return finish(503, unavailable)
        }
        finish(200, { port, key })
      })
    })
  },
}
