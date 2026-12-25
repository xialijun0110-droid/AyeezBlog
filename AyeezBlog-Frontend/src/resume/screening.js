// 按已排版纸张的文档顺序提取纯文本，不读取照片和页码。
export function readPages(pages){
  return pages.map(page=>{
    const copy=page.cloneNode(true)
    copy.querySelectorAll('.cv-number').forEach(el=>el.remove())
    copy.querySelectorAll('br').forEach(el=>el.replaceWith('\n'))
    copy.querySelectorAll('td,th').forEach(el=>el.append('\t'))
    copy.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,tr,pre,div').forEach(el=>el.append('\n'))
    return copy.textContent.replace(/[ \t]*\n+/g,'\n').trim()
  })
}

const email=/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i
const mobile=/(?:^|[^\d])(?:\+?86[- ]?)?1[3-9]\d[- ]?\d{4}[- ]?\d{4}(?!\d)/
const phone=/\+\d{1,3}[ \d().-]{7,20}\d|0\d{2,3}[- ]?\d{7,8}/
const terms=['JavaScript','TypeScript','GitHub','MySQL','Redis','PostgreSQL','Docker','Kubernetes','Spring Boot','Vue.js','Node.js','Python','React','Java']

export function screenResume(pages,sidebar=false){
  const text=pages.join('\n')
  const entries=[]
  const check=(label,pass,detail,ok='已识别')=>entries.push({label,pass,detail:pass?ok:detail})
  check('联系电话',mobile.test(text)||phone.test(text),'未识别到常见号码，请核对联系电话')
  check('电子邮箱',email.test(text),'未识别到邮箱地址')
  check('教育背景',/教育|学历|大学|学院|education|university/i.test(text),'检查是否需要补充学校和学历')
  check('工作或项目经历',/工作经|实习|项目|任职|experience|projects?/i.test(text),'建议明确标注经历标题')
  check('技能',/技能|技术栈|专业能力|skills|technologies/i.test(text),'未识别到技能栏目，请核对')
  const sample=/(?:@|\.)example\.(?:com|org|net)\b|\*{3,}|待填写|请填写|在此输入|你的姓名|your name\b/i.test(text)
  check('示例与占位符',!sample,'疑似保留了示例邮箱、掩码或占位内容','未发现常见占位符')
  const suggestions=[]
  for(const term of terms){
    const pattern=new RegExp('\\b'+term.replace('.','\\.').replace(' ','\\s*')+'\\b','ig')
    const wrong=[...text.matchAll(pattern)].find(m=>m[0]!==term)
    if(wrong) suggestions.push(wrong[0]+' → '+term)
  }
  check('术语拼写',!suggestions.length,suggestions.join('、'),'未发现常见大小写问题')
  const issues=[]
  if(sidebar) issues.push('双栏可能影响解析顺序')
  if(pages.length>1 && pages.at(-1).length<80) issues.push('末页文字较少，请检查分页')
  if(pages.some(p=>!p || p.includes('\ufffd'))) issues.push('存在空白页或未识别字符')
  check('阅读顺序与分页',!issues.length,issues.join('。'),'未发现明显异常')
  return {entries,pages}
}

export function keywordMatches(text,query){
  const terms=new Set(query.split(/[,，、;\n；]/).map(k=>k.trim().toLowerCase()).filter(Boolean))
  const normalized=text.toLowerCase()
  return [...terms].map(term=>{
    const escaped=term.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
    return {term,found:new RegExp('(?:^|[^a-z0-9])'+escaped+'(?=$|[^a-z0-9])').test(normalized)}
  })
}
