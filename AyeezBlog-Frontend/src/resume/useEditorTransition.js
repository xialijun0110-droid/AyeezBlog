import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { motionEnabled } from '../utils/motion.js'
import { resumeTabs } from './navigation.js'

// 按本次导航交接就绪信号，不缓存编辑器、账号或简历数据。
const arrivals=new WeakMap()
const maxSnapshotWait=180
const isLibrary=name=>name==='ResumeTemplatePreview' || resumeTabs.some(([tab])=>tab===name)

function transition(to,from){
  const entering=to.name==='ResumeEdit' && isLibrary(from.name)
  const returning=from.name==='ResumeEdit' && isLibrary(to.name)
  if(!(entering || returning) || document.hidden || !motionEnabled()) return

  const arrival={}
  arrivals.set(to,arrival)
  if(!document.startViewTransition) return

  // 离开守卫已完成保存。快照拍好就放行路由，慢请求不能一直冻结旧画面。
  return new Promise(proceed=>{
    const view=document.startViewTransition(()=>new Promise(done=>{
      arrival.reveal=()=>{
        clearTimeout(timer)
        arrival.reveal=null
        done()
      }
      const timer=setTimeout(arrival.reveal,maxSnapshotWait)
      proceed()
    }))
    // 连续导航或切到后台时浏览器可跳过快照，不阻塞路由。
    view.ready.catch(()=>proceed())
  })
}

export function useEditorTransition(shell,ready){
  const router=useRouter()
  onBeforeUnmount(router.beforeResolve(transition))
  const target=router.currentRoute.value
  const arrival=arrivals.get(target)
  const switching=ref(!!arrival)
  if(!arrival) return switching
  arrivals.delete(target)
  watch(ready,()=>{
    switching.value=false
    if(arrival.reveal) arrival.reveal()
    // 不支持快照或已显示加载提示时，只在内容就绪后淡入一次。
    else if(motionEnabled()) shell.value?.animate?.([{opacity:.76},{opacity:1}],{duration:150,easing:'ease-out'})
  },{flush:'post',once:true})
  onBeforeUnmount(()=>arrival.reveal?.())
  return switching
}
