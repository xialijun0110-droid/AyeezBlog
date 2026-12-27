import DOMPurify from 'dompurify'
import { renderMarkdown } from './markdown'

export const width=210*96/25.4
export const height=297*96/25.4
function div(name){
  const el=document.createElement('div')
  el.className=name
  return el
}
function blocks(doc,samplePhoto) {
  const root=DOMPurify.sanitize(renderMarkdown(doc.body),{
    ALLOWED_TAGS:['h1','h2','h3','h4','h5','h6','p','a','ul','ol','li','strong','em','s','code',
      'br','pre','blockquote','hr','div','table','thead','tbody','tr','td','th'],
    ALLOWED_ATTR:['href','class','start'],ALLOW_DATA_ATTR:false,RETURN_DOM_FRAGMENT:true,
  })
  for (const a of root.querySelectorAll('a')) {
    if (!/^(https?:|mailto:|tel:)/i.test(a.getAttribute('href'))) a.removeAttribute('href')
    a.rel='noreferrer noopener'
    a.target='_blank'
  }
  for (const left of root.querySelectorAll('.cv-left')) {
    const right=left.nextElementSibling
    if(!right?.matches('.cv-right')) continue
    const row=div('cv-pair')
    left.before(row)
    row.append(left,right)
  }
  // 样张图片只来自模板广场，不进入文档、历史版本或云端。
  const photo=samplePhoto || (/^data:image\/jpeg;base64,/.test(doc.layout.photo)?doc.layout.photo:'')
  const banner=['ocean','forest','iris'].includes(doc.layout.template)
  if(photo || (banner && root.firstElementChild?.matches('h1'))) {
    const head=div('cv-person')
    // 只把短标题和联系方式与头像合并，避免长篇自述跨页时丢失图片。
    const takeShort=selector=>{
      const node=root.firstElementChild
      if(node?.matches(selector) && node.textContent.length<180 && node.querySelectorAll('br').length<6) head.append(node)
    }
    takeShort('h1')
    takeShort('p,.cv-pair')
    if(photo) {
      const img=document.createElement('img')
      img.src=photo
      img.alt='简历头像'
      head.append(img)
    }
    if(head.childElementCount) root.prepend(head)
  }
  if(doc.layout.template==='iris') {
    for(const title of root.querySelectorAll('h2')){
      const name=title.textContent
      if(/教育|学历/.test(name)) title.dataset.icon='education'
      else if(/技能|专业/.test(name)) title.dataset.icon='skills'
      else if(/实习|工作/.test(name)) title.dataset.icon='work'
      else if(/项目|作品/.test(name)) title.dataset.icon='project'
    }
  }
  // 双栏模板仅将短联系方式放在侧栏。长简介、复杂标题等仍交给常规分栏和自动分页。
  const intro=root.firstElementChild
  if(doc.layout.template==='jade' && intro?.matches('h1,.cv-person')) {
    const contact=intro.matches('h1')?intro.nextElementSibling:null
    const summary=contact?.matches('p')?contact:null
    if(intro.textContent.length+(summary?.textContent.length||0)<130) {
      const side=div('cv-sidebar')
      root.prepend(side)
      side.append(intro)
      if(summary) side.append(summary)
    }
  }
  const items=[]
  function add(node,depth=0) {
    if(node.matches('ul,ol')) {
      let number=Number(node.getAttribute('start')||1)
      for(const li of node.children) {
        const children=[...li.children].filter(child=>child.matches('ul,ol'))
        const row=div('cv-item')
        row.style.setProperty('--depth',Math.min(5,depth))
        row.dataset.marker=node.matches('ol') ? number++ + '.' : depth?'◦':'▪'
        for(const child of [...li.childNodes]) if(!children.includes(child)) row.append(child)
        items.push(row)
        for(const child of children) add(child,depth+1)
      }
    } else if (node.matches('table')) {
      for(const tr of [...node.rows]) {
        const table=node.cloneNode()
        table.append(tr)
        items.push(table)
      }
    } else items.push(node)
  }
  for (const node of [...root.children]) add(node)
  return items
}

export function setPaperColor(paper,color) {
  paper.style.setProperty('--cv-color',color)
  // 彩色页眉的文字随用户自选底色调整。
  if(['ocean','iris'].includes(paper.dataset.template)) {
    const [r,g,b]=color.slice(1).match(/../g).map(hex=>(parseInt(hex,16)/255)**2.2)
    paper.style.setProperty('--cv-on-color',.2126*r+.7152*g+.0722*b>.18?'#121212':'white')
  }
}

