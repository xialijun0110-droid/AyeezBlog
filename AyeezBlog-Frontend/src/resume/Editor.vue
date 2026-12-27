<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '@/components/ReadingIcon.vue'
import PageBack from '@/components/PageBack.vue'
import Paper from './Paper.vue'
import MarkdownInput from './MarkdownInput.vue'
import Modal from './Modal.vue'
import PhotoPicker from './PhotoPicker.vue'
import AiDialog from './AiDialog.vue'
import Share from './Share.vue'
import Screening from './Screening.vue'
import ProjectExperience from './ProjectExperience.vue'
import { insertProject } from './form'
import { layouts,theme,spacingOptions,downloadMarkdown } from './templates'
import { resumeEditor, resumeLogin, resumePage } from './navigation'
import { useDocument } from './useDocument'
import { useScrollMemory } from './useScrollMemory'
import { previewOffset, scrollPoints } from './previewScroll'
import './editor.css'

const props=defineProps({id:String,repo:Object,signed:Boolean})
const router=useRouter()
const {doc,version,failure,load,status,flush,savePoint,discard}=useDocument(props.repo,props.id,()=>paper.value?.render())
defineExpose({ready:computed(()=>!!doc.value || !!failure.value)})
const layout=computed(()=>doc.value?.layout)
const paper=ref(),editor=ref(),stage=ref(),photo=ref(),title=ref()
const error=ref(''),modal=ref(''),selection=ref(),history=ref([]),restore=ref()
const preview=ref(false),full=ref(false),fit=ref(70),columnScale=ref(0),action=ref('')
const zoomKey='xia-resume-preview-zoom:'+props.id,minZoom=25,maxZoom=175
const previewZoom=ref(readPreviewZoom()),fullZoom=ref(0)
const zoom=computed(()=>full.value ? fullZoom.value : previewZoom.value)
const syncScrollKey='xia-resume-sync-scroll:'+props.id
const syncScroll=ref(readScrollSync())
const busy=computed(()=>!!action.value)
const scaleValue=computed(()=>{
  // 默认放大双栏预览。点击百分比后仍按整页适应窗口，手动缩放优先。
  if(zoom.value===null) return Math.max(fit.value,columnScale.value)
  return zoom.value || fit.value
})
const sizes=Array.from({length:8},(_,i)=>12+i)
const notes=computed(()=>{
  if(!layout.value?.smart||doc.value.pages===1) return ''
  return /<!--\s*pagebreak\s*-->/i.test(doc.value.body)?'已保留手动分页':'内容较多，已保留多页以保证可读性'
})
let scrollFrame,pendingScroll,renderedBody,points,previewMeasured=false
const {scrollTops,formSection,rememberScroll,rememberCaret,restorePreview}=useScrollMemory(props.id,editor,stage,full)
function resetScrollPoints(){
  points=null
  // 缩放和重新分页可能使浏览器自动修正预览位置，不能因此拖动左侧编辑框。
  if(stage.value) scrollTops.set(stage.value,stage.value.scrollTop)
}
function onPages(count){
  doc.value.pages=count
  renderedBody=doc.value.body
  resetScrollPoints()
  if(previewMeasured) nextTick(restorePreview)
  // 输入后预览会延迟重排，等新纸张就绪再处理这期间的最后一次滚动。
  if(pendingScroll) queueScroll()
}
function readScrollSync(){
  try{
    return localStorage.getItem(syncScrollKey)!=='false'
  }catch{
    return true
  }
}
function setScrollSync(enabled){
  syncScroll.value=enabled
  try{
    localStorage.setItem(syncScrollKey,String(enabled))
  }catch{ /* 浏览器禁止存储时，本页仍可切换。 */ }
  // 丢弃等待下一帧或重新分页的滚动，重新开启时从两栏当前位置开始。
  cancelAnimationFrame(scrollFrame)
  scrollFrame=null
  pendingScroll=null
  resetScrollPoints()
  const left=editor.value?.scrollElements().area
  if(left) scrollTops.set(left,left.scrollTop)
}
function onPanelScroll(source){
  rememberScroll(source)
  if(!syncScroll.value) return
  // 忽略联动写回和纯横向滚动。用户换到另一侧滚动时立即接管。
  if((scrollTops.get(source)??0)===source.scrollTop) return
  scrollTops.set(source,source.scrollTop)
  if(full.value) return
  pendingScroll=source
  queueScroll()
}
function queueScroll(){
  if(scrollFrame!=null || renderedBody!==doc.value.body) return
  scrollFrame=requestAnimationFrame(()=>{
    scrollFrame=null
    if(renderedBody!==doc.value.body) return
    const source=pendingScroll
    pendingScroll=null
    const right=stage.value
    if(full.value || !right?.clientHeight || !editor.value) return
    const {area:left,mirror}=editor.value.scrollElements()
    if(!left?.clientHeight || (source!==left && source!==right) ||
        left.scrollHeight<=left.clientHeight || right.scrollHeight<=right.clientHeight) return
    const fromPreview=source===right
    const target=fromPreview?left:right
    // 等待下一帧期间另一栏已滚动，但它的 scroll 事件可能还没派发。
    if(target.scrollTop!==(scrollTops.get(target)??0)) return
    // Markdown 连续滚动复用位置表，表单模块展开、折叠时按当前高度计算。
    const mapping=mirror ? (points??=scrollPoints(left,mirror,right)) : scrollPoints(left,null,right)
    target.scrollTop=previewOffset(mapping,source.scrollTop,fromPreview)
    scrollTops.set(target,target.scrollTop)
  })
}
watch(scaleValue,resetScrollPoints,{flush:'post'})
let observer,active=true
watch(stage,el=>{
  observer?.disconnect()
  if(!el) return
  observer=new ResizeObserver(([{contentRect:r}])=>{
    resetScrollPoints()
    previewMeasured=r.width>0
    if(!previewMeasured) return
    const widthRatio=r.width/794
    fit.value=Math.floor(Math.min(widthRatio,Math.max(.46,(r.height-31)/1123),1)*100)
    // 左栏可见时，纸张默认占预览可用宽度的 85%，最大为原尺寸。
    columnScale.value=editor.value?.$el.offsetWidth ? Math.floor(Math.min(widthRatio*.85,1)*100) : 0
    // 等纸张应用实际缩放，避免按初始尺寸截断靠近底部的位置。
    if(renderedBody!==undefined) nextTick(restorePreview)
  })
  observer.observe(el)
})
function readPreviewZoom(){
  try{
    const saved=localStorage.getItem(zoomKey)
    // 适应窗口跟随可用空间变化，没有记录时沿用默认的双栏比例。
    if(saved==='fit') return 0
    const value=Number(saved)
    return Number.isInteger(value) && value>=minZoom && value<=maxZoom ? value : null
  }catch{
    return null
  }
}
function setZoom(value){
  // 全屏缩放仅在本次全屏预览生效。
  if(full.value){
    fullZoom.value=value
    return
  }
  previewZoom.value=value
  try{
    localStorage.setItem(zoomKey,value===0?'fit':String(value))
  }catch{ /* 浏览器禁止存储时，本页仍可缩放。 */ }
}
function scale(step){setZoom(Math.min(maxZoom,Math.max(minZoom,scaleValue.value+step)))}
function toggleFull(){
  full.value=!full.value
  fullZoom.value=0
}
function escape(e){
  // 全屏内还有投递检查等对话框时，Esc 只关闭最上层。
  if(e.key==='Escape' && !e.isComposing && !e.target.closest?.('dialog[open]')) full.value=false
}
window.addEventListener('keydown',escape)
onBeforeUnmount(()=>{
  active=false
  cancelAnimationFrame(scrollFrame)
  observer?.disconnect()
  window.removeEventListener('keydown',escape)
})
function pageBreak(){
  preview.value=false
  try{editor.value.pageBreak()}catch(e){error.value=e.message}
}
async function operation(fn,kind){
  if(busy.value) return
  action.value=kind
  error.value=''
  try{await fn()}catch(e){error.value=e.message}
  finally{action.value=''}
}
function openAi(){
  selection.value=editor.value.selection()
  modal.value='ai'
}
function addProject(draft){
  const body=doc.value.body
  const updated=insertProject(body,draft)
  if(updated.length>60000){
    error.value='插入后将超过 60000 字，请精简项目经历'
    return
  }
  operation(()=>apply(updated,{start:0,end:body.length}),'project')
}
async function apply(value,range=selection.value){
  if(!value.trim()) return
  if(!await flush()){
    if(modal.value==='project') error.value=failure.value
    else modal.value=''
    return
  }
  modal.value=''
  try{
    savePoint()
    editor.value.replace(value,range)
    await nextTick()
    await flush()
  }catch(e){error.value=e.message}
}
function browse(){
  operation(async()=>{
    history.value=await props.repo.history(props.id)
    if(modal.value!=='more') return
    restore.value=null
    modal.value='history'
  },'history')
}
function restoreVersion(){
  operation(async()=>{
    if(!await flush()){modal.value='';return}
    modal.value=''
    savePoint()
    doc.value=restore.value
    await flush()
  },'restore')
}
function copy(){
  operation(async()=>{
    const newDoc={...doc.value,title:doc.value.title.slice(0,75)+' 副本'}
    const saved=await props.repo.save(null,0,newDoc)
    if(!active) return
    discard()
    await router.replace(resumeEditor(saved.id,props.repo))
  },'copy')
}
function setPhoto(value){
  savePoint()
  layout.value.photo=value
  preview.value=true
  nextTick(()=>{
    stage.value?.scrollTo(0,0)
    resetScrollPoints()
  })
}
const report=ref()
function checkResume(){
  try{
    report.value=paper.value.inspect()
    modal.value='screen'
  }catch(e){error.value=e.message}
}
function printResume(unsaved=false){
  operation(async()=>{
    if(!unsaved && !await flush()){
      modal.value='unsaved'
      return
    }
    modal.value=''
    await nextTick()
    await paper.value.print()
  },'print')
}
function showShare(){
  operation(async()=>{
    if(await flush()) modal.value='share'
  },'share')
}
</script>

