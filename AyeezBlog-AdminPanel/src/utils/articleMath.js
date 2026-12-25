import texmath from 'markdown-it-texmath'
// 和 texmath 内部的 require('katex') 共用同一份引擎，避免同时打包 CJS 和 ESM。
import katex from 'katex/dist/katex.js'
import 'katex/dist/katex.min.css'

export default function articleMath(md) {
  texmath(md, { engine: katex, delimiters: 'dollars' })
}
