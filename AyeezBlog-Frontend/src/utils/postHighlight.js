import MarkdownIt from 'markdown-it'

// 按常用组合和词库体积分组，每篇文章只取命中的组，避免为每种语言发一条请求。
// 别名按 highlight.js 的实际映射归组，ls 属于 livescript，ml 属于 sml。
const groups = new Map()
function group(load, labels) {
  for (const name of labels.trim().split(/\s+/)) groups.set(name, load)
}
group(() => import('./highlight/web.js'), `
  css graphql gql handlebars hbs html.hbs html.handlebars htmlbars javascript js jsx mjs cjs markdown
  md mkdown mkd typescript ts tsx mts cts xml html xhtml rss atom xjb xsd xsl plist wsf svg
`)
group(() => import('./highlight/shell.js'), `
  accesslog apache apacheconf bash sh zsh diff patch dockerfile docker dos bat cmd ini toml json jsonc
  makefile mk mak make nginx nginxconf plaintext text txt powershell pwsh ps ps1 properties python py
  gyp ipython python-repl pycon ruby rb gemspec podspec thor irb shell console shellsession yaml yml
`)
group(() => import('./highlight/code.js'), `
  c h cpp cc c++ h++ hpp hh hxx cxx csharp cs c# go golang java jsp kotlin kt kts lua pluto objectivec
  mm objc obj-c obj-c++ objective-c++ php r rust rs scala sql vbnet vb wasm
`)
group(() => import('./highlight/templates.js'), `
  asciidoc adoc coffeescript coffee cson iced cos cls dart django jinja dust dst erb haml http https
  lasso lassoscript less livescript ls mojolicious nix nixos node-repl parser3 perl pl pm php-template
  qml qt scss stylus styl tap twig craftcms vbscript vbs vbscript-html xquery xpath xq xqm
`)
group(() => import('./highlight/science.js'), `
  excel xlsx xls fortran f90 f95 fsharp fs f# gams gms gauss gss julia julia-repl jldoctest matlab
  maxima pgsql postgres postgresql sas scheme scm scilab sci stan stanfuncs stata do ado tcl tk
`)
group(() => import('./highlight/legacy.js'), '1c isbl')
group(() => import('./highlight/games.js'), 'gml sqf')
group(() => import('./highlight/symbolic.js'), 'mathematica mma wl')
group(() => import('./highlight/early.js'), `
  abnf actionscript as ada angelscript asc applescript osascript arcade aspectj autohotkey ahk autoit
  awk axapta x++ basic bnf brainfuck bf cal capnproto capnp ceylon clean icl dcl clojure clj edn
  clojure-repl cmake cmake.in coq crmsh crm pcmk crystal cr csp d delphi dpr dfm pas pascal dns bind
  zone dsconfig dts ebnf elixir ex exs elm erlang erl erlang-repl fix flix gcode nc gherkin feature
  golo gradle groovy haskell hs haxe hx hsp hy hylang inform7 i7 irpf90 jboss-cli wildfly-cli latex
  tex ldif leaf lisp livecodeserver lsl
`)
group(() => import('./highlight/late.js'), `
  mel mercury m moo mizar monkey moonscript moon n1ql nestedtext nt nim nsis ocaml openscad scad
  oxygene pf pf.conf pony processing pde profile prolog protobuf proto puppet pp purebasic pb pbi q k
  kdb reasonml re rib roboconf graph instances routeros mikrotik rsl ruleslanguage smali smalltalk st
  sml ml step21 p21 step stp subunit taggerscript thrift tp vala vim wren xl tao zephir zep
`)
group(() => import('./highlight/systems.js'), `
  arduino ino armasm arm avrasm glsl llvm mipsasm mips swift verilog v sv svh vhdl x86asm
`)

// 某些语法嵌套另一种语言，例如模板中的 HTML 和 PostgreSQL 函数体。
function addEmbedded(names, packs, labels, dependencies) {
  if (labels.trim().split(/\s+/).some(label => names.has(label))) {
    for (const key of dependencies.split(' ')) packs.add(groups.get(key))
  }
}

let scanner
export function languagePacks(body) {
  const names = new Set()
  const packs = new Set()
  if (!body.includes('```') && !body.includes('~~~')) return packs
  // 只读块级标记，避免把行内反引号、示例代码里的围栏当成额外语言。
  const blocks = []
  scanner ??= new MarkdownIt({ html: false })
  scanner.block.parse(body.replace(/\r\n?/g, '\n'), scanner, {}, blocks)
  for (const { type, info } of blocks) {
    if (type !== 'fence') continue
    const name = info.trim().split(/\s+/, 1)[0].toLowerCase()
    if (!groups.has(name) || ['plaintext', 'text', 'txt'].includes(name)) continue
    names.add(name)
    packs.add(groups.get(name))
  }
  addEmbedded(names, packs, `
    asciidoc adoc coffeescript coffee cson iced cos cls dart django jinja dust dst erb http https
    livescript ls mojolicious nix nixos node-repl parser3 perl pl pm php-template qml qt
    twig craftcms vbscript-html xquery xpath xq xqm
  `, 'xml')
  addEmbedded(names, packs, 'erb haml tap http https', 'bash')
  addEmbedded(names, packs, 'cos cls php-template', 'php')
  addEmbedded(names, packs, 'pgsql postgres postgresql', 'xml bash php perl')
  return packs
}

export async function loadHighlighter(body) {
  const packs = languagePacks(body)
  if (!packs.size) return null
  try {
    const [{ default: core }, ...modules] = await Promise.all([
      import('highlight.js/lib/core'),
      ...[...packs].map(load => load()),
    ])
    const highlighter = core.newInstance()
    for (const { default: definitions } of modules) {
      for (const [path, define] of Object.entries(definitions)) {
        highlighter.registerLanguage(path.split('/').pop().slice(0, -3), define)
      }
    }
    return highlighter
  } catch (error) {
    // 网络失败时仍展示转义后的原文，阅读、复制和评论不依赖语法高亮。
    console.warn('代码高亮资源加载失败', error)
    return null
  }
}
