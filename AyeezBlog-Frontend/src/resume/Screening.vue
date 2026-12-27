<script setup>
import { computed, ref } from 'vue'
import Modal from './Modal.vue'
import Icon from '@/components/ReadingIcon.vue'
import { keywordMatches } from './screening'

const props=defineProps({report:Object,busy:Boolean,closeLabel:{type:String,default:'返回编辑'}})
defineEmits(['close','print'])
const query=ref('')
const matches=computed(()=>keywordMatches(props.report.pages.join('\n'),query.value))
const warnings=computed(()=>props.report.entries.filter(e=>!e.pass).length)
</script>

<template>
  <Modal :title="$t('ATS 投递检查')" wide @close="$emit('close')">
    <p>{{$t('按当前预览的阅读顺序提取文字，仅在本机检查。不同招聘系统的解析结果可能有差异。')}}</p>
    <div class="cv-review">
      <section>
        <h3>{{warnings?$t(`建议核对 ${warnings} 项`,`Review ${warnings} ${warnings===1?'item':'items'}`):$t('基础检查完成')}}</h3>
        <div class="cv-result" v-for="item in report.entries" :key="item.label">
          <Icon :name="item.pass?'check':'circle'" :class="{warn:!item.pass}"/>
          <div><strong>{{$t(item.label)}}</strong><p>{{item.detail.split('。').map(text=>$t(text)).join($t('。','. '))}}</p></div>
        </div>
      </section>
      <section>
        <h3>{{$t('纯文本预览')}}</h3>
        <div class="cv-scroll">
          <div v-for="(page,i) in report.pages" :key="i"><small>{{$t(`第 ${i+1} 页`,`Page ${i+1}`)}}</small><pre>{{page || $t('空白页')}}</pre></div>
        </div>
        <label>{{$t('岗位关键词')}}<input class="cv-control" v-model="query" maxlength="240" :placeholder="$t('输入关键词，用逗号分隔')"/></label>
        <p v-if="matches.length" aria-live="polite">{{$t('正文包含')}} {{matches.filter(m=>m.found).length}} / {{matches.length}} {{$t('个关键词')}}</p>
        <p v-for="item in matches" :key="item.term">{{item.found?$t('已找到'):$t('未找到')}} · {{item.term}}</p>
      </section>
    </div>
    <div class="cv-actions">
      <button class="cv-btn" @click="$emit('close')">{{$t(closeLabel)}}</button>
      <button class="cv-btn hot" :disabled="busy" :aria-busy="busy" @click="$emit('print')">
        <span v-if="busy" class="motion-busy" aria-hidden="true"></span>{{busy?$t('准备打印…'):$t('继续导出 PDF')}}
      </button>
    </div>
  </Modal>
</template>
<style scoped>
.cv-review {display:grid;grid-template-columns:1fr 1.1fr;gap:24px;overflow-wrap:anywhere}
section {min-width:0}
h3 {font-size:16px;margin-bottom:8px}
p,small {font-size:13px;line-height:1.6;color:var(--quiet)}
.cv-review .cv-scroll {height:clamp(210px,38dvh,380px);margin-bottom:12px}
pre {line-height:1.7;overflow-wrap:anywhere;color:var(--ink);padding:6px 0 14px}
.cv-result {display:flex;align-items:flex-start;gap:10px;font-size:14px;padding:8px 0;border-top:1px solid var(--line)}
.cv-result svg {color:var(--mint);margin-top:2px;flex:none}
.cv-result .warn {color:var(--active)}
label {font-size:14px}
input {margin:6px 0}
@media(max-width:690px){.cv-review {grid-template-columns:minmax(0,1fr);gap:14px}}
</style>
