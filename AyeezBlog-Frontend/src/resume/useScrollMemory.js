import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

function readPositions(key){
  try{
    return JSON.parse(localStorage.getItem(key)) || {}
  }catch{
    return {}
  }
}

const offset=value=>Number.isFinite(value) && value>0 ? value : 0
const validCaret=value=>Number.isSafeInteger(value) && value>=0

export function useScrollMemory(id,editor,stage,full){
  const key='xia-resume-scroll:'+id
  const saved=readPositions(key)
  const positions={
    markdown:offset(saved.markdown),form:offset(saved.form),
    caret:validCaret(saved.caret) ? saved.caret : undefined,
    preview:offset(saved.preview),previewX:offset(saved.previewX)
  }
  const field=saved.field
  if(typeof field?.key==='string' && validCaret(field.at)){
    positions.field={key:field.key,at:field.at,top:offset(field.top),left:offset(field.left)}
  }
  // 展开的模块会影响表单高度，先还原模块再定位。
  const section=saved.section
  const formSection=ref(section===null || (Number.isInteger(section) && section>=0) ? section : -1)
  const panels=new WeakMap(),scrollTops=new WeakMap()
  let timer
  function restore(el,name){
    if(panels.has(el) || !el?.clientHeight) return
    panels.set(el,name)
    if(name==='markdown'){
      // 从表单插入分页时，编辑器已经将光标定位到正文末尾。
      if(document.activeElement===el) return
      if(positions.caret!==undefined) editor.value.restoreCaret(positions.caret)
    }else if(name==='form' && positions.field){
      // 只在已展开的模块内找对应字段，字段不存在时不移动焦点。
      const {key,at,top,left}=positions.field
      const input=[...el.querySelectorAll('[data-cv-field]')].find(node=>node.dataset.cvField===key)
      if(input){
        editor.value.restoreCaret(at,input)
        input.scrollTop=top
        input.scrollLeft=left
      }
    }
    el.scrollTop=positions[name]
    if(name==='preview') el.scrollLeft=positions.previewX
    // 标记实际落点，避免恢复产生的 scroll 事件触发反向联动。
    scrollTops.set(el,el.scrollTop)
  }
  function restorePreview(){
    if(!full.value) restore(stage.value,'preview')
  }
  // 表单会重新挂载，源码则由 v-show 显隐；等两者都完成更新再读取高度。
  watch(()=>editor.value?.scrollElements().area,area=>{
    if(area) nextTick(()=>restore(area,editor.value?.scrollElements().mirror?'markdown':'form'))
  })
  watch(full,enabled=>{
    if(enabled) panels.delete(stage.value)
  })

  function rememberCaret(el){
    if(!el || document.activeElement!==el) return
    // 只保存选区的活动端，避免重新打开后输入时覆盖选中的文字。
    const at=el.selectionDirection==='backward' ? el.selectionStart : el.selectionEnd
    if(panels.get(el)==='markdown'){
      if(positions.caret===at) return
      positions.caret=at
    }else{
      const key=el.dataset.cvField
      if(!key || panels.get(el.closest('.cv-form'))!=='form') return
      const top=offset(el.scrollTop),left=offset(el.scrollLeft),last=positions.field
      if(last?.key===key && last.at===at && last.top===top && last.left===left) return
      positions.field={key,at,top,left}
    }
    scheduleSave()
  }
  function rememberScroll(el){
    const name=panels.get(el)
    if(!name || !el.clientHeight) return
    const top=offset(el.scrollTop),x=offset(el.scrollLeft)
    if(positions[name]===top && (name!=='preview' || positions.previewX===x)) return
    positions[name]=top
    if(name==='preview') positions.previewX=x
    scheduleSave()
  }
  function scheduleSave(){
    clearTimeout(timer)
    timer=setTimeout(save,150)
  }
  function save(){
    clearTimeout(timer)
    timer=null
    try{
      localStorage.setItem(key,JSON.stringify({...positions,section:formSection.value}))
    }catch{ /* 浏览器禁止存储时仍可正常滚动。 */ }
  }
  watch(formSection,()=>{
    positions.field=undefined
    scheduleSave()
  })
  function flush(){
    // 快速刷新或离开时，最后一次光标或滚动事件可能尚未派发。
    rememberCaret(document.activeElement)
    rememberScroll(editor.value?.scrollElements().area)
    rememberScroll(stage.value)
    if(timer) save()
  }
  function background(){
    if(document.hidden) flush()
  }
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',background)
  onBeforeUnmount(()=>{
    flush()
    window.removeEventListener('pagehide',flush)
    document.removeEventListener('visibilitychange',background)
  })
  return {scrollTops,formSection,rememberScroll,rememberCaret,restorePreview}
}
