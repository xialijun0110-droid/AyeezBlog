import { resumeTokens } from './markdown.js'

// 只拆顶层标题和成对的左右栏。围栏、列表、手动分页、未知块保留在原始文本中。
function markers(source){
  const lines=source.split(/\r\n?|\n/)
  const marks=[]
  const tokens=resumeTokens(source)
  tokens.forEach((token,i)=>{
    if(token.level!==0 || !token.map) return
    const [start,end]=token.map
    if(token.type==='heading_open' && /^#{2,3}[ \t]+/.test(lines[start])){
      marks.push({start,end,kind:token.tag,title:lines[start].replace(/^#+[ \t]+/,'')})
    }
    const right=tokens[i+1]
    if(token.type==='column' && token.info==='left' && right?.type==='column' && right.info==='right'
        && end===right.map[0] && end-start===3 && right.map[1]-end===3){
      marks.push({start,end:right.map[1],kind:'pair',title:lines[start+1],date:lines[end+1]})
    }
  })
  return {lines,marks}
}

function details(lines){
  const start=lines.findIndex(line=>line.trim())
  if(start<0) return {before:lines,content:'',after:[]}
  let last=lines.length
  while(!lines[last-1].trim()) last--
  return {before:lines.slice(0,start),content:lines.slice(start,last).join('\n'),after:lines.slice(last)}
}

function field(raw=''){
  const bold=raw.match(/^\*\*([^*]+)\*\*$/)
  return {value:bold?bold[1]:raw,bold:!!bold}
}
const display=({value,bold})=>bold?'**'+value+'**':value

// 保留标题下的原有分隔符和硬换行。复杂的自定义段落交由自由文本框编辑。
function contactRows(intro){
  const lines=intro.content.split('\n')
  const rows=[]
  while(lines.length && rows.length<5){
    const line=lines[0]
    if(!line || line.length>180 || /^(?:#|[<>]|:::|~{3}|-{1,3}\s)/.test(line)) break
    const parts=line.split(/([ \t　]*[｜|][ \t　]*|　{2,}[ \t]*)/)
    const fields=[]
    for(let i=0;i<parts.length;i+=2){
      const [,prefix,value,end]=parts[i].match(/^((?:求职意向|到岗时间|电话|手机|邮箱)[：: \t　]+)?(.*?)([ \t　]*)$/)
      let label=prefix?.replace(/[：: \t　]+$/,'')
      if(!label){
        if(/^[+\d][\d *-]{6,}$/.test(value)) label='联系电话'
        else if(/^[\w.+-]+@[\w.-]+$/.test(value)) label='电子邮箱'
        else if(/^\d+\s*年.*经验/.test(value)) label='工作年限'
        else if(/(工程师|经理|实习生|开发|设计师)$/.test(value)) label='求职意向'
        else if(/到岗/.test(value)) label='到岗说明'
        else if(/^[\u4e00-\u9fff]{2,6}$/.test(value) && (i>0 || /@/.test(lines[1]))) label='所在城市'
      }
      if(!label) break
      fields.push({label,value,prefix:prefix||'',tail:end+(parts[i+1]||'')})
    }
    if(fields.length!==(parts.length+1)/2) break
    rows.push(fields)
    lines.shift()
  }
  intro.content=lines.join('\n')
  return rows
}

export function parseForm(source){
  const {lines,marks}=markers(source)
  const header=lines.slice(0,marks.find(m=>m.kind==='h2')?.start??lines.length)
  const match=header[0]?.match(/^(#[ \t]+)(.*?)(?:(\s+-\s+)(.*))?$/)
  if(match) header.shift()
  const model={eol:source.match(/\r\n?|\n/)?.[0]||'\n',name:match?.[2]||'',role:match?.[4]||'',prefix:match?.[1],separator:match?.[3],
    intro:details(header),sections:[]}
  model.contacts=contactRows(model.intro)
  const labels=model.contacts.flat().map(f=>f.label)
  model.inlineRole=labels.includes('求职意向') && !model.separator
  model.additional=[]
  if(!labels.some(label=>/电话|手机/.test(label)) && !/1[3-9]\d[\d *-]{8,}/.test(model.intro.content)) model.additional.push({label:'联系电话',value:''})
  if(!labels.some(label=>/邮箱/.test(label)) && !model.intro.content.includes('@')) model.additional.push({label:'电子邮箱',value:''})
  let section
  marks.forEach((m,i)=>{
    const original=lines.slice(m.start,m.end)
    const body=details(lines.slice(m.end,marks[i+1]?.start??lines.length))
    if(m.kind==='h2'){
      section={name:m.title,prefix:original[0].match(/^##[ \t]+/)[0],body,rows:[]}
      model.sections.push(section)
    }else if(section){
      section.rows.push({title:field(m.title),date:field(m.date),original,body})
    }
  })
  return model
}

function bodyLines(body){
  return [...body.before,...(body.content?[body.content]:[]),...body.after]
}

export function isBlankEntry(row){
  return !row.original.length && !row.title.value && !row.date.value && !row.body.content
}

export function formText(model){
  const lines=[]
  if(model.name || model.role || model.prefix){
    lines.push((model.prefix||'# ')+model.name+(model.role||model.separator?(model.separator||' - ')+model.role:''))
    if(!model.prefix && !model.intro.before.length) lines.push('')
  }
  lines.push(...model.intro.before)
  for(const row of model.contacts) lines.push(row.map(f=>f.prefix+f.value+f.tail).join(''))
  for(const f of model.additional) if(f.value) lines.push(f.value)
  if(model.intro.content) lines.push(model.intro.content)
  lines.push(...model.intro.after)
  for(const section of model.sections){
    lines.push(section.prefix+section.name,...bodyLines(section.body))
    for(const row of section.rows){
      if(isBlankEntry(row)) continue
      const title=display(row.title),date=display(row.date)
      if(row.original.length===6){
        const [left,,close,right,,end]=row.original
        lines.push(left,title,close,right,date,end)
      }else if(date) lines.push('::: left',title,':::','::: right',date,':::')
      else lines.push((row.original[0]?.match(/^###[ \t]+/)?.[0]||'### ')+title)
      lines.push(...bodyLines(row.body))
    }
  }
  return lines.join('\n').replace(/\n/g,model.eol)
}

export function newEntry(){
  return {title:field(),date:field(),original:[],body:{before:[''],content:'',after:['']}}
}
export function newSection(name){
  const rows=/项目|实习|工作|教育/.test(name)?[newEntry()]:[]
  return {name,prefix:'## ',body:{before:[''],content:'',after:[]},rows}
}

// 已有项目区写入其末尾；找不到时新增独立模块，不替换同名经历。
export function insertProject(source,entry){
  const {marks,lines}=markers(source)
  const eol=source.match(/\r\n?|\n/)?.[0]||'\n'
  const sections=marks.filter(m=>m.kind==='h2')
  const index=sections.findIndex(m=>/^(项目经[历验]|项目展示|个人项目|开源项目|projects?|project experience)$/i.test(m.title.trim()))
  const at=index>=0?sections[index+1]?.start:undefined
  const prefix=lines.slice(0,at).join('\n')
  const suffix=at===undefined?'':lines.slice(at).join('\n')
  const insert=(index<0?'## 项目经历\n\n':'')+entry.trim()
  const result=prefix+(prefix?(prefix.endsWith('\n')?'\n':'\n\n'):'')+insert+(suffix?'\n\n'+suffix:'')
  return result.replace(/\r\n?|\n/g,eol)
}
