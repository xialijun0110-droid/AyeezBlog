<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/ReadingIcon.vue'
import PageBack from '@/components/PageBack.vue'
import { updatePageSeo } from '@/utils/seo'
import { getLenis } from '@/plugins/smoothScroll'
import { templateColor, templatePreview } from './navigation'
import { templateDocument } from './templates'
import TemplateReader from './TemplateReader.vue'

const props=defineProps({
  sample:Object,results:Array,loading:Boolean,error:String,busy:Boolean,
  favorited:Boolean,favoriteColor:String,favoritePending:Boolean,checking:Boolean,selection:Object,
})
const emit=defineEmits(['retry','favorite','choose'])
const route=useRoute(),router=useRouter()
const pages=ref(0),source=ref(false),copied=ref(false),manualLink=ref('')
const action=ref(''),copying=ref(false),linkInput=ref()
const doc=ref()
const presets=[
  ['黑色','#171717'],['晴空蓝','#2778cd'],['灰色','#777777'],['砖红','#bd3c35'],
  ['赭石','#c36b25'],['珊瑚橙','#ee704b'],['橙黄','#f79d27'],['鸢尾紫','#9751b9'],
  ['青松绿','#138268'],['蓝灰','#51586a'],['珊瑚粉','#dc7c67'],['湖蓝','#278dc1'],
  ['深灰','#333333'],['青灰','#4f7280'],['经典蓝','#215796'],['钢蓝','#588fb5'],['沙金','#bd995e'],
]
const palette=computed(()=>{
  const original=props.sample.layout.color.toLowerCase()
  return [['模板原色',original],...presets.filter(([,color])=>color!==original).slice(0,16)]
})
const custom=computed(()=>!palette.value.some(([,color])=>color===doc.value.layout.color))
const index=computed(()=>props.results.findIndex(t=>t.id===props.sample?.id))
const fromHome=route.query.from==='home'
const list=computed(()=>({name:fromHome?'ResumeHome':'ResumeTemplates',query:props.selection}))

watch([()=>props.sample,()=>route.query.color],([sample,color])=>{
  // 收藏色只在打开时读取，取消收藏或其他标签页更新时保留当前预览。
  doc.value=sample ? templateDocument(sample,templateColor(color) || props.favoriteColor) : null
  pages.value=0
  action.value=''
  source.value=false
  if(sample) updatePageSeo({
    title:sample.name+' · '+sample.title,siteName:route.meta.siteName,canonicalPath:route.path,robots:route.meta.robots,
  })
},{immediate:true})

// 父组件负责创建和收藏。只在请求期间显示对应按钮的等待状态，收藏结果沿用实际回传值。
watch(()=>props.busy,busy=>{if(!busy) action.value=''})
function choose(){
  action.value='create'
  const color=doc.value.layout.color
  emit('choose',doc.value,color===props.sample.layout.color.toLowerCase()?undefined:color)
}
function favorite(){
  action.value='favorite'
  emit('favorite',doc.value.layout.color)
}
function step(delta){
  const next=props.results[index.value+delta]
  if(!next) return
  // 替换当前预览记录，手机返回一次即可回到进入预览时的列表。
  router.replace(templatePreview(next.id,{...props.selection,from:fromHome?'home':undefined}))
}
function toggleSource(){
  source.value=!source.value
  const lenis=getLenis()
  if(lenis) lenis.scrollTo(0,{immediate:true})
  else window.scrollTo(0,0)
}
function resetShare(){
  manualLink.value=''
  copied.value=false
}
watch([doc,()=>doc.value?.layout.color],resetShare)
watch(copied,(value,_,onCleanup)=>{
  if(!value) return
  const timer=setTimeout(()=>{copied.value=false},2400)
  onCleanup(()=>clearTimeout(timer))
})
watch(manualLink,value=>{
  if(!value) return
  linkInput.value?.focus({preventScroll:true})
  linkInput.value?.select()
},{flush:'post'})
async function share(){
  if(copying.value) return
  const sample=props.sample
  const color=doc.value.layout.color
  const preview=templatePreview(sample.id,{color:color.slice(1)})
  const url=new URL(router.resolve(preview).href,location.origin).href
  // 剪贴板请求返回前可能已换色或切换模板，避免显示旧链接。
  const current=()=>props.sample===sample && doc.value?.layout.color===color
  resetShare()
  copying.value=true
  try {
    await navigator.clipboard.writeText(url)
    if(current()) copied.value=true
  } catch {
    if(current()) manualLink.value=url
  } finally {copying.value=false}
}
</script>

