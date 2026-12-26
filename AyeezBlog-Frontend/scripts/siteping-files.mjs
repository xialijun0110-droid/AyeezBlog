import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { access, lstat, open, opendir, realpath, rename, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, parse, sep } from 'node:path'

export class FileError extends Error {}

const maxBytes = 160 * 1024
const maxFiles = 8
const excluded = /^(node_modules|vendor|bower_components|target|dist|build|out|coverage|venv|site-packages|__pycache__|generated|cache|logs?|backups?|secrets?|credentials?|config|keys?)$/i
const source = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|xhtml|css|s[ac]ss|less|styl|wxml|wxss|java|kts?|swift|dart|py|php|go|rs|rb|cs)$/i
const sensitive = /(?:config|settings|credentials?|secrets?|privatekey|apikey|keystore|(?:^|[._-])(?:private|token|password|passwd|env|pem|generated|min|bundle))(?:[._-]|$)/i

function segment(name) {
  return name && !name.startsWith('.') && !excluded.test(name) && !/[:\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name)
}

// 扫描和显式选择共用规则，不能通过手填相对路径绕过筛选。
function eligible(path) {
  if (typeof path !== 'string' || !source.test(path)) return false
  const parts = path.split('/')
  return parts.length <= 20 && parts.every(segment) && !sensitive.test(parts.at(-1))
}

export async function projectRoot(input) {
  try {
    if (typeof input !== 'string' || !input.trim() || /^[/\\]{2}/.test(input)) throw new FileError()
    const root = await realpath(input)
    const home = await realpath(homedir())
    if (root !== parse(root).root && root !== home && !home.startsWith(root + sep) &&
        segment(parse(root).base) && (await lstat(root)).isDirectory()) return root
  } catch {
    // 不向浏览器返回操作系统错误中的绝对路径。
  }
  throw new FileError('请选择有效的项目目录，不能选择系统根目录或用户主目录。')
}

function regular(stat) {
  return stat.isFile() && stat.nlink === 1 && stat.size <= maxBytes && !(stat.mode & 0o7000)
}

export async function listFiles(root) {
  const files = []
  let truncated = false
  let visited = 0
  const dirs = ['']
  for (const relative of dirs) {
    const dir = join(root, relative)
    try {
      if (await realpath(dir) !== dir) continue
      for await (const entry of await opendir(dir)) {
        if (++visited > 20000 || files.length >= 3000) return { files: files.sort(), truncated: true }
        if (!segment(entry.name)) continue
        const path = relative ? relative + '/' + entry.name : entry.name
        if (entry.isDirectory()) {
          if (path.split('/').length < 20) dirs.push(path)
          else truncated = true
        } else if (entry.isFile() && eligible(path)) {
          const stat = await lstat(join(root, path))
          if (regular(stat)) files.push(path)
        }
      }
    } catch {
      if (!relative) throw new FileError('无法读取项目目录，请检查目录权限。')
      truncated = true
    }
  }
  return { files: files.sort(), truncated }
}

const stale = '项目文件已变化或无法安全读取，请重新生成方案。'
const version = stat => [stat.dev, stat.ino, stat.size, stat.mode, stat.mtimeMs, stat.ctimeMs].join(':')

async function readSource(root, path) {
  if (!eligible(path)) throw new FileError('只能选择项目内的常规源码文件。')
  const file = join(root, path)
  let handle
  try {
    // realpath 核对每一级父目录，O_NOFOLLOW 避免打开时跟随被替换的末级链接。
    if (await realpath(file) !== file || !regular(await lstat(file))) throw new FileError(stale)
    handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = await handle.stat()
    if (!regular(stat)) throw new FileError(stale)
    const bytes = Buffer.alloc(stat.size)
    const { bytesRead } = await handle.read(bytes)
    if (bytesRead !== stat.size || await realpath(file) !== file || version(await lstat(file)) !== version(stat)) {
      throw new FileError(stale)
    }
    if (bytes.includes(0) || !bytes.equals(Buffer.from(bytes.toString('utf8')))) {
      throw new FileError('仅支持 UTF-8 文本源码文件。')
    }
    const bom = bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))
    return { path, text: bytes.toString('utf8', bom ? 3 : 0), bom, version: version(stat), mode: stat.mode & 0o777 }
  } catch (error) {
    if (error instanceof FileError) throw error
    throw new FileError(stale)
  } finally {
    await handle?.close()
  }
}

export async function snapshot(root, paths) {
  if (!Array.isArray(paths) || !paths.length || paths.length > maxFiles || new Set(paths).size !== paths.length) {
    throw new FileError('请选择 1 至 8 个不重复的源码文件。')
  }
  let bytes = 0
  const files = []
  for (const path of paths) {
    const file = await readSource(root, path)
    bytes += Buffer.byteLength(file.text) + (file.bom ? 3 : 0)
    if (bytes > maxBytes) throw new FileError('所选文件总计超过 160 KiB，请缩小选择范围。')
    files.push(file)
  }
  return files
}

