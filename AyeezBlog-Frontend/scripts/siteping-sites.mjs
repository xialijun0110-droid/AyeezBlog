import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, realpath, rename, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, sep } from 'node:path'
import { FileError, projectRoot } from './siteping-files.mjs'

const storageError = '无法安全访问 SitePing 本机授权记录，请检查目录和文件权限。'

// 只接受浏览器规范化后的 origin，路径、账号、查询参数等均不能参与授权。
function siteKey(origin) {
  if (typeof origin !== 'string' || origin.length > 2048 || !/^https?:\/\//.test(origin) ||
      !URL.canParse(origin) || new URL(origin).origin !== origin) {
    throw new FileError('请提供有效的网站来源，包含协议、主机和可选端口。')
  }
  return createHash('sha256').update(origin).digest('hex') + '.json'
}

async function recordFile(key, create = false) {
  let dir = await realpath(homedir())
  // 不跟随用户目录下被替换的链接，不修改已有目录的权限。
  for (const part of ['.local', 'share', 'ayeezblog', 'siteping']) {
    dir = join(dir, part)
    if (create) {
      try {
        await mkdir(dir, { mode: 0o700 })
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      }
    }
    const stat = await lstat(dir)
    const unsafe = part === 'siteping' ? (stat.mode & 0o777) !== 0o700 : stat.mode & 0o022
    if (!stat.isDirectory() || stat.uid !== process.getuid() || unsafe) throw new FileError(storageError)
  }
  if (await realpath(dir) !== dir) throw new FileError(storageError)
  return join(dir, key)
}

function privateFile(stat) {
  return stat.isFile() && stat.uid === process.getuid() && stat.nlink === 1 &&
    (stat.mode & 0o7777) === 0o600 && stat.size <= 16384
}

async function readRecord(file, origin) {
  if (!privateFile(await lstat(file))) throw new FileError(storageError)
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    if (!privateFile(await handle.stat()) || await realpath(file) !== file) throw new FileError(storageError)
    const data = JSON.parse(await handle.readFile('utf8'))
    if (data?.origin !== origin) throw new FileError(storageError)
    return data
  } finally {
    await handle.close()
  }
}

// 目录中的文件增删会改变目录修改时间，使用设备、目录编号和创建时间识别原目录。
export async function identity(root) {
  const stat = await lstat(root, { bigint: true })
  if (!stat.isDirectory() || stat.uid !== BigInt(process.getuid()) || (stat.mode & 0o022n)) {
    throw new FileError('请选择本机当前用户拥有、其他用户不可写入的项目目录。')
  }
  return [stat.dev, stat.ino, stat.birthtimeNs].join(':')
}

export async function findSite(origin) {
  const key = siteKey(origin)
  try {
    const file = await recordFile(key)
    const { root, id } = await readRecord(file, origin)
    if (!isAbsolute(root) || await projectRoot(root) !== root || await identity(root) !== id) return null
    return { name: basename(root), root }
  } catch {
    // 授权缺失、目录易主或记录异常时，必须重新选择项目目录。
    return null
  }
}

// 仅接受本机独立选择器已经核对过的目录，业务接口不接收磁盘路径。
export async function bindSite(origin, root, signal) {
  const key = siteKey(origin)
  if (signal?.aborted) return null
  if (await projectRoot(root) !== root) throw new FileError(storageError)
  try {
    const id = await identity(root)
    const file = await recordFile(key, true)
    const dir = dirname(file)
    if (dir === root || dir.startsWith(root + sep) || root.startsWith(dir + sep)) throw new FileError(storageError)
    const existing = await lstat(file).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (existing && !privateFile(existing)) throw new FileError(storageError)
    const temp = join(dir, randomUUID() + '.tmp')
    const handle = await open(temp, 'wx', 0o600)
    let saved = false
    try {
      await handle.writeFile(JSON.stringify({ origin, root, id }))
      await handle.sync()
      if (signal?.aborted) return null
      // 同一站点更换项目时仅在新记录完整落盘后替换原记录。
      await rename(temp, file)
      saved = true
    } finally {
      await handle.close()
      if (!saved) await unlink(temp)
    }
    // 立即按发送任务时的同一套校验回读，避免界面显示已绑定却无法再次匹配。
    const project = await findSite(origin)
    if (project?.root !== root) throw new FileError('未能核实站点绑定，请重新选择项目。')
    return project
  } catch (error) {
    if (error instanceof FileError) throw error
    throw new FileError(storageError)
  }
}

export async function forgetSite(origin) {
  try {
    const file = await recordFile(siteKey(origin))
    await readRecord(file, origin)
    await unlink(file)
  } catch (error) {
    if (error.code === 'ENOENT') return
    if (error instanceof FileError) throw error
    throw new FileError(storageError)
  }
}