<template>
  <nav class="preview-nav cv-between" :aria-label="$t('模板预览导航')">
    <PageBack :fallback="list" :fallback-label="fromHome?$t('简历制作','Builder'):$t('模板广场')"/>
    <div v-if="index>=0 && results.length>1" class="steps">
      <button :disabled="index===0 || busy" @click="step(-1)"><Icon name="left"/>{{$t('上一款')}}</button>
      <span aria-live="polite">{{index+1}} / {{results.length}}</span>
      <button :disabled="index===results.length-1 || busy" @click="step(1)">{{$t('下一款')}}<Icon name="right"/></button>
    </div>
  </nav>
  <p v-if="loading" class="cv-empty cv-pending" role="status">{{$t('正在加载模板…')}}</p>
  <div v-else-if="error" class="cv-empty cv-error" role="alert">{{$t(error)}}<button @click="$emit('retry')">{{$t('重新加载')}}</button></div>
  <div v-else-if="!sample" class="cv-empty" role="status">
    {{$t('模板不存在或已下架')}}<router-link :to="{name:'ResumeTemplates'}">{{$t('查看其他模板')}}</router-link>
  </div>
  <div v-else class="preview-layout" :class="{'has-link':manualLink}">
    <TemplateReader :key="sample.id" :doc="doc" :sample-photo="sample.photo" :source="source" @pages="pages=$event"/>
    <aside class="preview-info" :aria-label="$t('模板详情')">
      <div class="heading">
        <h1>{{sample.name}}</h1>
        <p>{{sample.title}}</p>
      </div>
      <div class="cv-labels">
        <span v-for="role in [...new Set(sample.roles.split(' '))]" :key="role" :title="$t(role)">{{$t(role)}}</span>
      </div>
      <dl>
        <div><dt>{{$t('模板风格')}}</dt><dd>{{sample.styles.split(' ').map(style=>$t(style)).join(' · ')}}</dd></div>
        <div v-if="pages"><dt>{{$t('简历页数')}}</dt><dd>{{pages}} {{$t('页',pages===1?'page':'pages')}}</dd></div>
        <div><dt>{{$t('纸张规格')}}</dt><dd>A4</dd></div>
      </dl>
      <div class="color-picker" role="group" :aria-label="$t('选择颜色')">
        <span>{{$t('选择颜色')}}<code>{{doc.layout.color}}</code></span>
        <div class="palette">
          <button v-for="[name,color] in palette" :key="color" type="button" :title="$t(name)" :aria-label="$t(name)"
            :style="{backgroundColor:color}" :aria-pressed="doc.layout.color===color" @click="doc.layout.color=color"></button>
          <label :title="$t('自定义颜色')" :class="{selected:custom}" :style="custom?{background:doc.layout.color}:null">
            <input type="color" :aria-label="$t('自定义颜色')" v-model="doc.layout.color"/>
          </label>
        </div>
      </div>
      <div class="primary-actions">
        <button class="cv-btn hot" :disabled="busy || checking" :aria-busy="busy && action==='create'" @click="choose">
          <span v-if="busy && action==='create'" class="motion-busy" aria-hidden="true"></span>
          {{busy && action==='create'?$t('创建中…'):$t('使用模板')}}
        </button>
        <button class="cv-btn favorite" :aria-pressed="favorited" :aria-busy="busy && action==='favorite'" :disabled="busy || checking || favoritePending" @click="favorite">
          <span v-if="busy && action==='favorite'" class="motion-busy" aria-hidden="true"></span>
          <Icon v-else name="heart"/>{{favorited?$t('已收藏'):$t('收藏','Save')}}
        </button>
        <button class="cv-btn share" :title="$t('复制模板链接')" :disabled="copying" :aria-busy="copying" @click="share">
          <span v-if="copying" class="motion-busy" aria-hidden="true"></span>
          <Icon v-else :name="copied?'check':'share'" :class="{copied}"/><span aria-live="polite">{{copied?$t('已复制'):$t('分享链接','Share')}}</span>
        </button>
      </div>
      <div v-if="manualLink" class="manual-link" @keydown.esc="manualLink=''">
        <label>{{$t('请手动复制模板链接')}}
          <input ref="linkInput" class="cv-control" readonly :value="manualLink" @focus="$event.target.select()"/>
        </label>
        <button class="cv-icon" :aria-label="$t('关闭分享链接')" @click="manualLink=''"><Icon name="close"/></button>
      </div>
      <button class="source" :aria-pressed="source" @click="toggleSource">
        <Icon :name="source?'file':'code'"/>{{source?$t('查看预览'):$t('查看 Markdown 源码')}}
      </button>
      <div v-show="!source" id="template-zoom"></div>
      <small v-if="sample.photo">{{$t('示例头像仅供预览，使用模板后可上传自己的照片。')}}</small>
    </aside>
  </div>
