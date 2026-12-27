<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Paper from './Paper.vue'
import { remote } from './storage'
const route=useRoute()
const entry=ref(),paper=ref(),code=ref(''),error=ref(''),busy=ref(false)
const printing=ref(false)
let request=0
async function read(){
  const seq=++request
  busy.value=true
  error.value=''
  try{
    const data=await remote('/access',{token:route.hash.slice(1),passcode:code.value})
    if(seq===request) entry.value=data
  }catch(e){if(seq===request) error.value=e.message}
  finally{if(seq===request) busy.value=false}
}
watch(()=>route.hash,()=>{code.value='';entry.value=null;read()},{immediate:true})
async function printResume(){
  if(printing.value || !paper.value) return
  const current=request
  printing.value=true
  error.value=''
  try{
    // 浏览器打开打印窗口后仍可取消，不能据此宣告文件已保存。
    await paper.value.print()
  }catch(e){
    if(current===request) error.value=e.message || '无法打开打印窗口，请重试'
  }finally{printing.value=false}
}
</script>
<template>
  <div class="cv-public">
    <p v-if="busy" role="status">{{$t('正在打开简历…')}}</p>
    <p v-if="error" class="cv-error" role="alert">{{$t(error)}}</p>
    <form v-if="entry?.locked" @submit.prevent="read" class="cv-actions">
      <input class="cv-control" :placeholder="$t('请输入访问码')" :aria-label="$t('访问码')" v-model.trim="code" :readonly="busy" required maxlength="20"/>
      <button class="cv-btn hot" :disabled="busy">{{$t('查看简历')}}</button>
    </form>
    <template v-if="entry?.document">
      <div class="cv-between">
        <h2>{{entry.document.title}}</h2>
        <button v-if="entry.download" class="cv-btn hot" :disabled="printing" :aria-busy="printing" @click="printResume">
          <span v-if="printing" class="motion-busy" aria-hidden="true"></span>{{printing?$t('准备打印…'):$t('导出 PDF ↓')}}
        </button>
      </div>
      <Paper :doc="entry.document" ref="paper"/>
    </template>
  </div>
</template>
