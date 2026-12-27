<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { t } from '../i18n/index.js'
import Icon from '@/components/ReadingIcon.vue'
import { parseForm, formText, isBlankEntry, newEntry, newSection } from './form'

const props=defineProps({text:String})
const emit=defineEmits(['change'])
const model=ref(parseForm(props.text))
// 新填的电话、邮箱再次解析后可能换行，按字段类型及同类序号定位。
const contacts=computed(()=>{
  const counts=new Map()
  return [...model.value.contacts.flat(),...model.value.additional].map(field=>{
    const n=counts.get(field.label) || 0
    counts.set(field.label,n+1)
    return {field,key:'contact:'+field.label+':'+n}
  })
})
const dragging=ref(null),dropTarget=ref(null),area=ref(),problem=ref('')
const kinds=['教育经历','工作经历','实习经历','项目经历','专业技能','个人简介','自定义模块']
const active=defineModel('section',{type:Number,default:-1})
if(active.value!==null && active.value>=model.value.sections.length) active.value=-1
// 空白新增行不会写入正文。按实际保存的序号定位，条数变化时避免误选另一条经历。
const entryKeys=computed(()=>{
  const rows=model.value.sections[active.value]?.rows || []
  let count=0
  const indices=rows.map(row=>isBlankEntry(row)?null:count++)
  return indices.map((index,j)=>index===null?'draft:'+j:index+':'+count)
})
let published=props.text
watch(()=>props.text,text=>{
  if(published===text) return
  published=text
  model.value=parseForm(text)
  active.value=-1
  problem.value=''
})
function commit(){
  const body=formText(model.value)
  if(body.length>60000){
    problem.value='正文不能超过 60000 字，已撤销本次修改'
    model.value=parseForm(props.text)
    return
  }
  published=body
  problem.value=''
  emit('change',body)
}
function show(index){
  active.value=index
  nextTick(()=>area.value?.querySelector('[data-open="true"]')?.scrollIntoView({block:'nearest'}))
}
function add(name){
  model.value.sections.push(newSection(name))
  commit()
  show(model.value.sections.length-1)
}
function move(from,to){
  const list=model.value.sections
  if(from==null || from===to || !list[from] || !list[to]) return
  list.splice(to,0,list.splice(from,1)[0])
  show(to)
  commit()
}
function endDrag(){
  dragging.value=dropTarget.value=null
}
function drop(index){
  move(dragging.value,index)
  endDrag()
}
function remove(list,index){
  if(!confirm(t('确定移除这部分内容吗？可以通过撤销恢复。'))) return
  list.splice(index,1)
  if(list===model.value.sections) active.value=-1
  commit()
}
</script>
<template>
  <div class="cv-form" ref="area" data-lenis-prevent>
    <p v-if="problem" class="cv-error" role="alert">{{$t(problem)}}</p>
    <div class="cv-form-block" :data-open="active===-1">
      <button class="cv-block-name" :aria-expanded="active===-1" @click="show(active===-1?null:-1)">
        <Icon name="right"/>{{$t('基本信息','Personal details')}}
      </button>
      <div class="cv-fields" v-if="active===-1">
        <label>{{$t('姓名')}}<input data-cv-field="name" class="cv-control" v-model="model.name" @input="commit" :placeholder="$t('你的姓名')"/></label>
        <label v-if="!model.inlineRole">{{$t('求职意向')}}<input data-cv-field="role" class="cv-control" v-model="model.role" @input="commit" :placeholder="$t('目标职位')"/></label>
        <label v-for="{field,key} in contacts" :key="key">{{$t(field.label)}}
          <input :data-cv-field="key" class="cv-control" v-model="field.value" @input="commit"/>
        </label>
        <label class="cv-span">{{$t('补充信息')}}<textarea data-cv-field="intro" class="cv-control" v-model="model.intro.content" @input="commit" rows="3" :placeholder="$t('个人主页、简介等，可分行填写')"/></label>
      </div>
    </div>
    <div class="cv-form-block" v-for="(s,i) in model.sections" :key="i" :data-open="active===i"
      :class="{dragging:dragging===i, 'drop-before':dropTarget===i && dragging>i, 'drop-after':dropTarget===i && dragging<i}"
      @dragover.prevent="dragging!==null && (dropTarget=i)" @dragleave="!$event.currentTarget.contains($event.relatedTarget) && (dropTarget=null)"
      @drop.prevent="drop(i)">
      <div class="cv-actions">
        <button class="cv-block-name" draggable="true" @dragstart="dragging=i;$event.dataTransfer.setData('text/plain',String(i))" @dragend="endDrag"
          :title="$t('拖动调整模块顺序')" :aria-expanded="active===i" @click="show(active===i?null:i)">
          <Icon name="right"/><span>{{s.name || $t('未命名模块')}}</span>
        </button>
        <button class="cv-icon" :disabled="i===0" :aria-label="$t(`上移${s.name}`,`Move ${s.name} up`)" @click="move(i,i-1)">↑</button>
        <button class="cv-icon" :disabled="i===model.sections.length-1" :aria-label="$t(`下移${s.name}`,`Move ${s.name} down`)" @click="move(i,i+1)">↓</button>
        <button class="cv-icon" :aria-label="$t(`移除${s.name}`,`Remove ${s.name}`)" @click="remove(model.sections,i)"><Icon name="trash"/></button>
      </div>
      <div v-if="active===i" class="cv-fields">
        <label class="cv-span">{{$t('模块标题')}}<input data-cv-field="heading" class="cv-control" v-model="s.name" @input="commit"/></label>
        <label v-if="!s.rows.length || s.body.content" class="cv-span">{{$t('内容')}}<textarea data-cv-field="content" class="cv-control" rows="5" v-model="s.body.content" @input="commit" :placeholder="$t('填写内容，支持 Markdown')"/></label>
        <div class="cv-fields cv-entry cv-span" v-for="(row,j) in s.rows" :key="j">
          <label>{{/教育/.test(s.name)?$t('院校与专业'):/项目/.test(s.name)?$t('项目名称'):$t('名称与职位')}}<input :data-cv-field="'title:'+entryKeys[j]" class="cv-control" v-model="row.title.value" @input="commit"/></label>
          <label>{{$t('起止时间')}}<input :data-cv-field="'date:'+entryKeys[j]" class="cv-control" v-model="row.date.value" @input="commit" :placeholder="$t('起止年月')"/></label>
          <label class="cv-span">{{$t('经历描述')}}<textarea :data-cv-field="'body:'+entryKeys[j]" class="cv-control" v-model="row.body.content" @input="commit" rows="5" :placeholder="$t('说明你的职责、做法和成果')"/></label>
          <button class="cv-small" @click="remove(s.rows,j)">{{$t('移除此条')}}</button>
        </div>
        <button class="cv-span cv-add-entry" @click="s.rows.push(newEntry());commit()"><Icon name="plus"/>{{$t('添加一条经历')}}</button>
      </div>
    </div>
    <div class="cv-actions cv-add-section">
      <button v-for="name in kinds" :key="name" @click="add(name)"><Icon name="plus"/>{{name==='个人简介'?$t(name,'Summary'):$t(name)}}</button>
    </div>
  </div>