function sheet(layout,factor=1,sidebar) {
  const paper=div('cv-sheet')
  paper.dataset.template=layout.template
  paper.dataset.font=layout.font
  setPaperColor(paper,layout.color)
  paper.style.setProperty('--cv-size',layout.size*factor+'px')
  paper.style.setProperty('--cv-leading',Math.max(1.3,layout.spacing*factor))
  paper.style.setProperty('--cv-margin',Math.max(10,layout.margin*factor)+'mm')
  paper.style.setProperty('--cv-space',factor)
  paper.append(div('cv-body'))
  if(sidebar) paper.append(sidebar.cloneNode(true))
  return paper
}
const section='h1,h2,h3,h4,h5,h6,.cv-pair,.cv-person'
const heading=node=>node?.matches(section) || (node?.firstElementChild?.matches('strong') &&
    node.textContent.trim()===node.firstElementChild.textContent.trim())
const manual=node=>node?.matches('.cv-break')

function numberPage(page,index,total) {
  const number=div('cv-number')
  number.textContent=(index+1)+' / '+total
  page.append(number)
}

// 后台短样张直接组装到最终容器。等浏览器完成布局再检查，避免先在屏外逐段测量、再搬到预览区。
export function prepareSinglePage(doc,samplePhoto) {
  if(doc.body.length>4096) return
  const items=blocks(doc,samplePhoto)
  if(!items.length || items.length>64 || items.some(manual)) return
  const sidebar=items[0].matches('.cv-sidebar') ? items.shift() : null
  const page=sheet(doc.layout,1,sidebar)
  const body=page.firstElementChild
  body.append(...items)
  if(doc.layout.numbers) numberPage(page,0,1)
  return {page,fits(ratio){
    if(sidebar) {
      const side=page.querySelector('.cv-sidebar')
      if(side.scrollHeight>side.clientHeight || side.scrollWidth>side.clientWidth) return false
    }
    // 容器内的坐标已缩放，沿用 A4 分页的 1px 安全余量。
    return !body.lastElementChild || body.lastElementChild.getBoundingClientRect().bottom-
      body.getBoundingClientRect().top <= (body.clientHeight-1)*ratio
  }}
}

// 极长段落按实际排版后的字符边界拆开。Range 保留内联强调和链接，不拆分代理对。
function splitBlock(node,body,limit) {
  const left=node.cloneNode()
  if(node.matches('table,.cv-pair,.cv-person')) {
    const plain=div('cv-split')
    plain.innerText=node.innerText
    node.replaceWith(plain)
    return splitBlock(plain,body,limit)
  }
  const range=document.createRange()
  range.selectNodeContents(node)
  const runs=[]
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT)
  const bottom=body.getBoundingClientRect().top+limit-5
  const endAt=(item,index=item.length)=>{
    if(item.nodeType===3) range.setEnd(item,index)
    else range.setEndAfter(item)
  }
  const fits=(item,index)=>{
    endAt(item,index)
    return range.getBoundingClientRect().bottom<=bottom
  }
  // 先按文本节点和换行找出跨页的那一行。避免长段落每翻一页都为几千个字符分配坐标。
  let n
  while((n=walker.nextNode())) {
    if(n.nodeType===3 ? !n.length : n.tagName!=='BR') continue
    runs.push(n)
    if(runs.length%128===0 && !fits(n)) break
  }
  let lo=-1,hi=runs.length
  while(hi-lo>1) {
    const mid=(hi+lo)>>1
    if(fits(runs[mid])) lo=mid
    else hi=mid
  }
  const overflow=runs[hi]
  if(!overflow) return null
  let offset=0
  if(overflow.nodeType===3){
    let end=overflow.length
    while(end-offset>1){
      const mid=(offset+end)>>1
      if(fits(overflow,mid)) offset=mid
      else end=mid
    }
    if(offset && overflow.data.codePointAt(offset-1)>0xffff) offset--
  }
  if(offset) endAt(overflow,offset)
  else if(lo>=0) endAt(runs[lo])
  else return null
  left.append(range.extractContents())
  node.replaceWith(left)
  node.classList.add('cv-continuation')
  return node
}

// 在未缩放的 A4 尺寸下测量，缩放、截图和打印只消费同一份分页 DOM。
export function paginate(doc,firstOnly=false,samplePhoto) {
  return [...paperPages(doc,firstOnly,samplePhoto)]
}

