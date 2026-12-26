import { randomBytes } from 'node:crypto'
import { opendir, readFile, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'
import { FileError, projectRoot } from './siteping-files.mjs'
import { identity } from './siteping-sites.mjs'

const invalid = '目录选择已失效，请重新选择。'
const token = () => randomBytes(20).toString('hex')

async function listDirectory(path) {
  if (typeof path !== 'string' || path.length > 4096 || /[\x00-\x1f]/.test(path)) throw new FileError('请输入有效目录。')
  const home = await realpath(homedir())
  const input = !path || path === '~' ? home : path.startsWith('~/') ? join(home, path.slice(2)) : path
  if (!isAbsolute(input) || input.startsWith('//')) throw new FileError('请输入以 / 或 ~/ 开头的目录。')
  const root = await realpath(input)
  const parts = relative(home, root).split(sep)
  if (parts.some(part => part !== '..' && part.startsWith('.'))) throw new FileError('不能选择隐藏目录。')
  // 可从主目录浏览，或直接前往自己拥有的本地项目。主目录不能授权。
  const id = root === home ? null : await identity(root)
  const folders = []
  for await (const entry of await opendir(root)) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(entry.name)) continue
    folders.push(entry.name)
    if (folders.length === 500) break
  }
  return { path: root, id, folders: folders.sort((a, b) => a.localeCompare(b, 'zh-CN')) }
}

// 选择器与博客使用不同的源。父页面只得到一次性窗口地址，无法读取目录列表、提交磁盘路径或代选。
export function createPicker(mode, site, parent) {
  const route = '/folder/' + token()
  const nonce = token()
  const prompt = (site ? '为 ' + site + ' 绑定本机项目。' : '仅本次使用，不保存绑定。') +
    (mode === 'auto' ? '选择后将发送任务、标注图和相关源码给 Codex，写入前仍需确认。' :
      mode === 'bind' ? '只保存绑定，不发送代码。' : '下一步手动选择源码。')
  let current, selected, done = false, working = false

  async function handle(req, res, readBody, reply) {
    if (done || working || req.url !== route) return reply(res, 409, { error: invalid })
    working = true
    try {
      if (req.method === 'GET' && req.headers['sec-fetch-dest'] === 'iframe' &&
          req.headers['sec-fetch-mode'] === 'navigate' && req.headers.referer === parent + '/') {
        const page = await readFile(new URL('./siteping-picker.html', import.meta.url), 'utf8')
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store', 'Referrer-Policy': 'origin', 'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-" +
            nonce + "'; base-uri 'none'; form-action 'none'; frame-ancestors " + parent,
        })
        return res.end(page.replaceAll('__NONCE__', nonce))
      }
      if (req.method !== 'POST' || req.headers.origin !== 'http://' + req.headers.host ||
          req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['x-siteping-picker'] !== nonce) {
        return reply(res, 403, { error: invalid })
      }
      const data = JSON.parse((await readBody(req, 8192)).toString('utf8'))
      if (data.action === 'list') {
        current = null
        const { path, folders, id } = await listDirectory(data.path)
        current = { path, id }
        return reply(res, 200, { path, folders, prompt, canChoose: !!id })
      }
      if (Object.keys(data).length !== 1 || !['cancel', 'choose'].includes(data.action)) throw new FileError(invalid)
      if (data.action === 'choose') {
        if (!current?.id || await projectRoot(current.path) !== current.path ||
            await identity(current.path) !== current.id) throw new FileError(invalid)
        selected = current
      }
      done = true
      return reply(res, 200, { done })
    } catch (error) {
      return reply(res, 422, { error: error instanceof FileError ? error.message : '无法访问目录，请检查路径和权限。' })
    } finally {
      working = false
    }
  }

  async function take(action, origin) {
    if (!done || action !== mode || origin !== site) throw new FileError(invalid)
    if (!selected) throw new FileError('已取消选择，未发送任务，原绑定不变。')
    const { path, id } = selected
    selected = null
    if (await projectRoot(path) !== path || await identity(path) !== id) throw new FileError(invalid)
    return path
  }
  return { route, handle, take }
}
