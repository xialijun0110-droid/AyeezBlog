<script setup>
import { onBeforeUnmount, ref } from 'vue'
import Modal from './Modal.vue'
import Paper from './Paper.vue'
import Icon from '@/components/ReadingIcon.vue'
import { readResume } from './importResume'
import { createPdfReader } from './pdfText'

defineProps({busy:Boolean,error:String})
const emit=defineEmits(['close','create','reset'])
const fileInput=ref(),draft=ref(),loading=ref(false),failure=ref(''),notice=ref('')
const progress=ref(''),paginating=ref(false)
const pdfReader=createPdfReader()
onBeforeUnmount(pdfReader.close)
let lastProgress=0
function pageProgress(done,total){
  // 合并密集完成的短页；长文档按约五个阶段更新，避免逐页重绘和重复播报。
  if(total<2 || done===total) return
  const interval=Math.ceil(total/5)
  if(progress.value && (done%interval || performance.now()-lastProgress<300)) return
  lastProgress=performance.now()
  progress.value=`${done} / ${total}`
}
function previewReady(count){
  draft.value.pages=count
  paginating.value=false
}
async function read(event){
  const file=event.target.files?.[0]
  if(!file || loading.value) return
  fileInput.value.value=''
  emit('reset')
  loading.value=true
  draft.value=null
  progress.value=''
  paginating.value=false
  failure.value=notice.value=''
  try{
    const {doc,warning}=await readResume(file,pdfReader,pageProgress)
    paginating.value=!!progress.value
    draft.value=doc
    notice.value=warning
  }catch(e){ failure.value=e.message }
  finally{loading.value=false}
}
</script>

<template>
  <Modal :title="draft?$t('核对导入内容'):$t('导入简历')" :wide="!!draft" @close="!busy && emit('close')">
    <input type="file" hidden ref="fileInput" accept=".md,.markdown,.txt,.docx,.pdf" @change="read"/>
    <p v-if="loading" role="status" class="cv-actions"><span class="motion-busy" aria-hidden="true"></span>{{$t('正在本机提取文字…')}} {{progress}}<template v-if="progress"> {{$t('页','pages')}}</template></p>
    <template v-else-if="draft">
      <label>{{$t('简历名称')}}<input class="cv-control" v-model="draft.title" :readonly="busy" maxlength="80"/></label>
      <div class="cv-import">
        <label>{{$t('Markdown 正文')}}<textarea class="cv-control" v-model="draft.body" :readonly="busy" maxlength="60000" spellcheck="false"/></label>
        <div class="cv-scroll"><Paper :doc="draft" :progressive="!!progress" @pending="paginating=true"
          @pages="previewReady" @error="paginating=false;draft.pages=0"/></div>
      </div>
      <p>{{$t('请核对联系方式、日期和分栏顺序。原文件中的图片不会导入，可在编辑器中上传头像。')}}</p>
      <p v-if="notice" role="alert">{{$t(notice)}}</p>
    </template>
    <template v-else>
      <p>{{$t('支持 10 MB 内的 PDF 或 Word（.docx），以及 250 KB 内的 Markdown 或 TXT。')}}</p>
      <p>{{$t('文件在浏览器中解析，确认后才会把简历保存到账号。PDF 最多 30 页，暂不支持扫描件。')}}</p>
    </template>
    <p v-if="failure || error" class="cv-error" role="alert">{{$t(failure || error)}}</p>
    <div class="cv-actions" v-if="!loading">
      <button class="cv-btn" :class="{hot:!draft}" :disabled="busy" @click="fileInput.click()"><Icon name="upload"/>{{draft?$t('重新选择'):$t('选择文件')}}</button>
      <button v-if="draft" class="cv-btn hot" :disabled="busy || paginating || !draft.pages || !draft.title.trim() || !draft.body.trim()"
        @click="emit('create',draft)">{{busy?$t('保存中…'):paginating?$t('正在分页…'):$t('保存到账号并编辑')}}</button>
    </div>
  </Modal>
</template>
<style scoped>
.cv-import {display:grid;grid-template-columns:1fr 1fr;gap:18px}
.cv-import>* {min-width:0;height:clamp(220px,45dvh,500px)}
.cv-import label {display:flex;flex-direction:column;gap:8px}
.cv-import textarea {flex:1;resize:none;line-height:1.7}
.cv-import .cv-scroll {contain:layout paint}
.cv-import :deep(.cv-sheet) {content-visibility:auto}
p {color:var(--quiet);font-size:14px;line-height:1.65}
@media (max-width:760px){.cv-import {grid-template-columns:1fr}.cv-import>* {height:280px}}
</style>
