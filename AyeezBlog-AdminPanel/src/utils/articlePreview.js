import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'

const plain = new MarkdownIt({ html: false })
let withMath

export function renderArticlePreview(body, mathPlugin) {
  if (mathPlugin && !withMath) withMath = new MarkdownIt({ html: false }).use(mathPlugin)
  const md = mathPlugin ? withMath : plain
  return DOMPurify.sanitize(md.render(body))
}
