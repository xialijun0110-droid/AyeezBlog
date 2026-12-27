<script setup>
import { ref, computed } from 'vue'
import Modal from './Modal.vue'
import { remote } from './storage'
import { compareLines, mergeChanges } from './suggestions'
import { site } from '@/studio'
const props=defineProps({text:String,draft:Boolean,selected:Boolean,signed:Boolean})
defineEmits(['close','apply'])
const text=ref(props.text)
const tasks={polish:'润色',shorten:'精简',translate:'英文翻译',review:'简历诊断',match:'岗位匹配',interview:'面试追问'}
const action=ref('polish'),job=ref(''),answer=ref(''),error=ref(''),busy=ref(false)
const editable=computed(()=>['polish','shorten','translate'].includes(action.value))
const chunks=ref([])
const changes=computed(()=>chunks.value.filter(c=>c.changed))
const accepted=computed(()=>changes.value.filter(c=>c.accept).length)
const edited=ref(null)
const merged=computed(()=>edited.value??mergeChanges(chunks.value))
function setAll(value){
  for(const row of changes.value) row.accept=value
}
async function send(){
  busy.value=true
  answer.value=error.value=''
  try{
    const result=await remote('/ai',{action:action.value,text:text.value,job:action.value==='match'?job.value:'',confirm:'1'})
    if(!result.answer?.trim()) throw new Error('模型没有返回内容，请重试')
    answer.value=result.answer
    edited.value=null
    if(editable.value){
      // 保留所选片段两端的空白，防止替换时粘连相邻段落。
      const revised=text.value.match(/^\s*/)[0]+result.answer.trim()+text.value.match(/\s*$/)[0]
      chunks.value=compareLines(text.value,revised)
    }
  }catch(e){error.value=e.message}
  finally{busy.value=false}
}
</script>
<template>
  <Modal :title="$t('AI 优化')" :wide="signed && !!site.publicAi" @close="$emit('close')">
    <template v-if="!signed"><p>{{$t('登录后可使用 AI 优化。')}}</p><router-link to="/account" class="cv-btn hot">{{$t('前往登录')}}</router-link></template>
    <p v-else-if="!site.publicAi">{{$t('站点暂未开启 AI 服务，简历内容未发送。')}}</p>
    <template v-else>
      <div class="cv-actions cv-tasks" role="group" :aria-label="$t('优化方式')">
        <button v-for="(name,key) in tasks" class="cv-btn" :key="key" :class="{hot:key===action}" :aria-pressed="key===action"
          :disabled="busy" @click="action=key;answer=error=''">{{$t(name)}}</button>
      </div>
      <label>{{draft?$t('粘贴简历内容'):selected?$t('选中片段'):$t('整篇简历')}} · {{text.length}} {{$t('字')}}
        <textarea class="cv-control" v-model="text" maxlength="12000" :readonly="!draft || busy" @input="answer=error=''" :rows="answer?4:8"/>
      </label>
      <textarea v-if="action==='match'" class="cv-control" :disabled="busy" v-model="job" rows="4" :aria-label="$t('岗位要求')" :placeholder="$t('粘贴岗位要求（必填）')" maxlength="4000" @input="answer=''"/>
      <p v-if="!text.trim() || text.length>12000">{{draft?$t('请输入 1–12000 字的简历内容。'):$t('请在编辑区选中 1–12000 字后重试。')}}</p>
      <p v-else>{{$t('确认后会将以上文字发给站点配置的模型。建议先移除电话、邮箱等敏感信息，请核实生成内容后再使用。')}}</p>
      <template v-if="answer && editable">
        <div class="cv-between">
          <strong>{{$t('采用')}} {{accepted}} / {{changes.length}} {{$t('处修改')}}</strong>
          <div v-if="changes.length" class="cv-actions">
            <button :disabled="edited!==null" @click="setAll(true)">{{$t('全部采用')}}</button>
            <button :disabled="edited!==null" @click="setAll(false)">{{$t('全部保留原文')}}</button>
          </div>
        </div>
        <p v-if="!changes.length">{{$t('生成结果和原文相同。')}}</p>
        <div v-else class="cv-scroll cv-changes">
          <label v-for="(row,i) in changes" :key="i" class="cv-diff">
            <span><input type="checkbox" v-model="row.accept" :disabled="edited!==null"/> {{$t('采用修改')}} {{i+1}}</span>
            <small v-if="row.numbersChanged">{{$t('数字或时间有变化，请核实')}}</small>
            <div><span>{{$t('原文')}}</span><pre>{{row.before.join('\n') || $t('（空）')}}</pre></div>
            <div><span>{{$t('建议')}}</span><pre>{{row.after.join('\n') || $t('（删除）')}}</pre></div>
          </label>
        </div>
        <details>
          <summary>{{$t('查看或编辑合并后的正文')}}</summary>
          <textarea :aria-label="$t('合并后的正文')" class="cv-control" rows="6" :value="merged" @input="edited=$event.target.value"/>
          <button v-if="edited!==null" @click="edited=null">{{$t('撤销手动修改，继续选择建议')}}</button>
        </details>
      </template>
      <label v-else-if="answer">{{$t('生成结果')}}<textarea class="cv-control" :value="answer" rows="8" readonly/></label>
      <p v-if="error" class="cv-error" role="alert">{{$t(error)}}</p>
      <div class="cv-actions">
        <button class="cv-btn" :class="{hot:!answer}" :aria-busy="busy" :disabled="busy || !text.trim() || text.length>12000 || (action==='match'&&!job.trim())" @click="send">
          <span v-if="busy" class="motion-busy" aria-hidden="true"></span>{{busy?$t('正在生成…'):answer?$t('重新生成'):$t('确认发送并生成')}}
        </button>
        <button class="cv-btn hot" v-if="answer && editable" :disabled="!merged.trim() || (!draft && merged===text)" @click="$emit('apply',merged)">{{draft?$t('新建简历'):selected?$t('应用到选中片段'):$t('应用修改')}}</button>
      </div>
    </template>
  </Modal>
</template>

<style scoped>
.cv-changes.cv-scroll {padding:0 14px;max-height:38dvh}
.cv-diff {display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;padding:14px 0;cursor:pointer;font-size:14px}
.cv-diff+.cv-diff {border-top:1px solid var(--line)}
.cv-diff>div {min-width:0}
.cv-diff>div:first-of-type {grid-column:1}
.cv-diff>div span {color:var(--quiet);font-size:12px}
.cv-diff:has(:checked)>div:last-child span,small {color:var(--active)}
pre {overflow-wrap:anywhere;line-height:1.65;font-family:inherit}
details textarea {margin-block:8px}
summary {cursor:pointer;font-size:14px;color:var(--quiet)}
@media (max-width:650px){
  .cv-diff {grid-template-columns:1fr;gap:6px}
  .cv-tasks:lang(en) {display:grid;align-items:stretch;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr}
  .cv-tasks:lang(en) .cv-btn {white-space:normal;padding:4px 6px;line-height:1.35}
  .cv-between:lang(en) .cv-actions {column-gap:16px}
}
</style>
