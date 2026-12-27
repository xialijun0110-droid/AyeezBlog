<script setup>
import { ref, computed, onBeforeUnmount, nextTick, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/ReadingIcon.vue'
import Paper from './Paper.vue'
import Modal from './Modal.vue'
import Share from './Share.vue'
import Screening from './Screening.vue'
import ImportResume from './ImportResume.vue'
import Gallery from './Gallery.vue'
import AiDialog from './AiDialog.vue'
import { blank, modified, theme, downloadMarkdown } from './templates'
import { updateFavorites } from './catalog'
import { resumeEditor, resumePage } from './navigation'
import { repository } from './storage'

const props=defineProps({repo:Object,uid:Number,checking:Boolean})
const emit=defineEmits(['login'])
const legacy=computed(()=>!!props.uid && !props.repo.cloud)
const route=useRoute(),router=useRouter()
const home=computed(()=>route.name==='ResumeHome')
const gallery=computed(()=>route.name==='ResumeTemplates' || route.name==='ResumeTemplatePreview')
const items=shallowRef([]),loading=ref(true),error=ref(''),busy=ref(false)
const saved=shallowRef({favorites:[]})
const tabs=['全部简历','已分享','回收站']
const tab=ref(0),search=ref(''),order=ref('最近编辑'),grid=ref(false)
const backward=ref(false)
function selectTab(next){
  if(next===tab.value) return
  backward.value=next<tab.value
  tab.value=next
}
const searchInput=ref()
function clearSearch(){
  search.value=''
  searchInput.value.focus()
}
function navigateTabs(event){
  if(event.altKey || event.ctrlKey || event.metaKey) return
  const count=tabs.length
  const next={
    ArrowLeft:(tab.value+count-1)%count,
    ArrowRight:(tab.value+1)%count,
    Home:0,End:count-1
  }[event.key]
  if(next===undefined) return
  event.preventDefault()
  selectTab(next)
  event.currentTarget.querySelectorAll('[role="tab"]')[next].focus({preventScroll:true})
}
const report=ref()
const selected=ref(),dialog=ref(''),newName=ref(''),printer=ref(),printDoc=shallowRef()
const shared=row=>row.expires>Date.now()/1000
const groups=computed(()=>{
  const visible=items.value.filter(row=>!row.trashed)
  return [visible,visible.filter(shared),items.value.filter(row=>row.trashed)]
})
const rows=computed(()=>{
  if(home.value) return groups.value[0].slice(0,3)
  const keyword=search.value.trim().toLowerCase()
  const filtered=groups.value[tab.value].filter(row=>row.title.toLowerCase().includes(keyword))
  if(order.value==='名称排序') filtered.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'))
  if(order.value==='最早编辑') filtered.reverse()
  return filtered
})
let request=0
async function load({background=false}={}){
  const seq=++request
  if(!props.repo) return
  if(!background) loading.value=true
  error.value=''
  try {
    const data=await props.repo.list()
    if(seq!==request) return
    if(route.name!=='ResumeTemplatePreview') items.value=data.items.map(row=>({...row,preview:blank(row.template,row.snippet)}))
    saved.value={favorites:data.favorites,favoriteColors:data.favoriteColors}
  }catch(e){if(seq===request) error.value=e.message}
  finally{if(seq===request) loading.value=false}
}
watch(()=>props.repo,(_,previous)=>{
  if(previous){
    // 在其他标签页切换账号时，清理仍属于原账号的导入或 AI 草稿。
    dialog.value=''
    selected.value=printDoc.value=report.value=null
  }
  items.value=[]
  saved.value={favorites:[]}
  load()
},{immediate:true})

// 多个预览页只同步已保存的收藏变更，不传递用户的简历或示例正文。
const channel=!legacy.value && typeof BroadcastChannel==='function'
  ? new BroadcastChannel('xia-resume-favorites') : null
if(channel) channel.onmessage=({data})=>{
  if(!props.repo || data?.uid!==props.uid || typeof data.id!=='string' || typeof data.on!=='boolean') return
  if(loading.value) return load()
  // 收藏比已发出的后台刷新更新，旧响应不能覆盖这次操作。
  request++
  saved.value=updateFavorites(saved.value,data.id,data.on,data.color)
}
function favorite(id,selectedColor){
  if(props.checking || loading.value) return
  const uid=props.uid,on=!saved.value.favorites.includes(id)
  const color=on?selectedColor:undefined
  run(async()=>{
    await props.repo.favorite(id,on,color)
    if(!active || uid!==props.uid) return
    request++
    saved.value=updateFavorites(saved.value,id,on,color)
    channel?.postMessage({uid,id,on,color})
  })
}
watch(()=>route.name,()=>{
  dialog.value=''
  selected.value=printDoc.value=report.value=null
  // 登录返回后还需本人确认创建。刷新或直接打开链接都不会写入空白简历。
  if(!props.uid || !props.repo?.cloud || route.name!=='ResumeMine') return
  const action=route.query.action
  if(['new','import','ai'].includes(action)){
    dialog.value=action
    router.replace({name:'ResumeMine'})
  }
},{immediate:true})
let active=true
onBeforeUnmount(()=>{active=false;channel?.close()})
async function run(func){
  if(busy.value) return
  busy.value=true
  error.value=''
  try{await func()}
  catch(e){error.value=e.message}
  finally{busy.value=false}
}
const edit=(id,repo=props.repo)=>router.push(resumeEditor(id,repo))
async function create(doc){
  const owner=props.uid
  if(!owner) throw new Error('请登录后再制作简历')
  const account=props.repo.cloud?props.repo:repository(owner)
  const row=await account.save(null,0,doc)
  if(active && owner===props.uid) await edit(row.id,account)
}
function start(){
  if(!props.uid) return emit('login','new')
  run(()=>create(blank()))
}
function choose(doc,id,color){
  if(props.checking) return
  if(!props.uid) return emit('login','template',id,color)
  run(()=>create(doc))
}
function optimize(){
  if(!props.uid) return emit('login','ai')
  dialog.value='ai'
}
function importResume(){
  if(!props.uid) return emit('login','import')
  error.value=''
  dialog.value='import'
}
function options(row){
  selected.value=row
  newName.value=row.title
  error.value=''
  dialog.value='options'
}
function exportChecked(){
  run(async()=>{
    dialog.value=''
    await nextTick()
    try{await printer.value.print()}
    finally{printDoc.value=null}
  })
}
function act(row,action){
  run(async()=>{
    if(['trash','restore','delete'].includes(action)){
      await props.repo.move(row,action)
    }else{
      const entry=await props.repo.get(row.id)
      const doc=entry.document
      if(action==='pdf'){
        printDoc.value=doc
        await nextTick()
        if(!active) return
        try{
          report.value=printer.value.inspect()
          dialog.value='screen'
        }catch(e){
          printDoc.value=null
          throw e
        }
        return
      }else if(action==='md') downloadMarkdown(doc)
      else if(action==='upload') return create(doc)
      else if(action==='copy') return create({...doc,title:doc.title.slice(0,75)+' 副本'})
      else if(action==='rename'){
        if(row.version!==entry.version) throw new Error('简历已在别处更新，请刷新列表')
        await props.repo.save(row.id,row.version,{...doc,title:newName.value.trim()})
      }
    }
    dialog.value=''
    if(action!=='md') await load()
  })
}
// 选择文件后窗口会重新获得焦点。账号仍由 Resume 复核，同一账号的列表等导入结束再刷新。
let refreshAfterImport=false
watch(dialog,(next,previous)=>{
  if(previous!=='import' || !refreshAfterImport) return
  refreshAfterImport=false
  if(!next && active) refresh()
})
function refresh(){
  if(dialog.value==='import'){
    refreshAfterImport=true
    return
  }
  if(!busy.value && !loading.value) load({background:true})
}
const templates=ref()
const ready=computed(()=>home.value || gallery.value ? templates.value?.loadingResults===false : !loading.value)
defineExpose({ready,busy,start,importResume,refresh})
</script>

<template>
  <ImportResume v-if="uid && dialog==='import'" :busy="busy" :error="error" @reset="error=''"
    @close="dialog='';error=''" @create="doc=>run(()=>create(doc))"/>
  <div v-if="error && !dialog" class="cv-error cv-between" role="alert">{{$t(error)}} <button @click="load">{{$t('重新加载')}}</button></div>
  <!-- 仅在当前简历空间内保留模板和已排版的缩略图，离开时一并释放。 -->
  <KeepAlive>
    <Gallery v-if="gallery || home" ref="templates" :home="home" @optimize="optimize" :favorites="saved.favorites" :favorite-colors="saved.favoriteColors"
      :busy="busy" :checking="checking" :loading="loading" @choose="choose" @favorite="favorite"/>
  </KeepAlive>
  <Modal v-if="dialog==='new'" :title="$t('新建简历')" @close="dialog=''">
    <p>{{$t('创建一份空白简历，编辑时自动保存到当前账号。')}}</p>
    <p v-if="error" class="cv-error" role="alert">{{$t(error)}}</p>
    <div class="cv-actions">
      <button class="cv-btn" :disabled="busy" @click="dialog=''">{{$t('取消')}}</button>
      <button class="cv-btn hot" :disabled="busy" @click="start">{{$t('创建简历')}}</button>
    </div>
  </Modal>
  <AiDialog v-if="dialog==='ai'" draft :signed="!!uid" text="" @close="dialog=''"
    @apply="text=>{dialog='';run(()=>create(blank('sky',text,'AI 优化简历')))}"/>
  <template v-if="!gallery && (!home || rows.length)">
    <div v-if="home" class="cv-between cv-recent">
      <h2>{{$t('最近编辑')}}</h2><router-link :to="resumePage('ResumeMine',route)">{{$t('查看全部 →')}}</router-link>
    </div>
    <template v-else>
      <div class="cv-between cv-filters search-filters">
        <div class="cv-tabs" role="tablist" :aria-label="$t('简历状态')" :class="{'cv-backward':backward}" :style="{'--cv-tab':tab}" @keydown="navigateTabs">
          <button v-for="(label,i) in tabs" :key="label" :id="'cv-tab-'+i" role="tab" aria-controls="cv-documents"
            :aria-selected="tab===i" :tabindex="tab===i?0:-1" :class="{chosen:tab===i}" @click="selectTab(i)">
            <Icon v-if="i===2" name="trash"/>{{$t(label)}}
            <span v-if="i!==2 && (items.length || (!loading && !error))">{{groups[i].length}}</span>
          </button>
        </div>
        <div class="cv-actions">
          <label class="cv-control cv-search search-field">
            <Icon name="search"/><input ref="searchInput" v-model="search" type="search" :placeholder="$t('搜索简历')" :aria-label="$t('搜索简历')"/>
            <small v-if="search.trim() && !loading && !error" role="status">{{rows.length}} {{$t('份',rows.length===1?'resume':'resumes')}}</small>
          </label>
          <label class="cv-sort">
            <select v-model="order" class="cv-control" :aria-label="$t('排序')"><option value="最近编辑">{{$t('最近编辑')}}</option><option value="最早编辑">{{$t('最早编辑')}}</option><option value="名称排序">{{$t('名称排序')}}</option></select>
            <Icon name="right"/>
          </label>
          <div class="cv-toggle" role="group" :aria-label="$t('显示方式')">
            <button class="cv-icon" :aria-label="$t('列表视图')" :title="$t('列表视图')" :aria-pressed="!grid" @click="grid=false"><Icon name="list"/></button>
            <button class="cv-icon" :aria-label="$t('网格视图')" :title="$t('网格视图')" :aria-pressed="grid" @click="grid=true"><Icon name="grid"/></button>
          </div>
        </div>
      </div>
    </template>
    <div v-bind="home ? {} : { id:'cv-documents', role:'tabpanel', 'aria-labelledby':'cv-tab-'+tab, 'aria-busy':loading }">
      <p v-if="loading" role="status" class="cv-library-empty cv-pending">{{$t('正在加载简历…')}}</p>
      <div v-else-if="rows.length" :class="{'cv-cards':home || grid,'cv-table':!home && !grid,'cv-grid':!home && grid}">
        <div v-if="!home && !grid" class="cv-row cv-columns"><span>{{$t('简历名称')}}</span><span>{{$t('模板')}}</span><span>{{$t('分享状态')}}</span><span>{{$t('最近编辑')}}</span><span>{{$t('操作')}}</span></div>
        <article class="cv-row" v-for="r in rows" :key="r.id">
          <button class="cv-doc" @click="r.trashed || legacy?options(r):edit(r.id)">
            <Paper :doc="r.preview" thumb/>
            <span><b :title="home ? undefined : r.title">{{r.title}}</b><small>{{home?modified(r.updated,$locale):'A4 · '+r.pages+$t(' 页',r.pages===1?' page':' pages')}}</small></span>
          </button>
          <template v-if="!home">
            <span class="cv-template"><i :style="{background:theme(r.template).color}"></i>{{$t(theme(r.template).name)}}</span>
            <span class="cv-state" :class="{shared:shared(r)}"><Icon :name="shared(r)?'share':'lock'"/>{{shared(r)?$t('已分享'):$t('私密')}}</span>
            <span class="cv-date">{{modified(r.updated,$locale)}}</span>
          </template>
          <div class="cv-actions">
            <template v-if="!home && !r.trashed">
              <button v-if="legacy" class="cv-btn" :disabled="busy" @click="act(r,'upload')"><Icon name="upload"/>{{$t('复制到账号')}}</button>
              <button v-else class="cv-btn" @click="edit(r.id)"><Icon name="edit"/>{{$t('编辑')}}</button>
              <button class="cv-icon" :disabled="busy" :title="$t('导出 PDF')" :aria-label="$t('导出 PDF')" @click="act(r,'pdf')"><Icon name="download"/></button>
            </template>
            <button v-if="r.trashed" class="cv-btn" :disabled="busy" @click="act(r,'restore')">{{$t('恢复')}}</button>
            <button class="cv-icon" :aria-label="r.title+$t(' 更多操作')" @click="options(r)">•••</button>
          </div>
        </article>
      </div>
      <div v-else-if="!error" class="cv-library-empty">
        <template v-if="search.trim()">
          <Icon name="search"/>
          <h2>{{$t('没有匹配的简历')}}</h2>
          <button class="cv-btn" @click="clearSearch">{{$t('清空搜索')}}</button>
        </template>
        <template v-else-if="tab===1">
          <Icon name="share"/>
          <h2>{{$t('暂无分享中的简历')}}</h2>
          <p>{{legacy?$t('本机草稿复制到账号后才能分享。'):$t('分享链接有效的简历会显示在这里。')}}</p>
        </template>
        <template v-else-if="tab===2">
          <Icon name="trash"/>
          <h2>{{$t('回收站是空的')}}</h2>
          <p>{{$t('移入回收站的简历可以在这里恢复。')}}</p>
        </template>
        <template v-else-if="legacy">
          <Icon name="desktop"/>
          <h2>{{$t('没有本机草稿')}}</h2>
          <p>{{$t('这里只显示保存在当前浏览器里的草稿。')}}</p>
        </template>
        <template v-else>
          <img src="@/assets/imgs/resume-folder.webp" width="540" height="360" alt=""/>
          <h2>{{$t('还没有简历')}}</h2>
          <p>{{$t('选择一个模板开始制作，或导入已有简历继续编辑。')}}</p>
          <div class="cv-actions">
            <router-link class="cv-btn hot" :to="resumePage('ResumeTemplates',route)"><Icon name="grid"/>{{$t('从模板开始')}}</router-link>
            <button class="cv-btn" :disabled="busy" @click="importResume"><Icon name="upload"/>{{$t('导入简历')}}</button>
          </div>
        </template>
      </div>
    </div>
  </template>
  <Modal v-if="dialog==='options'" :title="selected.title" @close="dialog=''">
    <div class="cv-options" v-if="!selected.trashed">
      <button v-if="!legacy" @click="dialog='rename'"><Icon name="edit"/>{{$t('重命名')}}</button>
      <button v-if="!legacy" @click="act(selected,'copy')"><Icon name="copy"/>{{$t('创建副本')}}</button>
      <button @click="act(selected,'md')"><Icon name="download"/>{{$t('下载 Markdown')}}</button>
      <button v-if="legacy" :disabled="busy" @click="act(selected,'upload')"><Icon name="upload"/>{{$t('复制到账号')}}</button>
      <button v-else @click="dialog='share'"><Icon name="share"/>{{$t('分享管理')}}</button>
      <button @click="dialog='trash'"><Icon name="trash"/>{{$t('移入回收站')}}</button>
    </div>
    <button v-else class="cv-btn" @click="dialog='delete'">{{$t('彻底删除')}}</button>
    <p v-if="error" class="cv-error">{{$t(error)}}</p>
  </Modal>
  <Modal v-else-if="['trash','delete','rename'].includes(dialog)" :title="{trash:$t('移入回收站'),delete:$t('彻底删除'),rename:$t('重命名')}[dialog]" @close="dialog=''">
    <input v-if="dialog==='rename'" v-model="newName" class="cv-control" maxlength="80" :aria-label="$t('简历名称')" @keyup.enter="act(selected,dialog)"/>
    <p v-else>{{dialog==='trash'
      ? $t(`《${selected.title}》将被移入回收站，分享链接会立即失效。`,`“${selected.title}” will move to trash. Its share link will stop working immediately.`)
      : $t(`《${selected.title}》和所有历史版本将被永久删除，无法恢复。`,`“${selected.title}” and all previous versions will be permanently deleted. This cannot be undone.`)}}</p>
    <p v-if="error" class="cv-error">{{$t(error)}}</p>
    <div class="cv-actions"><button class="cv-btn" @click="dialog=''">{{$t('取消')}}</button><button class="cv-btn hot" :disabled="busy" @click="act(selected,dialog)">{{$t('确认')}}</button></div>
  </Modal>
  <Share v-else-if="dialog==='share'" :row="selected" :cloud="repo.cloud" @changed="load" @close="dialog=''"/>
  <Screening v-if="dialog==='screen'" :report="report" :busy="busy" :close-label="$t('返回列表')"
    @close="dialog='';printDoc=null" @print="exportChecked"/>
  <div v-if="printDoc" class="cv-offscreen"><Paper :doc="printDoc" ref="printer" @error="error=$event"/></div>
</template>