// 所有片段都以同一份原文定位，不能让前一次替换产生下一次替换的目标。
export function buildChanges(files, edits) {
  if (!Array.isArray(edits) || !edits.length || edits.length > 40) {
    throw new FileError('需要 1 至 40 处可核对的源码修改。')
  }
  const groups = new Map()
  for (const edit of edits) {
    const file = files.find(f => f.path === edit?.path)
    if (!file) throw new FileError('方案包含未选择的文件，已拒绝。')
    const eol = file.text.match(/\r?\n/)?.[0] || '\n'
    const normalize = value => {
      if (typeof value !== 'string' || !value.isWellFormed() || /\0|\r(?!\n)/.test(value)) {
        throw new FileError('方案中的文字片段无效。')
      }
      return value.replace(/\r?\n/g, eol)
    }
    const before = normalize(edit.before)
    const after = normalize(edit.after)
    const start = file.text.indexOf(before)
    if (!before || before === after || start < 0 || file.text.indexOf(before, start + 1) !== -1) {
      throw new FileError('原文片段不唯一、不匹配或没有变化，请重新生成方案。')
    }
    if (!groups.has(file)) groups.set(file, [])
    groups.get(file).push({ start, before, after })
  }
  const changes = []
  for (const [file, parts] of groups) {
    let cursor = 0
    let text = ''
    const ordered = []
    for (const { start, before, after } of parts.sort((a, b) => a.start - b.start)) {
      if (start < cursor) throw new FileError('方案中的修改范围相互重叠，请重新生成。')
      text += file.text.slice(cursor, start) + after
      cursor = start + before.length
      ordered.push({ before, after, line: file.text.slice(0, start).split('\n').length })
    }
    text += file.text.slice(cursor)
    if (text.startsWith('\ufeff')) throw new FileError('方案不能自行添加文件编码标记。')
    if (!text.trim() || text === file.text || Buffer.byteLength(text) + (file.bom ? 3 : 0) > maxBytes) {
      throw new FileError('方案会清空文件、无实际变化或超过文件大小限制。')
    }
    changes.push({ path: file.path, text, edits: ordered })
  }
  return changes
}

async function unchanged(root, expected) {
  const current = await readSource(root, expected.path)
  if (current.version !== expected.version || current.text !== expected.text || current.bom !== expected.bom) {
    throw new FileError(stale)
  }
}

// 在同目录写入完整临时文件，最后再替换，避免读到半截文件。
async function replace(root, expected, text) {
  const file = join(root, expected.path)
  const temp = join(dirname(file), '.siteping-' + randomUUID() + '.tmp')
  await unchanged(root, expected)
  if (!(expected.mode & 0o222)) throw new FileError('写入失败，目标文件为只读。')
  await access(file, constants.W_OK)
  const handle = await open(temp, 'wx', 0o600)
  const isOwned = async () => {
    const opened = await handle.stat()
    const entry = await lstat(temp)
    return entry.dev === opened.dev && entry.ino === opened.ino && entry.nlink === 1 && await realpath(temp) === temp
  }
  try {
    await handle.writeFile((expected.bom ? '\ufeff' : '') + text)
    await handle.chmod(expected.mode)
    await handle.sync()
    if (!await isOwned()) throw new FileError(stale)
    await unchanged(root, expected)
    await rename(temp, file)
    return { ...expected, text, version: version(await handle.stat()) }
  } catch (error) {
    if (await isOwned()) await unlink(temp)
    throw error
  } finally {
    await handle.close()
  }
}

export async function applyChanges(root, files, changes) {
  const written = []
  try {
    // 即使仅作为上下文提供的文件有变化，也要求重新审阅方案。
    for (const file of files) await unchanged(root, file)
    for (const change of changes) {
      const original = files.find(file => file.path === change.path)
      if (!original) throw new FileError('方案中包含未选择的文件。')
      const saved = await replace(root, original, change.text)
      written.push({ original, saved })
    }
    for (const file of files) {
      const result = written.find(entry => entry.original === file)
      await unchanged(root, result?.saved ?? file)
    }
  } catch (error) {
    let conflict = false
    for (const { original, saved } of written.reverse()) {
      try {
        // 只恢复仍是本次写入版本的文件，保留外部并发编辑。
        await replace(root, saved, original.text)
      } catch {
        conflict = true
      }
    }
    if (conflict) throw new FileError('写入中断，部分文件无法安全恢复。请先核对项目中的差异。')
    if (error instanceof FileError) throw error
    throw new FileError('写入失败，请检查文件权限和剩余空间后重试。')
  }
}
