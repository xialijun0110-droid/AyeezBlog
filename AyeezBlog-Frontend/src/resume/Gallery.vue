<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, reactive, shallowRef, toRefs, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { scrollPageToElement } from '@/plugins/smoothScroll'
import Icon from '@/components/ReadingIcon.vue'
import MemberToast from '@/center/MemberToast.vue'
import ResumeCover from './ResumeCover.vue'
import { t as translate } from '../i18n/index.js'
import { studio } from '@/studio'
import { portraits } from './portraits'
import { categories, topics, matchesTemplate, catalogQuery, readCatalogQuery } from './catalog'
import { templateDocument, type ResumeDocument, type ResumeTemplate } from './templates'
import { resumePage, templatePreview } from './navigation'
import TemplatePreview from './TemplatePreview.vue'
import Paper from './Paper.vue'

interface Sample extends ResumeTemplate {
  doc: ResumeDocument
  photo: string
}

const route=useRoute()
const props=defineProps<{
  home?: boolean
  favorites: string[]
  favoriteColors?: Record<string, string>
  loading?: boolean
  busy?: boolean
  checking?: boolean
}>()
const emit=defineEmits<{
  choose: [doc: ResumeDocument, id: string, color?: string]
  favorite: [id: string, color: string]
  optimize: []
}>()
const previewing=route.name==='ResumeTemplatePreview'
const samples=shallowRef<Sample[]>([]),fetching=ref(true),loadError=ref('')
async function loadTemplates(){
  fetching.value=true
  loadError.value=''
  try {
    const rows: ResumeTemplate[]=await studio('resume-templates')
    samples.value=rows.map(t=>({...t,doc:templateDocument(t),photo:portraits[t.portrait]}))
  } catch(e) {
    loadError.value=(e instanceof Error && e.message) || '模板加载失败'
  } finally {
    fetching.value=false
  }
}
onMounted(loadTemplates)
const counts=computed(()=>Object.fromEntries(categories.map(([name])=>[
  name,samples.value.filter(t=>matchesTemplate(t,name,'')).length
])))
function savedGallery(): { query: Record<string, unknown>, input: string, preset?: boolean } | null {
  const saved=history.state?.resumeGallery
  return !previewing && saved?.path===route.fullPath ? saved : null
}
const saved=savedGallery()
const criteria=reactive(readCatalogQuery(saved?.query || route.query))
const {term,category,filters,favoritesOnly,sort}=toRefs(criteria)
const loadingResults=computed(()=>fetching.value || (favoritesOnly.value && props.loading))
defineExpose({loadingResults})
const query=ref(saved?.input ?? term.value),list=ref<HTMLElement>()
// 仅翻译点选的热门岗位，搜索和回退保留原筛选值，手输内容不随界面语言变化。
const preset=ref(saved?.preset ?? false)
const searchInput=computed({
  get:()=>preset.value?translate(query.value):query.value,
  set:(value:string)=>{preset.value=false;query.value=value}
})
const selection=computed(()=>catalogQuery(criteria))
// 首次加载按帧排版。切换筛选时优先补齐首行，其他卡片仍按可见范围加载。
const interacted=ref(false)
watch(selection,()=>{interacted.value=true},{once:true})
const narrow=matchMedia('(max-width:850px)')
const target=ref(narrow.matches?undefined:'_blank')
function updateTarget(){target.value=narrow.matches?undefined:'_blank'}
narrow.addEventListener('change',updateTarget)
onBeforeUnmount(()=>narrow.removeEventListener('change',updateTarget))
function previewLink(id: string){
  return templatePreview(id,{...selection.value,from:props.home?'home':undefined})
}

