import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'
import { createMarkdownRenderer } from '../../../AyeezBlog-AuthUI/articleRendering.mjs'

// 编辑器始终按 Markdown 预览，即使文章声明了 HTML 格式。
const plain = createMarkdownRenderer(MarkdownIt, DOMPurify)
let withMath

export function renderArticlePreview(body, mathPlugin) {
  if (!mathPlugin) return plain(body)
  withMath ??= createMarkdownRenderer(MarkdownIt, DOMPurify, mathPlugin)
  return withMath(body)
}
