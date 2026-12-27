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
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { exportPDF, height, paginate, paperPages, prepareSinglePage, setPaperColor, width } from './paper'
import { readPages, screenResume } from './screening'
import './paper.css'

const props=defineProps({ doc:Object, samplePhoto:String, zoom:{type:Number,default:0}, thumb:Boolean, singlePageTrial:Boolean, enqueue:Function, eager:Boolean, progressive:Boolean })
// 管理端复用纸张预览，未提供翻译时沿用原文。
const translate=inject('authTranslate',text=>text)
const emit=defineEmits(['pages','error','pending'])
const host=ref(null)
const error=ref('')
let pages=[], observer, timer, viewport, measuredWidth=0, building, pageCheck, firstFrame, dequeue
function scale(){
  if(props.thumb) return measuredWidth/width
  if(props.zoom>0) return props.zoom/100
  return Math.min((props.singlePageTrial ? measuredWidth : host.value.clientWidth)/width,1)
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
// 切换语言只更新头像说明，不重新排版，也不修改简历正文。
function updatePhotoLabel(root){
  const photo=root?.querySelector('.cv-person > img')
  if(photo) photo.alt=translate('简历头像')
}
watch(()=>translate('简历头像'),()=>updatePhotoLabel(host.value))
function frameFor(page,index,total,ratio){
  if(index===0 && !props.thumb) updatePhotoLabel(page)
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
function trySinglePage(){
  const trial=prepareSinglePage(props.doc,props.samplePhoto)
  if(!trial) return false
  const frame=frameFor(trial.page,0,1,scale())
  frame.style.visibility='hidden'
  host.value.replaceChildren(frame)
  // ResizeObserver 在布局完成后触发。跨页或侧栏溢出时，仍交给完整的首页分页算法。
  pageCheck=new ResizeObserver(()=>{
    pageCheck.disconnect()
    pageCheck=undefined
    if(!trial.fits(scale())) return render(true)
    pages=[trial.page]
    frame.style.visibility=''
    error.value=''
    emit('pages',1)
  })
  pageCheck.observe(trial.page)
  return true
}
function cancelPendingRender(){
  if(firstFrame!==undefined) cancelAnimationFrame(firstFrame)
  firstFrame=undefined
  clearTimeout(timer)
  timer=undefined
  pageCheck?.disconnect()
  pageCheck=undefined
}
function render(forcePagination=false){
  cancelPendingRender()
  cancelThumb()
  viewport?.disconnect()
  viewport=undefined
  if(!props.doc || !host.value) return
  cancelBuild()
  if(props.progressive) return preview()
  try{
    const cached=props.thumb && thumbnails.get(props.doc)
    if(cached) thumbnails.delete(props.doc)
    if(props.thumb && !measuredWidth) measuredWidth=cached?.width || host.value.getBoundingClientRect().width
    // 普通单页样张首次预览只排一次。智能一页的缩放、长文及手动分页仍使用完整算法。
    if(props.singlePageTrial && (props.thumb || !props.doc.layout.smart) &&
        !forcePagination && !cached && !pages.length && trySinglePage()) return
    pages=cached && cached.photo===props.samplePhoto ? [cached.page] : paginate(props.doc,props.thumb,props.samplePhoto)
    const ratio=scale()
    host.value.replaceChildren(...pages.map((page,i)=>frameFor(page,i,pages.length,ratio)))
    error.value=''
    emit('pages',pages.length)
  }catch(e){failed(e)}
}
function cancelThumb(){
  pending.delete(render)
  dequeue?.()
  dequeue=undefined
}
function enqueueThumb(){
  if(props.enqueue) dequeue??=props.enqueue(render)
  else scheduleThumb(render)
}
function queueVisibleThumb(){
  if(!host.value || viewport) return
  if(!window.IntersectionObserver) return enqueueThumb()
  viewport=new IntersectionObserver(entries=>{
    if(!viewport) return
    if(entries.at(-1).isIntersecting) enqueueThumb()
    else cancelThumb()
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
  // 后台预览随弹窗挂载。等容器有实际宽度再首绘，避免读取 clientWidth 强制整页重排。
  const waitForWidth=props.singlePageTrial && !props.thumb
  observer=new ResizeObserver(([entry])=>{
    // 模板页被暂存时没有布局宽度，保留上次的缩放比例。
    if((props.thumb || waitForWidth) && !entry.contentRect.width) return
    if((props.progressive || waitForWidth) && entry.contentRect.width===measuredWidth) return
    measuredWidth=entry.contentRect.width
    if(waitForWidth && !pages.length && !pageCheck && !error.value) {
      firstFrame??=requestAnimationFrame(()=>render())
      return
    }
    layout()
  })
  observer.observe(host.value)
  if(waitForWidth) return
  if(props.thumb && !props.eager && !thumbnails.has(props.doc)) queueVisibleThumb()
  else render()
  // PDF 导入使用本机系统字体，不因站点图标等其他字体加载结束而再次排完整份文档。
  if(!props.progressive && !props.singlePageTrial && document.fonts.status==='loading') document.fonts.ready.then(()=>{
    if(!props.thumb) render()
    else if(pages.length) queueVisibleThumb()
  })
})
// 弹窗开始退出就停止首绘、试排和输入防抖，保留已经显示的纸张到动画结束。
function stopPreview(){
  cancelPendingRender()
  cancelBuild()
  observer?.disconnect()
}
onBeforeUnmount(()=>{
  stopPreview()
  const ready=props.thumb && !viewport && pages.length && document.fonts.status==='loaded'
  viewport?.disconnect()
  viewport=undefined
  cancelThumb()
  if(ready){
    pages[0].remove()
    thumbnails.set(props.doc,{page:pages[0],photo:props.samplePhoto,width:measuredWidth})
  }
})
// 保存和打印必须拿到最终分页，包括用户在首次试排完成前立即提交的情形。
function flushRender(){
  if(timer || pageCheck || (props.singlePageTrial && !pages.length)) render(true)
}
function currentPages(){
  flushRender()
  if(!pages.length) throw Error(error.value || '请等待预览完成')
  return pages
}
defineExpose({
  render:flushRender,
  stopPreview,
  inspect:()=>screenResume(readPages(currentPages()),!!pages[0]?.querySelector('.cv-sidebar')),
  print:()=>exportPDF(currentPages(),props.doc.title)
})
</script>
<template>
  <p v-if="error && !thumb" role="alert">{{translate(error)}}</p>
  <div ref="host" class="cv-pages" :class="{'cv-mini':thumb}" :inert="thumb"></div>
</template>
<style>
.cv-pages {width:100%;min-width:0}
.cv-frame {position:relative; margin-inline:auto;box-shadow:0 3px 14px #0002}
.cv-pages:not(.cv-mini) .cv-frame {margin-bottom:36px}
.cv-pages:not(.cv-mini) .cv-frame:after {content:attr(data-page);position:absolute;bottom:-28px;left:0;right:0;color:var(--quiet);font-size:12px;text-align:center}
.cv-mini {pointer-events:none;user-select:none;aspect-ratio:210/297;overflow:hidden;border-radius:3px}
</style>