// 预览、直接制作和切换标签都能返回原列表。浏览器回退时当前记录已变更，不能覆盖目标页。
onBeforeRouteLeave((_,from)=>{
  if(previewing || history.state?.current!==from.fullPath) return
  const resumeGallery={path:from.fullPath,query:selection.value,input:query.value,preset:preset.value}
  history.replaceState({...history.state,resumeGallery},'')
})
// 两个入口复用同一批样张，回退时读取各自的历史记录。
watch(()=>props.home,()=>{
  dismissSearch()
  const restored=savedGallery()
  Object.assign(criteria,readCatalogQuery(restored?.query || route.query))
  query.value=restored?.input ?? term.value
  preset.value=restored?.preset ?? false
})
const filterKeys=['roles','styles'] as const
const choices=computed(()=>Object.fromEntries(filterKeys.map(key=>[
  key,['全部',...new Set(samples.value.flatMap(t=>t[key].split(' ')))]
])))
// 仅本页主动收藏且保存成功时回弹，首屏、跨页同步及取消收藏保持静止。
const liked=ref('')
function toggleFavorite(t: Sample){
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
function filter(value='',group='热门',fromTopic=false){
  dismissSearch()
  preset.value=fromTopic
  query.value=term.value=value.trim()
  category.value=group
}
function search(){
  filter(query.value,'热门',preset.value)
  submitted.value=true
}
function reset(){
  filter()
  filters.value={roles:'全部',styles:'全部'}
  favoritesOnly.value=false
}
// 收藏与模板并行加载，从「我的收藏」进入时等配色就绪再初始化预览。
const templateId=computed(()=>typeof route.params.templateId==='string'?route.params.templateId:'')
const preview=computed(()=>loadingResults.value?undefined:samples.value.find(t=>t.id===templateId.value))
function favoriteColor(id: string){
  if(favoritesOnly.value) return props.favoriteColors?.[id]
}
const results=computed(()=>{
  // 从收藏进入后即使取消当前模板的收藏，也能继续预览并切换到相邻模板。
  const filtered=samples.value.filter(t=>matchesTemplate(t,category.value,term.value) &&
    (!favoritesOnly.value || props.favorites.includes(t.id) || t===preview.value) &&
    filterKeys.every(key=>filters.value[key]==='全部'||t[key].split(' ').includes(filters.value[key])))
  if(sort.value==='名称排序') filtered.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))
  return filtered
})
// 筛选和排序只改变结果顺序，复用同一份预览，避免重新排版。
const colored=computed(()=>new Map(samples.value
  .filter(t=>props.favoriteColors?.[t.id] && props.favoriteColors[t.id]!==t.doc.layout.color)
  .map(t=>[t.id,{...t,doc:templateDocument(t,props.favoriteColors?.[t.id])}])))
