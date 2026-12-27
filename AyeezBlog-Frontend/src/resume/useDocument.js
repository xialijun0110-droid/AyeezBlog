import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from '../i18n/index.js'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

export function useDocument(repo,id,render){
  const doc=ref(),version=ref(0),failure=ref(''),dirty=ref(false),saving=ref(false)
  const status=computed(()=>saving.value?'保存中…':failure.value?'保存失败':dirty.value?'待保存':'已保存到账号')
  let timer,sequence=0,pending,checkpoint=false,discard=false
  async function load(){
    failure.value=''
    try{
      if(!repo.cloud || id.startsWith('local-')) throw new Error('请登录原账号并检查账号服务后重试')
      const entry=await repo.get(id)
      version.value=entry.version
      doc.value=entry.document
    }catch(e){failure.value=e.message}
  }
  watch(doc,(_,before)=>{
    if(!before) return
    dirty.value=true
    sequence++
    clearTimeout(timer)
    timer=setTimeout(flush,750)
  },{deep:true,flush:'sync'})

  // 同一份文档只有一个保存请求在途，等待期间的输入再按最新版本保存。
  async function drain(){
    saving.value=true
    failure.value=''
    try{
      while(dirty.value){
        const stamp=sequence
        const savePoint=checkpoint
        checkpoint=false
        const saved=await repo.save(id,version.value,doc.value,savePoint)
        version.value=saved.version
        dirty.value=stamp!==sequence
      }
      return true
    }catch(e){
      failure.value=e.message
      return false
    }finally{saving.value=false}
  }
  function flush(){
    // 输入后立即离开时，合并还在等待重排的页数变更。
    if(timer && dirty.value) render()
    clearTimeout(timer)
    timer=undefined
    if(!pending) pending=drain().finally(()=>{pending=null})
    return pending
  }
  async function leave(){
    return discard || !dirty.value || await flush() || confirm(t('还有改动没有保存，确定离开吗？'))
  }
  function warn(event){
    if(dirty.value){
      event.preventDefault()
      event.returnValue=''
    }
  }
  function background(){if(document.hidden && dirty.value) flush()}
  onBeforeRouteLeave(leave)
  onBeforeRouteUpdate(leave)
  onMounted(()=>{
    load()
    window.addEventListener('beforeunload',warn)
    document.addEventListener('visibilitychange',background)
  })
  onBeforeUnmount(()=>{
    clearTimeout(timer)
    window.removeEventListener('beforeunload',warn)
    document.removeEventListener('visibilitychange',background)
  })
  return {doc,version,failure,load,status,flush,savePoint:()=>{checkpoint=true},discard:()=>{discard=true}}
}
