<script setup>
import { computed, ref, watch } from 'vue'
import { remote } from './storage'
import { root } from './templates'
import Modal from './Modal.vue'
const props=defineProps({ row:Object, cloud:Boolean })
const emit=defineEmits(['close','changed'])
const days=ref(7),passcode=ref(''),download=ref(false),link=ref(''),error=ref(''),copied=ref(false)
const action=ref(''),linkInput=ref()
const busy=computed(()=>!!action.value)
watch(copied,(value,_,onCleanup)=>{
  if(!value) return
  const timer=setTimeout(()=>{copied.value=false},2400)
  onCleanup(()=>clearTimeout(timer))
})
async function share(revoke){
  if(busy.value) return
  action.value=revoke?'revoke':'generate'
  error.value=''
  try{
    const {id,version}=props.row
    const data=await remote('/share',{id,version,days:days.value,passcode:passcode.value,download:download.value,revoke})
    emit('changed')
    if(revoke) emit('close')
    else link.value=location.origin+root+'/shared#'+data.token
  } catch(e){error.value=e.message}
  finally{action.value=''}
}
async function copy(){
  if(busy.value) return
  action.value='copy'
  error.value=''
  copied.value=false
  try{
    await navigator.clipboard.writeText(link.value)
    copied.value=true
  }catch{
    error.value='请手动复制上方链接'
    linkInput.value?.focus()
    linkInput.value?.select()
  }finally{action.value=''}
}
</script>
<template>
  <Modal title="分享简历" @close="$emit('close')">
    <template v-if="!cloud">
      <p>本机草稿仅自己可见。登录后可以在「我的简历」中将本机草稿复制到账号，再生成分享链接。</p>
      <router-link class="cv-btn hot" to="/account">前往登录</router-link>
    </template>
    <template v-else-if="link">
      <p>链接将在 {{days}} 天后失效。{{passcode?'请单独告知对方访问码。':''}}离开此窗口后无法再次查看链接。</p>
      <input ref="linkInput" class="cv-control" readonly :value="link" @focus="$event.target.select()" aria-label="分享链接"/>
      <div class="cv-actions">
        <button class="cv-btn" :disabled="busy" @click="share(true)">{{action==='revoke'?'取消中…':'取消分享'}}</button>
        <button class="cv-btn hot" :disabled="busy" @click="copy" aria-live="polite">{{action==='copy'?'复制中…':copied?'已复制':'复制链接'}}</button>
      </div>
    </template>
    <template v-else>
      <p>分享《{{row.title}}》当前版本。生成新链接后旧链接失效，后续编辑不会自动公开。</p>
      <label class="cv-between">有效期<select class="cv-control" :disabled="busy" v-model="days"><option v-for="n in [1,7,30]" :value="n" :key="n">{{n}} 天</option></select></label>
      <label>访问码（可选）<input v-model.trim="passcode" :readonly="busy" class="cv-control" placeholder="4–20 位字母或数字" maxlength="20"/></label>
      <label><input v-model="download" type="checkbox" :disabled="busy"/> 显示 PDF 导出按钮</label>
      <p>获得链接的人可以查看、复制内容。请先检查简历中的联系方式和隐私信息。</p>
      <div class="cv-actions">
        <button v-if="row.expires>Date.now()/1000" class="cv-btn" :disabled="busy" @click="share(true)">{{action==='revoke'?'取消中…':'取消分享'}}</button>
        <button class="cv-btn hot" :disabled="busy" @click="share(false)">{{action==='generate'?'生成中…':'生成链接'}}</button>
      </div>
    </template>
    <p v-if="error" class="cv-error" role="alert">{{error}}</p>
  </Modal>
</template>
