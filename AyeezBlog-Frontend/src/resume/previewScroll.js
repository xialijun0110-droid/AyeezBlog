import { resumeTokens } from './markdown.js'

// 通过源码行号关联分页后的实际元素。同类块数量不一致时跳过该组，避免后续段落错配。
function scrollPairs(source,mirror,stage){
  const pairs=[]
  function match(rows,...selectors){
    const blocks=selectors.flatMap(selector=>[...stage.querySelectorAll(selector)])
    if(rows.length!==blocks.length) return
    // 首行直接对应滚动起点，不把纸张页边距当作额外的滚动距离。
    rows.forEach((row,i)=>{if(row && row!==mirror?.firstElementChild) pairs.push([row,blocks[i]])})
  }
  const headings='.cv-body > h2:not(.cv-continuation)'
  if(!mirror){
    // 表单的第一个模块是基本信息，其余模块按顺序对应二级标题。
    match([...source.querySelectorAll('.cv-form-block')].slice(1),headings)
    return pairs
  }
  const tokens=resumeTokens(source.value)
  const rows=type=>tokens.filter(t=>t.map && t.level===0 && t.tag===type && !t.hidden)
    .map(t=>mirror.children[t.map[0]])
  match(rows('h2'),headings)
  match(rows('h3'),'.cv-body > h3:not(.cv-continuation)')
  // 双栏模板将简介移入侧栏，侧栏在 DOM 中排在正文之后。
  match(rows('p'),'.cv-sidebar p','.cv-body > p:not(.cv-continuation),.cv-body > .cv-person > p')
  match(tokens.filter(t=>t.type==='column' && t.info==='left').map(t=>mirror.children[t.map[0]]),'.cv-body > .cv-pair')
  match(tokens.filter(t=>t.type==='list_item_open').map(t=>mirror.children[t.map[0]]),'.cv-body > .cv-item:not(.cv-continuation)')
  return pairs
}

// 使用两栏实际排版坐标，包含源文本折行、纸张缩放和跨页间隔。
export function scrollPoints(source,mirror,stage){
  const leftStart=source.getBoundingClientRect().top-source.scrollTop
  const rightStart=stage.getBoundingClientRect().top-stage.scrollTop
  const leftEnd=source.scrollHeight-source.clientHeight
  const rightEnd=stage.scrollHeight-stage.clientHeight
  const rows=scrollPairs(source,mirror,stage).map(([left,right])=>[
    left.getBoundingClientRect().top-leftStart,right.getBoundingClientRect().top-rightStart
  ]).sort((a,b)=>a[0]-b[0])
  return buildScrollPoints(rows,leftEnd,rightEnd)
}

export function buildScrollPoints(rows,leftEnd,rightEnd){
  const points=[[0,0]]
  if(leftEnd<=0 || rightEnd<=0) return points
  // 分页留白或两栏长度差异过大时，跳过离边界过近的点，避免最后几像素突然翻页。
  const maxRate=3*Math.max(1,rightEnd/leftEnd)
  const maxReverseRate=3*Math.max(1,leftEnd/rightEnd)
  for(const [x,y] of rows){
    const [lastX,lastY]=points.at(-1)
    if(x<=lastX || y<=lastY || x>=leftEnd || y>=rightEnd) continue
    if(y>x*maxRate || rightEnd-y>(leftEnd-x)*maxRate) continue
    if(x>y*maxReverseRate || leftEnd-x>(rightEnd-y)*maxReverseRate) continue
    points.push([x,y])
  }
  points.push([leftEnd,rightEnd])
  return points
}

// 两列坐标均严格递增，反向滚动时复用同一组段落位置，交换查找列和目标列。
export function previewOffset(points,top,fromPreview=false){
  if(top<=0) return 0
  const from=fromPreview?1:0,to=1-from
  let low=0,high=points.length-1
  if(top>=points[high][from]-1) return points[high][to]
  while(high-low>1){
    const mid=Math.floor((low+high)/2)
    if(points[mid][from]<=top) low=mid
    else high=mid
  }
  const start=points[low],end=points[high]
  const progress=(top-start[from])/(end[from]-start[from])
  return start[to]+progress*(end[to]-start[to])
}
