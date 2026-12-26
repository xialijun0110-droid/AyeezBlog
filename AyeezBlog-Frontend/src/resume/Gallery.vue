<script setup>
import { computed, ref, onMounted, onBeforeUnmount, reactive, shallowRef, toRefs, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { scrollPageToElement } from '@/plugins/smoothScroll'
import Icon from '@/components/ReadingIcon.vue'
import MemberToast from '@/center/MemberToast.vue'
import ResumeCover from './ResumeCover.vue'
import { studio } from '@/studio'
import { portraits } from './portraits'
import { categories, topics, matchesTemplate, catalogQuery, readCatalogQuery } from './catalog'
import { templateDocument } from './templates'
import { resumePage, templatePreview } from './navigation'
import TemplatePreview from './TemplatePreview.vue'
import Paper from './Paper.vue'
const route=useRoute()
const props=defineProps({home:Boolean,favorites:Array,favoriteColors:Object,loading:Boolean,busy:Boolean,checking:Boolean})
const emit=defineEmits(['choose','favorite','optimize'])
const previewing=route.name==='ResumeTemplatePreview'
const samples=shallowRef([]),fetching=ref(true),loadError=ref('')
async function loadTemplates(){
  fetching.value=true
  loadError.value=''
  try {
    const rows=await studio('resume-templates')
    samples.value=rows.map(t=>({...t,doc:templateDocument(t),photo:portraits[t.portrait]}))
  } catch(e) {
    loadError.value=e.message || '模板加载失败'
  } finally {
    fetching.value=false
  }
}
onMounted(loadTemplates)
const counts=computed(()=>Object.fromEntries(categories.map(([name])=>[
  name,samples.value.filter(t=>matchesTemplate(t,name,'')).length
])))
function savedGallery(){
  const saved=history.state?.resumeGallery
  return !previewing && saved?.path===route.fullPath ? saved : null
}
const saved=savedGallery()
const criteria=reactive(readCatalogQuery(saved?.query || route.query))
const {term,category,filters,favoritesOnly,sort}=toRefs(criteria)
const loadingResults=computed(()=>fetching.value || (favoritesOnly.value && props.loading))
defineExpose({loadingResults})
const query=ref(saved?.input ?? term.value),list=ref()
const selection=computed(()=>catalogQuery(criteria))
// 首次加载按帧排版。切换筛选时优先补齐首行，其他卡片仍按可见范围加载。
const interacted=ref(false)
watch(selection,()=>{interacted.value=true},{once:true})
const narrow=matchMedia('(max-width:850px)')
const target=ref(narrow.matches?undefined:'_blank')
function updateTarget(){target.value=narrow.matches?undefined:'_blank'}
narrow.addEventListener('change',updateTarget)
onBeforeUnmount(()=>narrow.removeEventListener('change',updateTarget))
function previewLink(id){
  return templatePreview(id,{...selection.value,from:props.home?'home':undefined})
}

// 预览、直接制作和切换标签都能返回原列表。浏览器回退时当前记录已变更，不能覆盖目标页。
onBeforeRouteLeave((_,from)=>{
  if(previewing || history.state?.current!==from.fullPath) return
  const resumeGallery={path:from.fullPath,query:selection.value,input:query.value}
  history.replaceState({...history.state,resumeGallery},'')
})
// 两个入口复用同一批样张，回退时读取各自的历史记录。
watch(()=>props.home,()=>{
  dismissSearch()
  const restored=savedGallery()
  Object.assign(criteria,readCatalogQuery(restored?.query || route.query))
  query.value=restored?.input ?? term.value
})
const choices=computed(()=>Object.fromEntries(['roles','styles'].map(key=>[
  key,['全部',...new Set(samples.value.flatMap(t=>t[key].split(' ')))]
])))
// 仅本页主动收藏且保存成功时回弹，首屏、跨页同步及取消收藏保持静止。
const liked=ref('')
function toggleFavorite(t){
  liked.value=props.favorites.includes(t.id)?'':t.id
  emit('favorite',t.id,t.doc.layout.color)
}
watch(()=>props.busy,busy=>{
  if(!busy && !props.favorites.includes(liked.value)) liked.value=''
})
const notice=ref(''),submitted=ref(false)
function dismissSearch(){
  notice.value=''
  submitted.value=false
}
function filter(value='',group='热门'){
  dismissSearch()
  query.value=term.value=value.trim()
  category.value=group
}
function search(value){
  filter(value)
  submitted.value=true
}
function reset(){
  filter()
  filters.value={roles:'全部',styles:'全部'}
  favoritesOnly.value=false
}
// 收藏与模板并行加载，从「我的收藏」进入时等配色就绪再初始化预览。
const preview=computed(()=>loadingResults.value?undefined:samples.value.find(t=>t.id===route.params.templateId))
function favoriteColor(id){
  if(favoritesOnly.value) return props.favoriteColors?.[id]
}
const results=computed(()=>{
  // 从收藏进入后即使取消当前模板的收藏，也能继续预览并切换到相邻模板。
  const filtered=samples.value.filter(t=>matchesTemplate(t,category.value,term.value) &&
    (!favoritesOnly.value || props.favorites.includes(t.id) || t===preview.value) &&
    Object.entries(filters.value).every(([key,val])=>val==='全部'||t[key].split(' ').includes(val)))
  if(sort.value==='名称排序') filtered.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))
  return filtered
})
// 筛选和排序只改变结果顺序，复用同一份预览，避免重新排版。
const colored=computed(()=>new Map(samples.value
  .filter(t=>props.favoriteColors?.[t.id] && props.favoriteColors[t.id]!==t.doc.layout.color)
  .map(t=>[t.id,{...t,doc:templateDocument(t,props.favoriteColors[t.id])}])))