</template>

<style scoped>
.cv-form {flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 18px 16px}
.cv-form-block {border-bottom:1px solid var(--line)}
.cv-form-block.dragging {background:var(--wash-cv)}
.cv-form-block.drop-before {box-shadow:inset 0 2px var(--active)}
.cv-form-block.drop-after {box-shadow:inset 0 -2px var(--active)}
.cv-form-block>.cv-actions {gap:2px;flex-wrap:nowrap}
.cv-form .cv-block-name {min-width:0;flex:1;font-size:15px;font-weight:600;min-height:50px;text-align:left}
.cv-block-name span {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cv-block-name svg {color:var(--quiet);flex:none}
.cv-block-name[aria-expanded=true] svg {transform:rotate(90deg);color:var(--active)}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) .cv-block-name svg {
    transition:transform .16s var(--motion-out,cubic-bezier(.2,.75,.25,1)),color .16s;
  }
}
.cv-fields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:4px 0 18px}
.cv-fields label {display:grid;gap:5px;color:var(--quiet);font-size:13px;min-width:0}
.cv-fields .cv-control {width:100%;background:var(--paper);white-space:pre-wrap;resize:vertical;line-height:1.55}
.cv-span {grid-column:1/-1}
.cv-entry {border-top:1px solid var(--line);padding:12px 0 0}
.cv-form .cv-small {color:var(--quiet);font-size:12px;justify-self:start}
.cv-add-entry {color:var(--active);font-size:14px;min-height:32px}
.cv-add-section {padding:16px 0;gap:8px}
.cv-add-section button {background:var(--track);padding:8px 10px;border-radius:7px;font-size:13px;gap:5px}
@media (pointer:coarse) {
  .cv-form .cv-actions .cv-icon {min-width:40px;min-height:44px}
  .cv-form :is(.cv-small,.cv-add-entry,.cv-add-section button) {min-height:40px}
}
@media(max-width:970px){.cv-fields {grid-template-columns:minmax(0,1fr)}.cv-form{padding-inline:12px}.cv-fields .cv-control{font-size:16px}}
</style>
