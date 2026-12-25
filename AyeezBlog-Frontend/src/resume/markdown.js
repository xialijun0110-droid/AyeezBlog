import MarkdownIt from 'markdown-it'

const md=new MarkdownIt({ html:false, breaks:true, linkify:false, maxNesting:24 })
// 不从简历正文加载第三方图片或追踪像素。证件照只能由编辑器本地导入。
md.renderer.rules.image=(tokens,i)=>md.utils.escapeHtml(tokens[i].content)
const readLine=(s,i)=>s.src.slice(s.bMarks[i]+s.tShift[i],s.eMarks[i]).trim()

// 使用块级规则，保留代码围栏里的示例语法，不在 HTML 字符串上做替换。
md.block.ruler.before('fence','resume-blocks',(s,start,end,silent)=>{
  const line=readLine(s,start)
  if (/^<!--\s*pagebreak\s*-->$/i.test(line)) {
    if (!silent) {
      s.push('pagebreak','hr',0)
      s.line=start+1
    }
    return true
  }
  const side=line.match(/^:::\s*(left|right)$/i)
  if (!side) return false
  let stop=start+1
  while(stop<end && readLine(s,stop)!==':::') stop++
  if(stop===end) return false
  if(!silent){
    const token=s.push('column','div',0)
    token.map=[start,stop+1]
    token.info=side[1].toLowerCase()
    token.content=s.getLines(start+1,stop,s.blkIndent,false).trim()
    s.line=stop+1
  }
  return true
},{alt:['paragraph','reference','blockquote','list']})
md.renderer.rules.pagebreak=()=>'<hr class="cv-break">'
md.renderer.rules.column=(tokens,i)=>'<div class="cv-'+tokens[i].info+'">'+md.renderInline(tokens[i].content)+'</div>'
export const renderMarkdown=text=>md.render(text)

export const resumeTokens=text=>md.parse(text,{})
