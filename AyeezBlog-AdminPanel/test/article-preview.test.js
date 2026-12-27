import test from 'node:test'
import assert from 'node:assert/strict'
import DOMPurify from 'dompurify'
import { mayHaveMath } from '../../AyeezBlog-AuthUI/articleRendering.mjs'
import { renderArticlePreview } from '../src/utils/articlePreview.js'

test('后台预览保持 Markdown 转义和清洗，不加载阅读页增强，公式插件与普通预览互不影响', t => {
  // Node 无浏览器 DOM，断言清洗步骤接收并返回最终渲染结果。
  DOMPurify.sanitize = html => 'clean:' + html
  t.after(() => { delete DOMPurify.sanitize })
  const body = '# 标题\n\n<h2>文本</h2>'
  const plain = renderArticlePreview(body)
  assert.equal(plain, 'clean:<h1>标题</h1>\n<p>&lt;h2&gt;文本&lt;/h2&gt;</p>\n')
  assert.equal(mayHaveMath('价格 $5'), false)
  assert.equal(mayHaveMath('$x$'), true)
  const withMath = renderArticlePreview('$x$', md => {
    md.renderer.rules.text = () => '公式'
  })
  assert.equal(withMath, 'clean:<p>公式</p>\n')
  assert.equal(renderArticlePreview(body), plain)
})
