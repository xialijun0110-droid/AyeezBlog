import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileFunction } from 'node:vm'
import { markRaw } from 'vue'
import { parse } from 'vue/compiler-sfc'
import ts from 'typescript'

// 直接执行详情页的加载方法，隔离网络、排版和统计，避免在测试里重写加载顺序。
const file = new URL('../src/views/PostDetail.vue', import.meta.url)
const { descriptor } = parse(readFileSync(file, 'utf8'))
const { outputText } = ts.transpileModule(descriptor.script.content, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const loadComponent = compileFunction(outputText, ['require', 'exports'], { filename: file.pathname })

function detail({ editing = false, missing = false, fail = false } = {}) {
  const events = []
  const modules = {
    vue: { markRaw },
    '@/api': { fetchPostById: async id => missing ? { code: 404 } : { code: 200, data: { id, editing } } },
    '@/utils/postHighlight': { loadHighlighter: async () => events.push('资源就绪') },
    '../../../AyeezBlog-AuthUI/articleRendering.mjs': { mayHaveMath: () => false },
    '@/utils/postRenderer': {
      createPostRenderer: () => ({
        markdown: '示例',
        render() {
          events.push('排版')
          if (fail) throw Error('排版失败')
          return { frontMatter: {}, html: '<p>示例</p>' }
        },
      }),
    },
    '../studio': {
      trackReading(id) {
        events.push('开始 ' + id)
        return () => events.push('结束 ' + id)
      },
    },
  }
  const exports = {}
  loadComponent(name => modules[name] ?? {}, exports)
  const { loadPost } = exports.default.methods
  return { page: { id: 'a', loadPost, applyPostSeo() {} }, events }
}

test('阅读统计从资源就绪后、正文排版前开始，切换文章先结束旧计时', async () => {
  const { page, events } = detail()
  await page.loadPost('a')
  page.id = 'b'
  await page.loadPost('b')
  assert.deepEqual(events, ['资源就绪', '开始 a', '排版', '资源就绪', '结束 a', '开始 b', '排版'])
})

test('编辑中、已失效的请求和 404 不开启阅读计时', async () => {
  const draft = detail({ editing: true })
  await draft.page.loadPost('a')
  assert.deepEqual(draft.events, ['资源就绪', '排版'])
  const missing = detail({ missing: true })
  await missing.page.loadPost('a')
  assert.equal(missing.page.postNotFound, true)
  assert.deepEqual(missing.events, [])
  const stale = detail()
  await stale.page.loadPost('old')
  assert.deepEqual(stale.events, [])
})

test('排版失败时立即停止计时，不把错误页停留算作阅读', async t => {
  t.mock.method(console, 'error', () => {})
  const { page, events } = detail({ fail: true })
  await page.loadPost('a')
  assert.equal(page.loadError, true)
  assert.equal(page.stopReading, null)
  assert.deepEqual(events, ['资源就绪', '开始 a', '排版', '结束 a'])
})
