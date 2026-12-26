import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readdir, realpath, rename, rm, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createPicker } from '../scripts/siteping-picker.mjs'
import { bindSite, findSite, forgetSite } from '../scripts/siteping-sites.mjs'

const parent = 'http://localhost:45173'
const host = '127.0.0.1:52345'
const site = 'http://127.0.0.1:51234'
const other = 'http://localhost:51234'
const posix = { skip: process.platform === 'win32' }

async function projects(t) {
  const oldHome = process.env.HOME
  const home = await realpath(await mkdtemp(join(tmpdir(), 'siteping-binding-')))
  t.after(async () => {
    if (oldHome == null) delete process.env.HOME
    else process.env.HOME = oldHome
    await rm(home, { recursive: true, force: true })
  })
  process.env.HOME = home
  assert.equal(homedir(), home)
  const first = join(home, '我的 本地项目')
  const second = join(home, '另一 项目')
  await mkdir(first, { mode: 0o755 })
  await mkdir(second, { mode: 0o700 })
  return { home, first, second }
}

// 只模拟 HTTP 传输，不启动端口。按真实 iframe 的加载流程从 HTML 取得本次请求的 nonce。
async function openPicker(mode, origin) {
  const picker = createPicker(mode, origin, parent)
  async function request(method, headers, data, url = picker.route) {
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers },
      end(body) { this.body = body },
    }
    await picker.handle({ method, headers, url }, res, async () => Buffer.from(JSON.stringify(data)),
      (response, status, body) => Object.assign(response, { status, body }))
    return res
  }
  const get = (headers, url) => request('GET', {
    host, 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'iframe', referer: parent + '/', ...headers,
  }, null, url)
  const page = await get()
  assert.equal(page.status, 200)
  assert.equal(page.headers['Cache-Control'], 'no-store')
  const nonce = page.body.match(/<script nonce="([^"]+)"/)?.[1]
  assert.ok(nonce && !page.body.includes('__NONCE__'))
  const policy = page.headers['Content-Security-Policy']
  assert.ok(policy.includes("script-src 'nonce-" + nonce + "'") && policy.includes('frame-ancestors ' + parent))
  const post = (data, headers) => request('POST', {
    host, origin: 'http://' + host, 'sec-fetch-site': 'same-origin', 'x-siteping-picker': nonce, ...headers,
  }, data)
  return { get, post, nonce, take: picker.take, list: path => post({ action: 'list', path }) }
}

test('独立目录选择器只接受指定 iframe 和携带当前 nonce 的同源请求', posix, async t => {
  const { home } = await projects(t)
  const { get, post, take } = await openPicker('bind', site)
  assert.equal((await get({ referer: other + '/' })).status, 403)
  assert.equal((await get({ 'sec-fetch-dest': 'document' })).status, 403)
  assert.equal((await get({ 'sec-fetch-mode': 'cors' })).status, 403)
  assert.equal((await get({}, '/folder/invalid')).status, 409)
  const another = await openPicker('bind', site)
  for (const headers of [{ origin: parent }, { 'sec-fetch-site': 'cross-site' },
    { 'x-siteping-picker': undefined }, { 'x-siteping-picker': another.nonce }]) {
    const result = await post({ action: 'list', path: '' }, headers)
    assert.equal(result.status, 403)
    assert.ok(!JSON.stringify(result.body).includes(home))
  }
  await assert.rejects(take('bind', site))
})