<template>
  <div v-if="!doc && failure" class="cv-empty" role="status">
    <PageBack :fallback="resumePage('ResumeMine',$route)" :fallback-label="$t('返回我的简历')"/>
    {{$t(failure)}}<button @click="load">{{$t('重试')}}</button>
    <router-link :to="resumeLogin($route)">{{$t('前往登录')}}</router-link>
  </div>
  <div class="cv-editor" v-else-if="doc" @keydown.ctrl.s.prevent="flush" @keydown.meta.s.prevent="flush">
    <div class="cv-between cv-heading">
      <div class="cv-actions">
        <PageBack icon-only :fallback="resumePage('ResumeMine',$route)" :fallback-label="$t('返回我的简历')"/>
        <input ref="title" v-model="doc.title" :style="{width:Math.min(18,Math.max(4,Array.from(doc.title).reduce((sum,c)=>sum+(c.charCodeAt(0)>255?1:.58),0)+.55))+'em'}" :aria-label="$t('简历名称')" maxlength="80" @keydown.enter="$event.target.blur()"/>
        <button :aria-label="$t('重命名')" @click="title.select()"><Icon name="edit"/></button>
        <small role="status" :class="{failed:failure}"><Icon :name="failure?'close':'cloud'"/>{{$t(status)}}</small>
      </div>
      <div class="cv-actions">
        <button class="cv-btn cv-photo-trigger" :disabled="busy" :title="$t('支持 8 MB 以内的 JPG、PNG、WebP 图片')" @click="photo.open()">
          <img v-if="layout.photo" :src="layout.photo" alt="" width="22" height="22"/>
          <svg v-else width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>
          </svg>
          {{layout.photo?$t('编辑头像','Edit photo'):$t('上传头像','Add photo')}}
        </button>
        <button class="cv-btn" @click="showShare" :disabled="busy" :aria-busy="action==='share'">
          <span v-if="action==='share'" class="motion-busy" aria-hidden="true"></span><Icon v-else name="share"/>{{$t('分享')}}
        </button>
        <button class="cv-btn hot" :disabled="busy" :aria-busy="action==='print'" @click="checkResume" :title="$t('在打印窗口选择另存为 PDF，A4 纸张、100% 缩放')">
          {{action==='print'?$t('准备打印…'):$t('导出 PDF ↓')}}
        </button>
      </div>
    </div>
    <div class="cv-tools" data-lenis-prevent>
      <label><Icon name="file"/><select v-model="layout.template" :aria-label="$t('模板')" @change="layout.color=theme($event.target.value).color"><option v-for="t in layouts" :key="t.id" :value="t.id">{{$t(t.name)}}</option></select></label>
      <label>Aa<select v-model="layout.font" :aria-label="$t('字体')"><option value="sans">{{$t('无衬线')}}</option><option value="serif">{{$t('宋体','Songti')}}</option><option value="mono">{{$t('等宽')}}</option></select></label>
      <label>{{$t('字号')}}<select v-model="layout.size" :aria-label="$t('字号')"><option v-for="n in sizes" :key="n" :value="n">{{n}}</option></select></label>
      <label>{{$t('行距')}}<select v-model="layout.spacing" :aria-label="$t('行距')"><option v-for="n in spacingOptions" :key="n" :value="n">{{n}}</option></select></label>
      <label>{{$t('页边距')}}<select v-model="layout.margin" :aria-label="$t('页边距')"><option v-for="n in 16" :key="n" :value="n+9">{{n+9}} mm</option></select></label>
      <label><input type="color" v-model="layout.color" :aria-label="$t('主题色')"/>{{$t('主题色')}}</label>
      <button class="cv-smart" :class="{chosen:layout.smart}" :aria-pressed="layout.smart" @click="layout.smart=!layout.smart"><Icon :name="layout.smart?'check':'file'"/>{{$t('智能一页')}}</button>
      <button @click="pageBreak" :title="$t('在光标位置手动分页')">{{$t('插入分页')}}</button>
      <button @click="error='';modal='project'" :disabled="busy"><Icon name="plus"/>{{$t('项目经历')}}</button>
      <button class="cv-ai" :disabled="busy" @click="openAi"><Icon name="magic"/>{{$t('AI 优化')}}</button>
      <button class="cv-icon" :disabled="busy" :aria-label="$t('更多设置')" :title="$t('照片、页码、历史与 Markdown 下载')" @click="modal='more'">•••</button>
    </div>
    <div v-if="failure" class="cv-error cv-actions" role="alert">{{$t(failure)}}<button @click="flush">{{$t('重试')}}</button><button @click="copy">{{$t('另存副本')}}</button></div>
    <div v-if="error" class="cv-error cv-actions" role="alert">{{$t(error)}}<button @click="error=''">{{$t('关闭')}}</button></div>
    <div class="cv-mobile" role="group" :aria-label="$t('切换编辑与预览')"><button :aria-pressed="!preview" :class="{chosen:!preview}" @click="preview=false">{{$t('编辑')}}</button><button :aria-pressed="preview" :class="{chosen:preview}" @click="preview=true">{{$t('预览 ·')}} {{doc.pages}} {{$t('页',doc.pages===1?'page':'pages')}}</button></div>
    <div class="cv-work" :class="{'cv-view':preview}">
      <MarkdownInput ref="editor" :resume-id="props.id" v-model="doc.body" v-model:section="formSection" @editor-scroll="onPanelScroll" @caret-change="rememberCaret"/>
      <section class="cv-pane cv-output" :class="{'cv-full':full}">
        <div class="cv-pane-head cv-between"><strong>{{$t('实时预览')}}</strong>
          <label v-if="!full" class="cv-scroll-sync" :title="$t('同步滚动')">
            <input :checked="syncScroll" type="checkbox" role="switch" :aria-label="$t('同步滚动')" @change="setScrollSync($event.target.checked)"/>
            <span>{{$t('同步滚动')}}</span>
          </label>
          <div class="cv-actions">
            <button class="cv-check" :disabled="busy" @click="checkResume">{{$t('投递检查')}}</button>
            <button class="cv-icon" :aria-label="$t('缩小')" :disabled="scaleValue<=minZoom" @click="scale(-10)">−</button>
            <button class="cv-fit" :title="$t('适应窗口')" :aria-label="$t('适应窗口，当前缩放 ')+scaleValue+'%'" :aria-pressed="!zoom" @click="setZoom(0)">{{scaleValue}}%</button>
            <button class="cv-icon" :aria-label="$t('放大')" :disabled="scaleValue>=maxZoom" @click="scale(10)">+</button>
            <button class="cv-icon" :aria-label="full?$t('退出全屏'):$t('全屏预览')" @click="toggleFull"><Icon :name="full?'close':'expand'"/></button>
          </div>
        </div>
        <div v-if="notes" class="cv-notes" role="status">{{$t(notes)}}</div>
        <div ref="stage" class="cv-stage" data-lenis-prevent @scroll.passive="onPanelScroll($event.target)">
          <Paper ref="paper" :doc="doc" :zoom="scaleValue" @pages="onPages"/>
        </div>
      </section>
    </div>
    <div class="cv-between cv-foot"><span>{{doc.body.length}} {{$t('字 · A4 ·')}} {{doc.pages}} {{$t('页',doc.pages===1?'page':'pages')}}</span><span>{{$t('导出时选择「另存为 PDF」 · A4 · 100%')}}</span></div>
    <PhotoPicker ref="photo" :photo="layout.photo" :round="['jade','ocean'].includes(layout.template)" @apply="setPhoto"/>
    <ProjectExperience v-if="modal==='project'" :busy="busy" :error="error" @close="modal='';error=''" @insert="addProject"/>
    <Screening v-if="modal==='screen'" :report="report" :busy="busy" @close="modal=''" @print="printResume()"/>
    <Modal v-if="modal==='unsaved'" :title="$t('改动尚未同步')" @close="modal=''">
      <p>{{$t(failure)}}{{$t('。仅导出当前内容时，其他设备上仍是上次保存的版本。')}}</p>
      <div class="cv-actions">
        <button class="cv-btn" :disabled="busy" @click="printResume(true)">{{$t('仅导出当前内容')}}</button>
        <button class="cv-btn hot" :disabled="busy" @click="printResume()">{{$t('重试保存并导出')}}</button>
      </div>
    </Modal>
    <Modal v-if="modal==='more'" :title="$t('文档设置')" @close="modal=''">
      <div class="cv-options">
        <label><input type="checkbox" v-model="layout.numbers"/> {{$t('纸面显示页码')}}</label>
        <button @click="modal='';photo.open()"><Icon name="upload"/>{{layout.photo?$t('编辑简历头像'):$t('上传简历头像')}}</button>
        <button :disabled="busy" @click="browse"><span v-if="action==='history'" class="motion-busy" aria-hidden="true"></span><Icon v-else name="clock"/>{{$t('版本历史')}}</button>
        <button @click="downloadMarkdown(doc)"><Icon name="download"/>{{$t('下载 Markdown 正文')}}</button>
        <button @click="copy" :disabled="busy"><span v-if="action==='copy'" class="motion-busy" aria-hidden="true"></span><Icon v-else name="copy"/>{{$t('另存副本')}}</button>
      </div>
      <p>{{$t('标题用 # 或 ##，列表用 - 。左右对齐的内容分别用 ::: left 和 ::: right 开始，单独一行 ::: 结束。删除分页符即可恢复自动分页。')}}</p>
      <p class="cv-error" v-if="error">{{$t(error)}}</p>
    </Modal>
    <Modal v-if="modal==='history'" :title="$t('版本历史')" :wide="!!restore" @close="modal=''">
      <div v-if="restore" class="cv-scroll"><Paper :doc="restore"/></div>
      <div class="cv-options" v-else-if="history.length">
        <button v-for="row in history" :key="row.version" :disabled="busy" @click="operation(async()=>{restore=await repo.history(id,row.version)},'version')">v{{row.version}} · {{new Date(row.saved*1000).toLocaleString($locale)}}</button>
      </div>
      <p v-else>{{$t('暂无历史版本')}}</p>
      <p v-if="action==='version'" role="status">{{$t('正在载入版本…')}}</p>
      <p v-if="error" class="cv-error" role="alert">{{$t(error)}}</p>
      <div v-if="restore" class="cv-actions"><button :disabled="busy" @click="restore=null">{{$t('返回')}}</button><button class="cv-btn hot" :disabled="busy" @click="restoreVersion">{{action==='restore'?$t('恢复中…'):$t('恢复此版本')}}</button></div>
    </Modal>
    <AiDialog v-if="modal==='ai'" v-bind="selection" :signed="signed" @apply="apply" @close="modal=''"/>
    <Share v-if="modal==='share'" :row="{id,version,title:doc.title}" :cloud="repo.cloud" @close="modal=''"/>
  </div>
</template>
