<script setup>
import { ref, computed, watch } from 'vue'
import { sectionEnabled, site, studio } from '@/studio'
import { remote } from './storage'
import Modal from './Modal.vue'
import Icon from '@/components/ReadingIcon.vue'

defineProps({busy:Boolean,error:String})
defineEmits(['close','insert'])
const source=ref('site'),selected=ref(''),loading=ref(false),generating=ref(false)
const name=ref(''),summary=ref(''),stack=ref(''),work=ref(''),draft=ref('')
const catalog=ref(),failure=ref('')
const cards=computed(()=>site.showcase.cards.filter(c=>c.visible))
const github=site.github && sectionEnabled('github')
const projects=computed(()=>source.value==='site'?cards.value:catalog.value?.projects||[])
const materials=computed(()=>[name.value.trim(),summary.value.trim(),stack.value.trim()?'技术栈 · '+stack.value.trim():''].filter(Boolean).join('\n'))
const valid=computed(()=>name.value.trim() && work.value.trim() && materials.value.length<=4000)
watch([work,name,summary,stack],()=>{draft.value=''})
function fill(){
  const project=projects.value[selected.value]
  name.value=project?.name||''
  summary.value=project?.description||''
  stack.value=(project?.techStack||[project?.language,...(project?.topics||[])]).filter(Boolean).join('、')
  work.value=draft.value=failure.value=''
}
async function choose(type){
  if(source.value===type || loading.value) return
  source.value=type
  selected.value=''
  fill()
  if(type==='github' && !catalog.value) await load()
}
async function load(){
  loading.value=true
  failure.value=''
  try{catalog.value=await studio('projects')}
  catch(e){failure.value=e.message}
  finally{loading.value=false}
}
async function generate(){
  failure.value=''
  generating.value=true
  try{
    const data=await remote('/ai',{action:'project',text:materials.value,contribution:work.value.trim(),confirm:'1'})
    if(!data.answer?.trim()) throw Error('没有生成内容，请重试')
    draft.value=data.answer.trim()
  }catch(e){failure.value=e.message}
  finally{generating.value=false}
}
function manual(){
  draft.value='### '+materials.value.split('\n').join('\n\n')+'\n\n'+work.value.trim()
  failure.value=''
}
</script>

<template>
  <Modal :title="$t('添加项目经历')" wide @close="!busy && $emit('close')">
    <fieldset :disabled="busy || generating || loading">
      <div class="cv-mode">
        <button :aria-pressed="source==='site'" @click="choose('site')">{{$t('站内项目')}}</button>
        <button v-if="github" :aria-pressed="source==='github'" @click="choose('github')">{{$t('GitHub 公开仓库')}}</button>
        <button :aria-pressed="source==='manual'" @click="choose('manual')">{{$t('手动填写')}}</button>
      </div>
      <template v-if="source!=='manual'">
        <p v-if="loading" role="status">{{$t('正在读取公开仓库…')}}</p>
        <select v-else-if="projects.length" class="cv-control" :aria-label="$t('选择公开项目')" v-model="selected" @change="fill">
          <option value="" disabled>{{source==='site'?$t('选择站内公开项目'):$t(`选择 @${site.github} 的公开仓库`,`Public repos by @${site.github}`)}}</option>
          <option v-for="(item,i) in projects" :key="i" :value="i">{{item.name}}</option>
        </select>
        <button v-else-if="failure" @click="load">{{$t('重新加载')}}</button>
        <p v-else>{{$t('暂无公开项目，可以手动填写自己的经历。')}}</p>
        <p v-if="source==='github' && catalog?.stale">{{$t('GitHub 暂时不可用，当前显示上次同步的公开仓库。')}}</p>
      </template>
      <template v-if="source==='manual' || selected!==''">
        <div class="cv-project-line">
          <label>{{$t('项目名称')}}<input v-model="name" class="cv-control" maxlength="160"/></label>
          <label>{{$t('技术栈')}}<input v-model="stack" class="cv-control" maxlength="600"/></label>
        </div>
        <label>{{$t('项目介绍','Project overview')}}<textarea v-model="summary" class="cv-control" rows="2" maxlength="3000"/></label>
        <label>{{$t('我的贡献 · 必填')}}<textarea v-model="work" class="cv-control" rows="3" maxlength="2000" :placeholder="$t('只填写自己实际参与的工作、解决的问题和可验证的成果')"/></label>
        <p v-if="site.publicAi">{{$t('确认生成时，仅将上方项目资料和你的贡献发给模型。请勿填写机密信息。')}}</p>
        <p v-else>{{$t('站点未开启 AI，可直接整理为 Markdown 后插入。')}}</p>
        <div class="cv-actions">
          <button class="cv-btn" :disabled="!valid" @click="manual">{{$t('直接整理')}}</button>
          <button v-if="site.publicAi" class="cv-btn" :class="{hot:!draft}" :disabled="!valid" @click="generate">
            <Icon name="magic"/>{{generating?$t('生成中…'):$t('确认发送并生成')}}
          </button>
        </div>
      </template>
    </fieldset>
    <p v-if="failure || error" class="cv-error" role="alert">{{$t(failure || error)}}</p>
    <template v-if="draft">
      <label>{{$t('核对项目经历')}}<textarea class="cv-control" v-model="draft" :disabled="busy || generating" rows="7"/></label>
      <div class="cv-actions">
        <button class="cv-btn hot" :disabled="busy || generating || !draft.trim()" @click="$emit('insert',draft)">{{$t('插入项目经历')}}</button>
      </div>
    </template>
  </Modal>
</template>
<style scoped>
fieldset {border:0;padding:0;margin:0;min-width:0;display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
select {min-width:0;max-width:100%;text-overflow:ellipsis}
label {display:grid;min-width:0;gap:6px;font-size:14px}
p {font-size:13px;color:var(--quiet);line-height:1.6}
.cv-mode {width:fit-content;max-width:100%;flex-wrap:wrap}
.cv-mode button {min-height:34px}
.cv-project-line {display:grid;grid-template-columns:1fr 1.2fr;gap:16px}
.cv-actions {justify-content:flex-end}
@media(max-width:650px){.cv-project-line{grid-template-columns:minmax(0,1fr)}.cv-mode button{padding-inline:7px;font-size:12px}}
</style>