test('浏览不授权，禁止替换确认路径，选定的项目只供对应站点和模式消费一次', posix, async t => {
  const { home, first, second } = await projects(t)
  await mkdir(join(home, '.hidden'))
  const { list, post, take } = await openPicker('auto', site)
  const root = await list('')
  assert.equal(root.body.path, home)
  assert.equal(root.body.canChoose, false)
  assert.deepEqual(root.body.folders.sort(), ['我的 本地项目', '另一 项目'].sort())
  assert.equal((await post({ action: 'choose' })).status, 422)
  assert.equal((await list('~/.hidden')).status, 422)
  const project = await list('~/我的 本地项目')
  assert.equal(project.body.canChoose, true)
  assert.equal(project.body.path, first)
  assert.ok(project.body.prompt.includes(site) && project.body.prompt.includes('Codex'))
  await assert.rejects(take('auto', site))
  assert.equal((await post({ action: 'choose', path: second })).status, 422)
  await assert.rejects(take('auto', site))
  assert.equal((await post({ action: 'choose' })).body.done, true)
  assert.equal((await list(second)).status, 409)
  await assert.rejects(take('auto', other))
  await assert.rejects(take('bind', site))
  assert.equal(await findSite(site), null)
  const selected = await take('auto', site)
  assert.equal(selected, first)
  await assert.rejects(take('auto', site))
  const bound = await bindSite(site, selected)
  assert.deepEqual(bound, { name: '我的 本地项目', root: first })
  assert.deepEqual(await findSite(site), bound)
})

test('取消、切换到无效路径或替换目录时不能继续授权，单次选取不改变原绑定', posix, async t => {
  const { first, second } = await projects(t)
  const bound = await bindSite(site, first)
  const cancel = await openPicker('bind', site)
  await cancel.list(second)
  assert.equal((await cancel.post({ action: 'cancel' })).body.done, true)
  await assert.rejects(cancel.take('bind', site), /取消/)
  assert.equal((await cancel.post({ action: 'choose' })).status, 409)

  const manual = await openPicker('manual')
  await manual.list(second)
  assert.equal((await manual.list('relative')).status, 422)
  assert.equal((await manual.post({ action: 'choose' })).status, 422)
  await manual.list(second)
  await manual.post({ action: 'choose' })
  assert.equal(await manual.take('manual'), second)

  for (const confirmed of [false, true]) {
    const picker = await openPicker('bind', site)
    await picker.list(second)
    if (confirmed) assert.equal((await picker.post({ action: 'choose' })).status, 200)
    await rename(second, second + '-old-' + confirmed)
    await mkdir(second, { mode: 0o700 })
    if (!confirmed) assert.equal((await picker.post({ action: 'choose' })).status, 422)
    await assert.rejects(picker.take('bind', site))
  }
  assert.deepEqual(await findSite(site), bound)
})

test('私有记录按来源隔离，改绑失败保留原值，支持改绑、目录失效和解绑', posix, async t => {
  const { home, first, second } = await projects(t)
  await assert.rejects(bindSite(site + '/path', first), /网站来源/)
  await assert.rejects(bindSite(site, home), /主目录/)
  const bound = await bindSite(site, first)
  const dir = join(home, '.local', 'share', 'ayeezblog', 'siteping')
  const records = await readdir(dir)
  assert.equal(records.length, 1)
  const file = join(dir, records[0])
  assert.equal((await stat(dir)).mode & 0o777, 0o700)
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  await chmod(file, 0o644)
  assert.equal(await findSite(site), null)
  await assert.rejects(bindSite(site, second))
  await chmod(file, 0o600)
  for (const origin of [other, 'http://127.0.0.1:51235', 'https://127.0.0.1:51234']) {
    assert.equal(await findSite(origin), null)
  }
  await chmod(second, 0o777)
  await assert.rejects(bindSite(site, second), /其他用户不可写入/)
  await chmod(second, 0o700)
  assert.equal(await bindSite(site, second, AbortSignal.abort()), null)
  assert.deepEqual(await findSite(site), bound)
  await bindSite(other, first)
  const picker = await openPicker('bind', site)
  await picker.list(second)
  await picker.post({ action: 'choose' })
  assert.equal((await bindSite(site, await picker.take('bind', site))).root, second)
  await rename(second, second + '-old')
  await mkdir(second, { mode: 0o700 })
  assert.equal(await findSite(site), null)
  await bindSite(site, second)
  await forgetSite(site)
  assert.equal(await findSite(site), null)
  assert.deepEqual(await findSite(other), bound)
})
