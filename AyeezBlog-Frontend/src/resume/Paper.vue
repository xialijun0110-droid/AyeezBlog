<script>
// 缩略图来自只读摘要。只按文档对象复用已卸载的首张，刷新列表或切换账号时不复用旧内容。
const thumbnails=new WeakMap()
const pending=new Set()
let frame
function scheduleThumb(render){
  pending.add(render)
  frame??=requestAnimationFrame(drawThumbs)
}
function drawThumbs(){
  // 分帧测量，给点击反馈和标签滑动留出绘制时间。
  const deadline=performance.now()+5
  for(const render of pending){
    pending.delete(render)
    render()
    if(performance.now()>=deadline) break
  }
  frame=pending.size?requestAnimationFrame(drawThumbs):undefined
}
</script>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { exportPDF, height, paginate, paperPages, setPaperColor, width } from './paper'
import { readPages, screenResume } from './screening'
import './paper.css'

const props=defineProps({ doc:Object, samplePhoto:String, zoom:{type:Number,default:0}, thumb:Boolean, eager:Boolean, progressive:Boolean })
const emit=defineEmits(['pages','error','pending'])
const host=ref(null)
const error=ref('')
let pages=[], observer, timer, viewport, thumbWidth=0, building
function scale(){
  return props.thumb ? thumbWidth/width :
    props.zoom>0 ? props.zoom/100 : Math.min(host.value.clientWidth/width,1)
}
function fit(el,ratio){
  el.style.width=ratio*width+'px'
  el.style.height=ratio*height+'px'
  el.firstElementChild.style.transform='scale('+ratio+')'
}
function layout(){
  if(!host.value) return
  const ratio=scale()
  for(const el of host.value.children) fit(el,ratio)
}
function frameFor(page,index,total,ratio){
  const wrap=document.createElement('div')
  wrap.className='cv-frame'
  wrap.dataset.page=(index+1)+' / '+total
  wrap.append(page)
  fit(wrap,ratio)
  return wrap
}
function failed(e){
  pages=[]
  host.value.replaceChildren()
  error.value=e.message
  emit('error',error.value)
}
function cancelBuild(){
  building?.return()
  building=null
}
function yieldPreview(){
  return window.scheduler?.yield ? window.scheduler.yield() : new Promise(requestAnimationFrame)
}
// 多页导入先显示第一页。长文分批排版，编辑、重选文件或离开时丢弃上一轮测量。
async function preview(){
  const iterator=building=paperPages(props.doc)
  const next=[]
  const frames=[]
  emit('pending')
  error.value=''
  try{
    // 首屏直接测量，后续页离屏组装，避免每追加一页都触发弹窗重排。
    const ratio=scale()
    while(building===iterator){
      const deadline=performance.now()+6
      do{
        const {value:page,done}=iterator.next()
        if(done){
          building=null
          pages=next
          const current=scale()
          frames.forEach((el,i)=>{
            el.dataset.page=(i+1)+' / '+pages.length
            if(current!==ratio) fit(el,current)
          })
          if(host.value.firstChild===frames[0]) host.value.append(...frames.slice(1))
          else host.value.replaceChildren(...frames)
          emit('pages',pages.length)
          return
        }
        const wrap=frameFor(page,next.length,'…',ratio)
        if(!next.length && !pages.length) host.value.replaceChildren(wrap)
        frames.push(wrap)
        next.push(page)
      }while(performance.now()<deadline)
      await yieldPreview()
    }
  }catch(e){
    if(building!==iterator) return
    cancelBuild()
    failed(e)
  }
}
function render(){
  clearTimeout(timer)
  timer=undefined
  pending.delete(render)
  viewport?.disconnect()
  viewport=undefined
  if(!props.doc || !host.value) return
  cancelBuild()
  if(props.progressive) return preview()
  try{
    const cached=props.thumb && thumbnails.get(props.doc)
    if(cached) thumbnails.delete(props.doc)
    if(props.thumb && !thumbWidth) thumbWidth=cached?.width || host.value.getBoundingClientRect().width
    pages=cached && cached.photo===props.samplePhoto ? [cached.page] : paginate(props.doc,props.thumb,props.samplePhoto)
    const ratio=scale()
    host.value.replaceChildren(...pages.map((page,i)=>frameFor(page,i,pages.length,ratio)))
    error.value=''
    emit('pages',pages.length)
  }catch(e){failed(e)}
}
function queueVisibleThumb(){
  if(!host.value || viewport) return
  if(!window.IntersectionObserver) return scheduleThumb(render)
  viewport=new IntersectionObserver(entries=>{
    if(!viewport) return
    if(entries.at(-1).isIntersecting) scheduleThumb(render)
    else pending.delete(render)
  },{rootMargin:'200px 0px'})
  viewport.observe(host.value)
}
// 连续取色只更新已排好的纸张，避免每次拖动都重新分页。
watch(()=>props.doc.layout.color,color=>{
  for(const page of pages) setPaperColor(page,color)
})
watch(()=>{
  const {body,layout}=props.doc
  const inputs=[body,props.samplePhoto]
  for(const key of Object.keys(layout)) if(key!=='color') inputs.push(layout[key])
  return inputs
},(inputs,previous)=>{
  if(props.thumb){
    if(inputs.length!==previous.length || inputs.some((value,i)=>value!==previous[i])) queueVisibleThumb()
    return
  }
  if(props.progressive){
    cancelBuild()
    emit('pending')
  }
  clearTimeout(timer)
  timer=setTimeout(render,140)
},{deep:true})
watch(()=>props.zoom,layout)
// 从下方移到首行的样张可能还在等待可见性回调。
watch(()=>props.eager,eager=>{
  if(eager && props.thumb && !pages.length) render()
},{flush:'post'})
onMounted(()=>{
  observer=new ResizeObserver(([entry])=>{
    // 模板页被暂存时没有布局宽度，保留上次的缩放比例。
    if((props.thumb && !entry.contentRect.width) || (props.progressive && entry.contentRect.width===thumbWidth)) return
    thumbWidth=entry.contentRect.width
    layout()
  })
  observer.observe(host.value)
  if(props.thumb && !props.eager && !thumbnails.has(props.doc)) queueVisibleThumb()
  else render()
  // PDF 导入使用本机系统字体，不因站点图标等其他字体加载结束而再次排完整份文档。
  if(!props.progressive && document.fonts.status==='loading') document.fonts.ready.then(()=>{
    if(!props.thumb) render()
    else if(pages.length) queueVisibleThumb()
  })
})
onBeforeUnmount(()=>{
  clearTimeout(timer)
  cancelBuild()
  observer?.disconnect()
  const ready=props.thumb && !viewport && pages.length && document.fonts.status==='loaded'
  viewport?.disconnect()
  viewport=undefined
  pending.delete(render)
  if(ready){
    pages[0].remove()
    thumbnails.set(props.doc,{page:pages[0],photo:props.samplePhoto,width:thumbWidth})
  }
})
function currentPages(){
  if(timer) render()
  if(!pages.length) throw Error(error.value || '请等待预览完成')
  return pages
}
defineExpose({
  render:()=>{if(timer) render()},
  inspect:()=>screenResume(readPages(currentPages()),!!pages[0]?.querySelector('.cv-sidebar')),
  print:()=>exportPDF(currentPages(),props.doc.title)
})
</script>
<template>
  <p v-if="error && !thumb" role="alert">{{error}}</p>
  <div ref="host" class="cv-pages" :class="{'cv-mini':thumb}" :inert="thumb"></div>
</template>
<style>
.cv-pages {width:100%;min-width:0}
.cv-frame {position:relative; margin-inline:auto;box-shadow:0 3px 14px #0002}
.cv-pages:not(.cv-mini) .cv-frame {margin-bottom:36px}
.cv-pages:not(.cv-mini) .cv-frame:after {content:attr(data-page);position:absolute;bottom:-28px;left:0;right:0;color:var(--quiet);font-size:12px;text-align:center}
.cv-mini {pointer-events:none;user-select:none;aspect-ratio:210/297;overflow:hidden;border-radius:3px}
</style>
