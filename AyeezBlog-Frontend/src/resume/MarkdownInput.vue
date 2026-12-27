<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import Icon from '@/components/ReadingIcon.vue'
import ResumeForm from './ResumeForm.vue'
const props=defineProps({resumeId:{type:String,required:true}})
const modeKey='xia-resume-editor-mode:'+props.resumeId
const visual=ref(readFormMode())
const emit=defineEmits(['editor-scroll','caret-change'])
const text=defineModel({type:String,required:true})
const section=defineModel('section',{type:Number})
const box=ref(),mirror=ref(),form=ref()
const lines=computed(()=>text.value.split('\n'))
const current=ref(1)
const undo=ref([]),redo=ref([])
let last=0,caret=0,internal=false
function readFormMode(){
  try{
    return localStorage.getItem(modeKey)==='form'
  }catch{
    return false
  }
}
// 只记住手动选择，插入分页时临时切回 Markdown 不改变偏好。
function setFormMode(enabled){
  visual.value=enabled
  try{
    localStorage.setItem(modeKey,enabled?'form':'markdown')
  }catch{ /* 浏览器禁止存储时，本页仍可切换。 */ }
}
function scroll(event){
  if(!box.value) return
  mirror.value.style.transform='translateY('+-box.value.scrollTop+'px)'
  if(event) emit('editor-scroll',box.value)
}
function scrollElements(){
  return visual.value ? {area:form.value?.$el} : {area:box.value,mirror:mirror.value}
}
let observer
onMounted(()=>{
  observer=new ResizeObserver(([{contentRect}])=>{
    // 移动端的可用行宽包含小数，取整会让光标与高亮层错开一行。
    mirror.value.style.width=contentRect.width+'px'
    scroll()
  })
  observer.observe(box.value)
})
onBeforeUnmount(()=>observer?.disconnect())
function position(){
  const el=box.value
  current.value=el.value.slice(0,el.selectionStart).split('\n').length
  if(!visual.value) emit('caret-change',el)
}
function formCaret({target}){
  if(target.dataset.cvField) emit('caret-change',target)
}
function restoreCaret(index,el=box.value){
  const at=Math.min(index,el.value.length)
  el.setSelectionRange(at,at)
  if(el===box.value) position()
  // 桌面端可以直接续写，不抢占其他控件的焦点或唤起触屏键盘。
  if(document.activeElement===document.body && matchMedia('(pointer:fine)').matches){
    el.focus({preventScroll:true})
  }
}
function focus(index){
  if(visual.value) return
  nextTick(()=>{
    const el=box.value
    if(!el) return
    el.focus()
    el.setSelectionRange(index,index)
    position()
    const y=mirror.value.children[current.value-1]?.offsetTop || 0
    if(y<el.scrollTop || y>el.scrollTop+el.clientHeight-44) el.scrollTop=Math.max(0,y-75)
    scroll()
  })
}
function snapshot(list){
  list.push({text:text.value,at:box.value.selectionStart})
  if(list.length>70) list.shift()
}
function change(value,at,typing=false){
  if(value===text.value) return
  const now=Date.now()
  if(!typing||now-last>550||caret!==box.value.selectionStart-1) snapshot(undo.value)
  redo.value=[]
  internal=true
  text.value=value
  last=typing?now:0
  caret=at
  if(typing) position()
  else focus(at)
}
function history(back){
  const from=back?undo.value:redo.value
  if(!from.length) return
  snapshot(back?redo.value:undo.value)
  const item=from.pop()
  internal=true
  text.value=item.text
  last=0
  focus(item.at)
}
function keys(e){
  if(e.isComposing||!(e.ctrlKey||e.metaKey)) return
  const key=e.key.toLowerCase()
  if(key==='z'||key==='y'){
    e.preventDefault()
    history(key==='z'&&!e.shiftKey)
  }
}
function selection(){
  if(visual.value) return {start:0,end:text.value.length,text:text.value,selected:false}
  const {selectionStart:start,selectionEnd:end}=box.value
  return start===end?{start:0,end:text.value.length,text:text.value,selected:false}:
    {start,end,text:text.value.slice(start,end),selected:true}
}
function replace(value,{start,end}){
  const result=text.value.slice(0,start)+value+text.value.slice(end)
  if(result.length>60000) throw new Error('替换后超过 60000 字，请精简内容')
  change(result,start+value.length)
}
function pageBreak(){
  if(visual.value){
    visual.value=false
    // 表单没有正文光标，切回源码后在末尾插入，供用户继续输入。
    box.value.setSelectionRange(text.value.length,text.value.length)
  }
  const at=box.value.selectionStart
  replace('\n\n<!-- pagebreak -->\n\n',{start:at,end:at})
}
watch(text,()=>{
  if(!internal){undo.value=[];redo.value=[];current.value=1}
  internal=false
  nextTick(scroll)
})
defineExpose({selection,replace,pageBreak,scrollElements,restoreCaret})
</script>
<template>
  <section class="cv-pane">
    <div class="cv-pane-head cv-between">
      <div class="cv-mode" role="group" :aria-label="$t('编辑方式')">
        <button :aria-pressed="!visual" @click="setFormMode(false)">Markdown</button>
        <button :aria-pressed="visual" @click="setFormMode(true)">{{$t('表单')}}</button>
      </div>
      <div class="cv-actions">
        <button class="cv-icon" :aria-label="$t('撤销','Undo')" :title="$t('撤销','Undo')" :disabled="!undo.length" @click="history(true)"><Icon name="undo"/></button>
        <button class="cv-icon" :aria-label="$t('重做')" :title="$t('重做')" :disabled="!redo.length" @click="history(false)"><Icon name="redo"/></button>
      </div>
    </div>
    <ResumeForm v-if="visual" ref="form" v-model:section="section" :text="text" @change="value=>change(value,0)"
      @focusin="formCaret" @input="formCaret" @selectionchange="formCaret" @click="formCaret" @keyup="formCaret"
      @scroll.capture="formCaret" @scroll="emit('editor-scroll',$event.target)"/>
    <div v-show="!visual" class="cv-source" data-lenis-prevent>
      <div class="cv-code" aria-hidden="true">
        <div ref="mirror">
          <div v-for="(line,i) in lines" :key="i" :data-line="i+1" :class="{current:i+1===current,head:/^#{1,6}\s/.test(line),meta:/^(:::|<!--)/.test(line)}"><span v-for="(part,j) in line.split(/(\*\*[^*]+\*\*)/g)" :key="j" :class="{bold:j%2}">{{part}}</span></div>
        </div>
      </div>
      <textarea ref="box" :value="text" wrap="soft" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="60000"
        :placeholder="$t('# 姓名 - 求职意向\n\n## 教育背景\n\n## 工作经历\n\n## 项目经历\n\n## 专业技能')" :aria-label="$t('Markdown 简历正文')"
        @input="change($event.target.value,$event.target.selectionStart,true)" @keydown="keys" @scroll="scroll" @select="position" @click="position" @keyup="position"
        @selectionchange="emit('caret-change',$event.target)"/>
    </div>
  </section>
</template>
