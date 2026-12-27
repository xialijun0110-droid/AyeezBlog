import fm from 'front-matter'
import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'
import { createMarkdownRenderer } from '../../../AyeezBlog-AuthUI/articleRendering.mjs'
import { names } from './publications.js'
import { timelineBeforeList } from './requestTimeline.js'

// 只解析一次元数据。整篇 HTML 不加载 Markdown 的高亮和公式资源。
export function createPostRenderer(post) {
  const { body, attributes } = fm(post.content || '')
  const frontMatter = {
    ...attributes,
    tags: names(attributes.tags || post.tags),
    category: names(attributes.category || attributes.categories || post.category),
  }
  const isHtml = String(attributes.format ?? attributes.contentFormat ?? '').toLowerCase() === 'html'
  const renderBody = isHtml ? renderHtml : renderMarkdown
  return {
    markdown: isHtml ? '' : body,
    render: tools => ({ frontMatter, ...renderBody(body, tools) }),
  }
}

function headingSlug(text) {
  return text.toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-一-龥]/g, '')
}

function renderMarkdown(body, { hljs, math } = {}) {
  const headings = []
  const render = createMarkdownRenderer(MarkdownIt, DOMPurify, math, md => readerRules(md, hljs, headings))
  return { html: render(body), headings }
}

function readerRules(md, hljs, headings) {
  const { escapeHtml } = md.utils
  const rules = md.renderer.rules
  rules.bullet_list_open = (tokens, index, options, env, self) =>
    timelineBeforeList(tokens, index, escapeHtml) + self.renderToken(tokens, index, options)

  rules.heading_open = (tokens, index) => {
    // 直接复用 Markdown 识别的标题，避免围栏内的示例进目录或漏掉下划线式标题。
    const level = Number(tokens[index].tag.slice(1))
    const title = tokens[index + 1].content
    const anchor = headingSlug(title) || `heading-${headings.length + 1}`
    headings.push({ level, title: title || anchor, anchor })
    return `<h${level} id="${anchor}">`
  }

  rules.image = (tokens, index) => {
    const token = tokens[index]
    const src = escapeHtml(token.attrGet('src') || '')
    const alt = escapeHtml(token.content)
    return `<img loading="lazy" decoding="async" src="${src}" alt="${alt}" style="max-width: 100%; height: auto; display: block; margin: 10px 0;" />`
  }

  rules.fence = (tokens, index) => {
    const { info, content } = tokens[index]
    const lang = (info || '').trim().split(/\s+/g)[0] || ''
    const langLabel = escapeHtml(lang || 'Text')
    let highlighted
    if (lang && hljs?.getLanguage(lang)) {
      try {
        highlighted = hljs.highlight(content, { language: lang }).value
      } catch {
        // 高亮失败时仍展示转义后的原文，保留复制功能。
      }
    }
    const finalCode = highlighted || escapeHtml(content || '')
    return `
<div class="code-block">
  <div class="code-block__header">
    <span class="code-block__lang">${langLabel}</span>
    <button class="code-block__copy" type="button">复制</button>
  </div>
  <pre class="code-block__body"><code class="hljs language-${langLabel.toLowerCase()}">${finalCode}</code></pre>
</div>`
  }
}

const htmlHeading = /<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/gi
const headingId = /\bid\s*=\s*["']([^"']+)["']/i

function headingText(inner) {
  return inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

function renderHtml(body) {
  const used = new Set()
  let index = 0
  const withAnchors = body.replace(htmlHeading, (full, level, attrs, inner) => {
    if (/\bid\s*=/i.test(attrs)) {
      const id = attrs.match(headingId)
      if (id) used.add(id[1])
      return full
    }
    index++
    const base = headingSlug(headingText(inner)) || `heading-${index}`
    let id = base
    for (let n = 1; used.has(id); n++) id = `${base}-${n}`
    used.add(id)
    const attr = attrs.trim()
    const open = attr ? `${attr} id="${id}"` : `id="${id}"`
    return `<h${level} ${open}>${inner}</h${level}>`
  })

  // 先补锚点，再清洗，最后只从真正展示的 HTML 提取目录。
  const html = DOMPurify.sanitize(withAnchors)
  const headings = []
  for (const [, level, attrs, inner] of html.matchAll(htmlHeading)) {
    const title = headingText(inner)
    const anchor = attrs.match(headingId)?.[1] || headingSlug(title) || `heading-${headings.length + 1}`
    headings.push({ level: Number(level), title: title || anchor, anchor })
  }
  return { html, headings }
}
