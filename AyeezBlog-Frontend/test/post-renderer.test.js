import test from 'node:test'
import assert from 'node:assert/strict'
import DOMPurify from 'dompurify'
import texmath from 'markdown-it-texmath'
import { createPostRenderer } from '../src/utils/postRenderer.js'
import { postToc } from '../src/utils/postToc.js'

// Node 无浏览器 DOM。这里只验证清洗的调用位置、输入和返回值，清洗效果由浏览器回归。
function observeSanitizer(t, sanitize = html => html) {
  DOMPurify.sanitize = sanitize
  t.after(() => { delete DOMPurify.sanitize })
}

test('详情优先使用 category 和 format，Markdown 的重复标题保留锚点并按出现顺序定位', t => {
  observeSanitizer(t)
  const body = '# 同名\n## 同名\n\n```js\n# 代码内标题\n```\n<b>文本</b>'
  const reader = createPostRenderer({
    content: '---\ncategory: 主类\ncategories: [备用]\nformat: markdown\ncontentFormat: html\n---\n' + body,
    tags: 'Vue、Java，Vue',
  })
  assert.equal(reader.markdown, body)
  const { frontMatter, headings, html } = reader.render()
  assert.deepEqual(frontMatter.category, ['主类'])
  assert.deepEqual(frontMatter.tags, ['Vue', 'Java'])
  assert.deepEqual(headings.map(h => h.anchor), ['同名', '同名'])
  assert.deepEqual(postToc(headings, { 0: true }).map(h => [h.occurrence, h.hidden]), [[0, false], [1, true]])
  assert.match(html, /&lt;b&gt;文本&lt;\/b&gt;/)
})

test('目录只收录渲染出的标题，围栏、尾部井号与下划线式标题和正文一致', t => {
  observeSanitizer(t)
  const content = [
    '# 概览 ###', '', '~~~md', '# 代码示例', '~~~', '',
    '二级标题', '---', '', '    # 缩进代码', '',
    '一级标题', '===', '', '## 🎯', '', '## 概览',
  ].join('\n')
  const { headings, html } = createPostRenderer({ content }).render()
  assert.deepEqual(headings.map(h => h.title), ['概览', '二级标题', '一级标题', '🎯', '概览'])
  assert.deepEqual(headings.map(h => [h.level, h.anchor]), [
    [1, '概览'], [2, '二级标题'], [1, '一级标题'], [2, 'heading-4'], [2, '概览'],
  ])
  assert.deepEqual(Array.from(html.matchAll(/<h[1-6] id="([^"]+)">/g), m => m[1]), headings.map(h => h.anchor))
})

test('整篇 HTML 先保留已有 id、补足缺失锚点，再从清洗结果提取目录', t => {
  const visible = '<h1 id="a">标题</h1><h2 id="a-1">A</h2><h2 id="a-2"><b>A</b></h2><h3 id="heading-3">!</h3>'
  observeSanitizer(t, value => {
    assert.equal(value, visible + '<h4 id="隐藏">隐藏</h4>')
    return visible
  })
  const reader = createPostRenderer({
    content: '---\ncontentFormat: HTML\n---\n<h1 id="a">标题</h1><h2>A</h2><h2><b>A</b></h2><h3>!</h3><h4>隐藏</h4>',
    category: '接口分类',
  })
  assert.equal(reader.markdown, '')
  const { html, headings, frontMatter } = reader.render()
  assert.equal(html, visible)
  assert.deepEqual(headings.map(h => [h.title, h.anchor]), [['标题', 'a'], ['A', 'a-1'], ['A', 'a-2'], ['!', 'heading-3']])
  assert.deepEqual(frontMatter.category, ['接口分类'])
})

test('详情保留公式、代码复制、图片懒加载和时间轴，高亮失败仍显示转义代码', t => {
  observeSanitizer(t)
  const reader = createPostRenderer({
    content: [
      '$x^2$', '```js', 'a < b', '```', '![图](photo.jpg)', '',
      '- 第0毫秒，发出A的请求', '- 第2毫秒，发出B的请求',
      '- 第5毫秒，A的结果返回', '- 第6毫秒，B的结果返回',
    ].join('\n'),
  })
  const hljs = { getLanguage: () => true, highlight: () => { throw new Error('高亮不可用') } }
  const { html } = reader.render({ hljs, math: texmath })
  assert.match(html, /class="katex"/)
  assert.match(html, /code-block__copy/)
  assert.match(html, /a &lt; b/)
  assert.match(html, /loading="lazy"/)
  assert.match(html, /class="request-timing"/)
})
