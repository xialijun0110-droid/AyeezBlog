import assert from 'node:assert/strict'
import test from 'node:test'
import { localPreviewURL, previewTarget } from '../src/tools/siteping/previewTarget.js'
import { composeTask } from '../src/tools/siteping/task.js'
import { compareOnWrite, parsePreview } from '../scripts/siteping-preview.mjs'

const source = { shot: true, url: 'localhost:5173/ride?q=test#/book', width: 920, height: 449 }
const target = previewTarget(source, [{ scope: 2 }])

test('预览保留本地路由，模型任务只含去参数、去片段的来源', () => {
  assert.equal(target.url, 'http://localhost:5173/ride?q=test#/book')
  assert.deepEqual(parsePreview(JSON.stringify(target), 'http://localhost:5173/ride'), target)
  const task = composeTask(source, 0, [{ scope: 2, title: '按钮', note: '换文案', box: [0, 0, 1, 1] }])
  assert.doesNotMatch(task, /q=test|#\/book/)
  assert.equal(previewTarget({ ...source, example: true }, []), null)
  const online = { ...source, url: 'https://shop.example.com/ride' }
  assert.equal(previewTarget(online, []), null)
  assert.equal(previewTarget({ ...online, previewUrl: source.url }, []).url, target.url)
})

test('拒绝本机之外的地址、凭据、工作台自身和失控的截图尺寸', () => {
  for (const url of ['javascript:alert(1)', 'file:///tmp/a', 'https://localhost.evil.com', 'http://localhost@localhost',
    'http://192.168.1.1', 'http://[::2]', 'http://localhost:45173/tools/siteping', 'http://127.0.0.1:45173/__siteping/connect']) {
    assert.equal(localPreviewURL(url), '')
    assert.throws(() => parsePreview(JSON.stringify({ ...target, url })))
  }
  assert.equal(localPreviewURL('[::1]:5173/test'), 'http://[::1]:5173/test')
  assert.throws(() => parsePreview(JSON.stringify(target), 'http://localhost:5174/ride'))
  for (const update of [{ width: 10000 }, { height: 0 }, { width: 350.1 }, { mobile: 'yes' }]) {
    assert.throws(() => parsePreview(JSON.stringify({ ...target, ...update })))
  }
})

test('高分屏手机截图使用手机断点，电脑端保持原始视口', () => {
  const phone = previewTarget({ ...source, width: 1170, height: 2532 }, [{ scope: 1 }])
  assert.deepEqual([phone.width, phone.height, phone.mobile], [390, 844, true])
  assert.deepEqual([target.width, target.height, target.mobile], [920, 449, false])
})

test('未配置预览时不启动浏览器，写入只执行一次且冲突原样抛出', async () => {
  const signal = new AbortController().signal
  let calls = 0
  await compareOnWrite(null, signal, async () => { ++calls })
  assert.equal(calls, 1)
  await assert.rejects(compareOnWrite(null, signal, async () => { throw new Error('写入冲突') }), /写入冲突/)
  const write = async () => { ++calls }
  await assert.rejects(compareOnWrite(target, AbortSignal.abort(), write), { name: 'AbortError' })
  assert.equal(calls, 1)
})