const cards=computed(()=>favoritesOnly.value ? results.value.map(t=>colored.value.get(t.id) || t) : results.value)
// 仅反馈主动提交的搜索。列表加载期间修改输入或切换分类会取消上一次提示。
watch([submitted,loadingResults],([pending,loading])=>{
  if(!pending || loading) return
  submitted.value=false
  if(!term.value) notice.value='请输入岗位或模板名称'
  else if(!loadError.value && samples.value.length){
    const count=results.value.length
    notice.value=count ? `搜索成功，找到 ${count} 款模板` : '没有匹配的模板，试试其他关键词'
  }
  if(term.value && list.value && list.value.getBoundingClientRect().bottom>=window.innerHeight)
    scrollPageToElement(list.value)
},{flush:'post'})
</script>
<template>
  <template v-if="home">
    <ResumeCover v-model="query" @update:model-value="dismissSearch" @clear="filter()" @search="search" @optimize="$emit('optimize')"/>
    <MemberToast v-model="notice">
      <template v-if="!term || !results.length" #icon><Icon name="search"/></template>
    </MemberToast>
    <div class="cv-categories" role="group" aria-label="模板分类">
      <button v-for="[name,icon] in categories" :key="name"
        :aria-pressed="category===name && !term" @click="filter('',name)">
        <img :src="'/trail/'+icon+'.png.webp'" alt="" width="68" height="68"/>
        <span><b>{{name}}</b>{{fetching || loadError?'简历模板':counts[name]+' 款模板'}}</span>
      </button>
    </div>
    <div class="cv-popular" ref="list">
      <h2>{{term?'搜索结果':category+'模板'}}</h2>
      <div class="cv-topics cv-choices" role="group" aria-label="热门岗位">
        <button v-for="word in topics" :key="word" :aria-pressed="term===word" @click="filter(word===term?'':word)">{{word}}</button>
      </div>
      <div class="cv-matches">
        <span role="status" aria-atomic="true" :aria-label="term || category">
          <template v-if="!loadingResults && !loadError">{{results.length}} 款模板</template>
        </span>
        <button v-if="term || category!=='热门'" @click="reset">清除筛选<Icon name="close"/></button>
      </div>
      <router-link :to="resumePage('ResumeTemplates',$route)">更多模板<Icon name="right"/></router-link>
    </div>
  </template>
  <template v-else-if="!previewing">
    <div class="cv-hero">
      <label class="cv-control cv-search search-field"><Icon name="search"/><input type="search" v-model="term" placeholder="搜索岗位、模板或风格" aria-label="搜索简历模板" maxlength="60"/></label>
      <button class="cv-link" :class="{chosen:favoritesOnly}" :aria-pressed="favoritesOnly" @click="favoritesOnly=!favoritesOnly"><Icon name="bookmark"/>我的收藏</button></div>
    <div class="cv-picks">
      <div v-for="(label,key) in {roles:'岗位',styles:'风格'}" :key="key">
        <span>{{label}}</span>
        <div class="cv-choices" role="group" :aria-label="label">
          <button v-for="val in choices[key]" :key="val"
            :class="{chosen:filters[key]===val}" :aria-pressed="filters[key]===val" @click="filters[key]=val">{{val}}</button>
        </div>
      </div>
    </div>
    <div class="cv-between cv-section search-filters">
      <h2>{{favoritesOnly?'我的收藏':'精选模板'}}<small v-if="term.trim() && !loadingResults && !loadError" role="status"> · {{results.length}} 款</small></h2>
      <select class="cv-control" v-model="sort" aria-label="模板排序"><option>默认排序</option><option>名称排序</option></select>
    </div>
  </template>
  <TemplatePreview v-if="previewing" :sample="preview" :results="results" :selection="selection" :loading="loadingResults" :error="loadError"
    :favorite-color="favoriteColor(route.params.templateId)"
    :busy="busy" :checking="checking" :favorite-pending="loading" :favorited="favorites.includes(route.params.templateId)"
    @retry="loadTemplates" @choose="(doc,color)=>$emit('choose',doc,preview.id,color)" @favorite="$emit('favorite',preview.id,$event)"/>
  <div v-else-if="loadError" class="cv-empty cv-error" role="alert">{{loadError}}<button @click="loadTemplates">重新加载</button></div>
  <p v-else-if="loadingResults" role="status" class="cv-empty">正在加载模板…</p>
  <p v-else-if="!samples.length" role="status" class="cv-empty">暂无上架的简历模板</p>
  <div class="cv-gallery" v-else-if="results.length">
    <article v-for="(t,index) in cards" :key="t.id">
      <router-link class="cv-sample" :aria-label="'预览'+t.name" :to="previewLink(t.id)" :target="target" rel="noopener">
        <Paper thumb :eager="interacted && index<4" :doc="t.doc" :sample-photo="t.photo"/>
      </router-link>
      <div class="cv-between"><b><router-link :to="previewLink(t.id)" :target="target" rel="noopener">{{t.name}}<span> · {{t.title}}</span></router-link></b>
        <button class="cv-icon" :aria-label="'收藏'+t.name" :aria-pressed="favorites.includes(t.id)" :disabled="busy || checking || loading" @click="toggleFavorite(t)">
          <Icon name="heart" :class="{'cv-liked':liked===t.id}" @animationend.self="liked=''"/>
        </button>
      </div>
      <div class="cv-labels"><span v-for="tag in [...new Set(t.roles.split(' '))].slice(0,3)" :key="tag" :title="tag">{{tag}}</span></div>
      <div class="cv-actions">
        <router-link class="cv-btn cv-preview-link" :to="previewLink(t.id)" :target="target" rel="noopener">
          <span class="cv-hover-hint">点击预览</span>
          <span class="cv-preview-label">预览<span v-if="target" aria-hidden="true"> ↗</span></span>
        </router-link>
        <button class="cv-btn hot" :disabled="busy || checking" @click="$emit('choose',templateDocument(t.doc),t.id,favoriteColor(t.id))">使用模板</button>
      </div>
    </article>
  </div>
  <div v-else class="cv-empty">暂无符合条件的模板<button @click="reset">查看全部</button></div>
</template>