// 导入预览可逐页消费；打印、导出和缩略图仍同步完成同一套分页。
export function* paperPages(doc,firstOnly=false,samplePhoto) {
  const items=blocks(doc,samplePhoto)
  let sidebar=items[0]?.matches('.cv-sidebar') ? items.shift() : null
  const rack=div('cv-measure')
  document.body.append(rack)
  const pages=[]
  let body,limit,bodyTop,factor=1
  function* open(){
    if(pages.length) yield pages.at(-1)
    if(pages.length>=300) throw new Error('简历超过 300 页，请减少内容或分页符')
    const page=sheet(doc.layout,factor,pages.length?null:sidebar)
    pages.push(page)
    rack.replaceChildren(page)
    body=page.firstElementChild
    limit=body.clientHeight-1
    bodyTop=body.getBoundingClientRect().top
  }
  try {
    if(sidebar) {
      const trial=sheet(doc.layout,1,sidebar)
      rack.replaceChildren(trial)
      const side=trial.lastElementChild
      if(side.scrollHeight>side.clientHeight || side.scrollWidth>side.clientWidth){
        items.unshift(...sidebar.children)
        sidebar=null
      }
    }
    while(manual(items[0]) && !sidebar) items.shift()
    while(manual(items.at(-1))) items.pop()
    if(doc.layout.smart && !firstOnly && !items.some(manual)) {
      // 将字号、行距、页边距一同收紧，保留最大可读字号。达到下限仍放不下则自动分页。
      const fits=f=>{
        const page=sheet(doc.layout,f,sidebar)
        const content=page.firstElementChild
        content.append(...items)
        rack.replaceChildren(page)
        return content.scrollHeight<=content.clientHeight && (!content.lastElementChild ||
          content.lastElementChild.getBoundingClientRect().bottom-content.getBoundingClientRect().top<content.clientHeight-1)
      }
      if(!fits(1)) {
        let min=Math.max(.78,11.5/doc.layout.size),max=1
        if(fits(min)) {
          for(let i=0;i<7;i++){
            const mid=(min+max)/2
            if(fits(mid)) min=mid
            else max=mid
          }
          factor=min
        }
      }
    }
    yield* open()
    const heightOfRow=node=>node.getBoundingClientRect().bottom-bodyTop
    for(let i=0;i<items.length;i++) {
      let node=items[i]
      if(manual(node)) {
        if(body.childElementCount || (sidebar && pages.length===1)) {
          if(firstOnly) break
          yield* open()
        }
        continue
      }
      // 标题跟随下一段；较短的项目或公司经历能整体放在下一页时，优先整体移动。
      if(heading(node) && body.childElementCount) {
        let end=i+1
        while(end<items.length && !manual(items[end]) && !items[end].matches(section)) end++
        if(end===i+1) {
          while(end<items.length && !manual(items[end]) && heading(items[end])) end++
          if(end<items.length && !manual(items[end])) end++
        }
        const group=items.slice(i,end)
        body.append(...group)
        const last=group.at(-1)
        if(heightOfRow(last)<=limit && !group.slice(1).some(heading)){
          i=end-1
          continue
        }
        const size=last.getBoundingClientRect().bottom-node.getBoundingClientRect().top
        const cutoff=heightOfRow(last)>limit && (size<limit*.65 || heightOfRow(node)>limit-65 ||
          (group[1] && heightOfRow(group[1])>limit && group[1].getBoundingClientRect().height<limit*.8))
        if(!cutoff && group.length===2 && !heading(last)){
          // 已经测过「标题 + 长段落」，留在原地直接拆段，避免移除再插入触发两次排版。
          node=items[++i]
        }else{
          for(const child of group) child.remove()
          if(cutoff) {
            if(firstOnly) break
            yield* open()
          }
        }
      }
      if(node.parentNode!==body) body.append(node)
      if(heightOfRow(node)<=limit) continue
      if(body.childElementCount>1 && node.getBoundingClientRect().height<=limit) {
        node.remove()
        if(firstOnly) break
        yield* open()
        body.append(node)
      }
      while(heightOfRow(node)>limit) {
        if(body.childElementCount>1 && node.getBoundingClientRect().top-bodyTop>limit-65){
          node.remove()
          yield* open()
          body.append(node)
          continue
        }
        const rest=splitBlock(node,body,limit)
        if(!rest) throw new Error('排版遇到过长的内容，请拆分该段后重试')
        if(firstOnly) break
        yield* open()
        body.append(rest)
        node=rest
      }
    }
    if(doc.layout.numbers) pages.forEach((paper,i)=>numberPage(paper,i,pages.length))
    yield pages.at(-1)
  } finally { rack.remove() }
}

export async function exportPDF(pages,title) {
  if(!pages?.length || document.querySelector('.cv-print')) return
  const root=div('cv-print')
  const previous=document.title
  const css=document.createElement('style')
  css.textContent='@page{size:210mm 297mm;margin:0}'
  document.head.append(css)
  root.append(...pages.map(page=>page.cloneNode(true)))
  document.body.append(root)
  const clean=()=>{
    root.remove()
    css.remove()
    document.title=previous
    window.removeEventListener('afterprint',clean)
  }
  try {
    await document.fonts.ready
    await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode()))
    document.title=title
    window.addEventListener('afterprint',clean)
    window.print()
  } catch(e) { clean();throw e }
}
