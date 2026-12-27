// 两端仅在正文可能含有成对的 $ 时加载公式插件。
export function mayHaveMath(body) {
  return body.indexOf('$') !== body.lastIndexOf('$')
}

// 两个应用各自安装和打包依赖。预览只启用基础规则，阅读页另加锚点、代码块等增强。
export function createMarkdownRenderer(MarkdownIt, DOMPurify, math, enhance) {
  const md = new MarkdownIt({ html: false })
  if (math) md.use(math, { delimiters: 'dollars' })
  enhance?.(md)
  return body => DOMPurify.sanitize(md.render(body))
}