const cards=computed(()=>favoritesOnly.value ? results.value.map(t=>colored.value.get(t.id) || t) : results.value)
// 仅反馈主动提交的搜索。列表加载期间修改输入或切换分类会取消上一次提示。
watch([submitted,loadingResults],([pending,loading])=>{
  if(!pending || loading) return
  submitted.value=false
  if(!term.value) notice.value=translate('请输入岗位或模板名称','Enter a role or template name')
  else if(!loadError.value && samples.value.length){
    const count=results.value.length
    notice.value=count
      ? translate(`搜索成功，找到 ${count} 款模板`,`Found ${count} ${count===1?'template':'templates'}`)
      : translate('没有匹配的模板，试试其他关键词','No matches. Try different keywords.')
  }
  if(term.value && list.value && list.value.getBoundingClientRect().bottom>=window.innerHeight)
    scrollPageToElement(list.value)
},{flush:'post'})
</script>
<template>
  <template v-if="home">
    <ResumeCover v-model="searchInput" @update:model-value="dismissSearch" @clear="filter()" @search="search" @optimize="$emit('optimize')"/>
    <MemberToast v-model="notice">
      <template v-if="!term || !results.length" #icon><Icon name="search"/></template>
    </MemberToast>
    <div class="cv-categories" role="group" :aria-label="$t('模板分类')">
      <button v-for="[name,icon] in categories" :key="name"
        :aria-pressed="category===name && !term" @click="filter('',name)">
        <img :src="'/trail/'+icon+'.png.webp'" alt="" width="68" height="68"/>
        <span><b>{{$t(name)}}</b>{{fetching || loadError?$t('简历模板'):counts[name]+$t(' 款模板',counts[name]===1?' template':' templates')}}</span>
      </button>
    </div>
    <div class="cv-popular" ref="list">
      <h2>{{term?$t('搜索结果'):$t(category)+$t('模板',' templates')}}</h2>
      <div class="cv-topics cv-choices" role="group" :aria-label="$t('热门岗位')">
        <button v-for="word in topics" :key="word" :aria-pressed="term===word" @click="filter(word===term?'':word,'热门',word!==term)">{{$t(word)}}</button>
      </div>
      <div class="cv-matches">
        <span role="status" aria-atomic="true" :aria-label="(preset?$t(term):term) || $t(category)">
          <template v-if="!loadingResults && !loadError">{{results.length}} {{$t('款模板',results.length===1?'template':'templates')}}</template>
        </span>
        <button v-if="term || category!=='热门'" @click="reset">{{$t('清除筛选')}}<Icon name="close"/></button>
      </div>
      <router-link :to="resumePage('ResumeTemplates',$route)">{{$t('更多模板')}}<Icon name="right"/></router-link>
    </div>
  </template>
  <template v-else-if="!previewing">
    <div class="cv-hero">
      <label class="cv-control cv-search search-field"><Icon name="search"/><input type="search" v-model="term" :placeholder="$t('搜索岗位、模板或风格')" :aria-label="$t('搜索简历模板')" maxlength="60"/></label>
      <button class="cv-link" :class="{chosen:favoritesOnly}" :aria-pressed="favoritesOnly" @click="favoritesOnly=!favoritesOnly"><Icon name="bookmark"/>{{$t('我的收藏')}}</button></div>
    <div class="cv-picks">
      <div v-for="(label,key) in {roles:'岗位',styles:'风格'}" :key="key">
        <span>{{$t(label)}}</span>
        <div class="cv-choices" role="group" :aria-label="$t(label)">
          <button v-for="val in choices[key]" :key="val"
            :class="{chosen:filters[key]===val}" :aria-pressed="filters[key]===val" @click="filters[key]=val">{{$t(val)}}</button>
        </div>
      </div>
    </div>
    <div class="cv-between cv-section search-filters">
      <h2>{{favoritesOnly?$t('我的收藏'):$t('精选模板')}}<small v-if="term.trim() && !loadingResults && !loadError" role="status"> · {{results.length}} {{$t('款',results.length===1?'template':'templates')}}</small></h2>
      <select class="cv-control" v-model="sort" :aria-label="$t('模板排序')"><option value="默认排序">{{$t('默认排序')}}</option><option value="名称排序">{{$t('名称排序')}}</option></select>
    </div>
  </template>
  <TemplatePreview v-if="previewing" :sample="preview" :results="results" :selection="selection" :loading="loadingResults" :error="loadError"
    :favorite-color="favoriteColor(templateId)"
    :busy="busy" :checking="checking" :favorite-pending="loading" :favorited="favorites.includes(templateId)"
    @retry="loadTemplates" @choose="(doc,color)=>preview && $emit('choose',doc,preview.id,color)" @favorite="preview && $emit('favorite',preview.id,$event)"/>
  <div v-else-if="loadError" class="cv-empty cv-error" role="alert">{{$t(loadError)}}<button @click="loadTemplates">{{$t('重新加载')}}</button></div>
  <p v-else-if="loadingResults" role="status" class="cv-empty">{{$t('正在加载模板…')}}</p>
  <p v-else-if="!samples.length" role="status" class="cv-empty">{{$t('暂无上架的简历模板')}}</p>
  <div class="cv-gallery" v-else-if="results.length">
    <article v-for="(t,index) in cards" :key="t.id">
      <router-link class="cv-sample" :aria-label="$t('预览','Preview ')+t.name" :to="previewLink(t.id)" :target="target" rel="noopener">
        <Paper thumb :eager="interacted && index<4" :doc="t.doc" :sample-photo="t.photo"/>
      </router-link>
      <div class="cv-between"><b><router-link :to="previewLink(t.id)" :target="target" rel="noopener">{{t.name}}<span> · {{t.title}}</span></router-link></b>
        <button class="cv-icon" :aria-label="$t('收藏','Save ')+t.name" :aria-pressed="favorites.includes(t.id)" :disabled="busy || checking || loading" @click="toggleFavorite(t)">
          <Icon name="heart" :class="{'cv-liked':liked===t.id}" @animationend.self="liked=''"/>
        </button>
      </div>
      <div class="cv-labels"><span v-for="tag in [...new Set(t.roles.split(' '))].slice(0,3)" :key="tag" :title="$t(tag)">{{$t(tag)}}</span></div>
      <div class="cv-actions">
        <router-link class="cv-btn cv-preview-link" :to="previewLink(t.id)" :target="target" rel="noopener">
          <span class="cv-hover-hint">{{$t('点击预览')}}</span>
          <span class="cv-preview-label">{{$t('预览')}}<span v-if="target" aria-hidden="true"> ↗</span></span>
        </router-link>
        <button class="cv-btn hot" :disabled="busy || checking" @click="$emit('choose',templateDocument(t.doc),t.id,favoriteColor(t.id))">{{$t('使用模板')}}</button>
      </div>
    </article>
  </div>
  <div v-else class="cv-empty">{{$t('暂无符合条件的模板')}}<button @click="reset">{{$t('查看全部')}}</button></div>
</template>