</template>

<style scoped>
.preview-nav,.steps {display:flex;align-items:center}
.preview-nav {min-height:60px;gap:8px;border-bottom:1px solid var(--line);margin-bottom:26px;font-size:14px}
.preview-nav button {min-height:44px;gap:5px;font-size:inherit;font-weight:500}
.preview-nav button:first-child {margin-left:-4px}
.steps {gap:18px}
.steps span {color:var(--quiet);font-variant-numeric:tabular-nums}
.preview-layout {
  display:grid;grid-template-columns:minmax(0,1fr) clamp(280px,26vw,340px);
  gap:clamp(28px,4vw,60px);align-items:start;
}
.preview-info {position:sticky;top:90px;min-width:0;padding:12px 0;color:var(--ink)}
.heading h1 {font-size:clamp(26px,2.25vw,32px);font-weight:700;letter-spacing:-.025em}
.heading p {margin-top:6px;font-size:16px}
.preview-info .cv-labels {margin-top:16px}
.preview-info dl {margin:24px 0;padding:20px 0;border-block:1px solid var(--line);display:grid;gap:14px;font-size:14px}
.preview-info dl div {display:flex;justify-content:space-between;gap:18px}
.preview-info dt {color:var(--quiet);flex:none}
.preview-info dd {margin:0;text-align:right;font-weight:500}
.color-picker {grid-column:1/-1;display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:22px;color:var(--quiet);font-size:14px}
.color-picker span {flex:none}
.color-picker code {display:block;font:12px/1.6 var(--mono);color:var(--ink);text-transform:uppercase}
.palette {display:grid;grid-template-columns:repeat(9,minmax(0,1fr));flex:1;max-width:270px;gap:8px 7px}
.palette :is(button,label) {position:relative;aspect-ratio:1;border-radius:4px;cursor:pointer;box-shadow:inset 0 0 0 1px #80808024;touch-action:manipulation}
.palette :is(button,label)::before {content:'';position:absolute;inset:-3px}
.palette label {background:linear-gradient(135deg,#f35,#fb3,#6d6,#39f,#a4d)}
.palette input {position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.palette :is([aria-pressed=true],.selected) {outline:2px solid var(--ink);outline-offset:2px}
.palette :is([aria-pressed=true],.selected)::after {
  content:'';position:absolute;left:38%;top:20%;width:26%;height:50%;border:solid white;border-width:0 2px 2px 0;
  transform:rotate(45deg);filter:drop-shadow(0 1px 1px #0009);pointer-events:none;
}
.palette button:focus-visible,.palette label:has(:focus-visible) {outline:2px solid var(--active);outline-offset:2px}
.primary-actions {display:grid;grid-template-columns:1fr 1fr;gap:12px}
.primary-actions .cv-btn {min-height:44px;padding:0 8px;gap:7px;border-radius:10px}
.primary-actions .hot {grid-column:1/-1;font-size:16px;min-height:48px}
.favorite[aria-pressed=true] svg {color:var(--active);fill:currentColor}
.share .copied {color:var(--mint)}
.preview-info .source {min-height:44px;justify-content:center;margin:10px auto 0;color:var(--quiet);font-size:14px}
#template-zoom {grid-column:1/-1;margin-top:8px}
.preview-info small,.manual-link {display:block;margin-top:12px;color:var(--quiet);font-size:13px;line-height:1.7}
.manual-link {display:flex;align-items:end;gap:8px}
.manual-link label {min-width:0;flex:1}
.manual-link input {width:100%;margin-top:5px}
.manual-link .cv-icon {min-height:40px}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) {
    & .palette :is(button,label) {transition:scale .15s var(--motion-out,cubic-bezier(.2,.75,.25,1))}
    & .palette :is([aria-pressed=true],.selected)::after,& .share .copied,& .favorite[aria-pressed=true] svg {
      animation:cv-confirm .22s var(--motion-pop,cubic-bezier(.2,.9,.3,1.25));
    }
    @media (hover:hover) and (pointer:fine) {
      & .palette :is(button,label):hover {scale:1.1}
    }
  }
}
@keyframes cv-confirm {from {opacity:.4;scale:.7}}
@media (min-width:851px) and (max-height:760px) {
  .preview-info dl {margin-block:16px;padding-block:14px;gap:10px}
  .color-picker {margin-bottom:16px}
}
@media (max-height:600px) {
  .preview-info {position:static}
}
@media (max-width:850px) {
  .preview-nav {min-height:50px;margin-bottom:14px;font-size:13px}
  .steps {gap:10px}
  .preview-layout {
    --action-height:calc(65px + env(safe-area-inset-bottom));
    --preview-bottom:var(--action-height);
    grid-template-columns:minmax(0,1fr);gap:12px;padding-bottom:var(--preview-bottom);
  }
  .preview-info {position:static;grid-row:1;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:0}
  .heading h1 {font-size:22px}
  .heading p {font-size:14px;margin-top:2px}
  .cv-labels,.preview-info dl,.preview-info small,.manual-link {grid-column:1/-1;margin:0}
  .preview-info .cv-labels {margin:0}
  .preview-info dl {display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;padding:0;border:0;color:var(--quiet)}
  .preview-info dl dt {display:none}
  .preview-info dd {text-align:left}
  .color-picker {justify-content:flex-start;margin:4px 0}
  .preview-info .source {grid-area:1/2;margin:0;gap:4px;font-size:12px}
  .primary-actions {
    position:fixed;bottom:0;inset-inline:0;z-index:10;background:var(--panel);border-top:1px solid var(--line);
    grid-template-columns:auto auto minmax(0,1fr);gap:8px;padding:10px var(--page-gutter) calc(10px + env(safe-area-inset-bottom));
  }
  .primary-actions .cv-btn {min-height:44px;gap:4px}
  .primary-actions .hot {grid-area:1/3;font-size:15px}
  .has-link {--preview-bottom:calc(var(--action-height) + 90px)}
  .manual-link {position:fixed;inset-inline:0;bottom:var(--action-height);z-index:11;background:var(--panel);padding:10px var(--page-gutter)}
}
@media (max-width:420px) {
  .primary-actions :is(.favorite,.share) {flex-direction:column;gap:1px;font-size:12px;min-width:64px;line-height:1.25}
  .primary-actions svg {font-size:15px}
}
</style>
