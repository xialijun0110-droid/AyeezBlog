<script setup>
import { computed, inject, ref, shallowRef, watch, watchEffect, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/ReadingIcon.vue'
import PageBack from '@/components/PageBack.vue'
import { isLocalResume, resumeActionsKey, resumeLogin, resumePage, switchResumeStorage } from './navigation'
import { remote, repository } from './storage'
import { useEditorTransition } from './useEditorTransition'
import Library from './Library.vue'
import Shared from './Shared.vue'
import '@/assets/css/project-pages.css'
import './resume.css'

const Editor=shallowRef()
const route=useRoute(),router=useRouter()
const editing=computed(()=>route.name==='ResumeEdit')
const shared=computed(()=>route.name==='ResumeShared')
const mine=computed(()=>route.name==='ResumeMine')
const previewing=computed(()=>route.name==='ResumeTemplatePreview')
const legacy=computed(()=>mine.value && isLocalResume(route))
const shell=ref(),editor=ref(),library=ref()
const uid=ref()
const offline=ref(false)
const retry=ref(0)
const checking=ref(false)
const repo=computed(()=>uid.value===undefined?null:repository(uid.value,legacy.value))
const actions=inject(resumeActionsKey)

const ready=computed(()=>offline.value || !!(editing.value ? editor.value?.ready : library.value?.ready))
const switching=useEditorTransition(shell,ready)

// 列表切换、校验账号或离开简历页时，页头不能继续调用旧列表的操作。
watchEffect(onCleanup=>{
  const current=library.value
  if(!current || checking.value || current.busy) return
  actions.value={importResume:current.importResume,start:current.start}
  onCleanup(()=>{actions.value=null})
})

function login(action,templateId,color){
  router.push(resumeLogin(route,action,templateId,color))
}
function switchStorage(){
  router.replace(switchResumeStorage(route))
}
// 在另一标签页登录后复核账号。同一账号保留列表、筛选和阅读位置。
function checkAccount(){
  if(!checking.value && !editing.value && !shared.value) retry.value++
}
window.addEventListener('focus',checkAccount)
onBeforeUnmount(()=>window.removeEventListener('focus',checkAccount))
// 简历制作与模板广场共用会话。进入个人空间仍复核身份，避免先清空整个页面。
watch([mine,retry],async (_,previous,onCleanup)=>{
  offline.value=false
  if(shared.value) return
  checking.value=true
  let active=true
  onCleanup(()=>{active=false})
  try {
    // 打开编辑器时并行准备模块和会话。正文仍在账号校验通过后读取。
    const [data,editorModule]=await Promise.all([remote('/session'),editing.value && import('./Editor.vue')])
    if(!active) return
    if(editorModule) Editor.value=editorModule.default
    if(!Number.isSafeInteger(data.uid) || data.uid<0) throw new Error()
    if(!data.uid && (editing.value || mine.value)){
      uid.value=undefined
      return router.replace(resumeLogin(route))
    }
    // 旧本机编辑链接进入转存列表，不直接把浏览器中的个人资料上传到当前账号。
    if(editing.value && String(route.params.id).startsWith('local-')){
      return router.replace({name:'ResumeMine',query:{local:'1'}})
    }
    if(uid.value===data.uid && !previewing.value && (mine.value || !previous[0])) library.value?.refresh()
    uid.value=data.uid
  } catch {
    if(!active) return
    offline.value=true
    uid.value=editing.value || mine.value ? undefined : 0
  } finally {
    if(active) checking.value=false
  }
},{immediate:true})
</script>

<template>
  <div ref="shell" class="cv-shell project-page page-width" :class="{'cv-editor-shell':editing,'cv-switching':switching}">
    <PageBack v-if="route.name==='ResumeHome'" :fallback="{name:'ResumeIntro'}" :fallback-label="$t('返回简历介绍')"/>
    <PageBack v-else-if="!editing && !previewing" :fallback="resumePage('ResumeHome',route)" :fallback-label="$t('返回简历制作')"/>
    <PageBack v-else-if="editing && offline" :fallback="resumePage('ResumeMine',route)" :fallback-label="$t('返回我的简历')"/>
    <Shared v-if="shared"/>
    <div v-if="offline" class="cv-error cv-between" role="alert">
      {{editing?$t('暂时无法加载简历编辑器，请重试。'):$t('暂时无法连接账号服务，请重试后再制作简历。')}}
      <button class="cv-btn" @click="retry++">{{$t('重新连接')}}</button>
    </div>
    <p v-if="!offline && ((mine && !uid) || (editing && !ready))" class="cv-empty cv-pending" role="status">
      {{editing?$t('正在载入简历…'):$t('正在读取简历空间…')}}
    </p>
    <component :is="Editor" v-if="editing && repo?.cloud" ref="editor" :key="route.params.id" :repo="repo" :id="route.params.id" :signed="!!uid"/>
    <div v-else-if="!editing && !shared && (!mine || uid)">
      <div v-if="mine" class="cv-storage">
        <strong><Icon :name="legacy?'desktop':'cloud'"/>{{legacy?$t('本机草稿'):$t('账号空间')}}</strong>
        <span>{{legacy?$t('复制到账号后，原稿仍保留在本机。'):$t('自动保存，登录同一账号即可跨设备编辑。')}}</span>
        <button @click="switchStorage">{{legacy?$t('返回账号空间'):$t('查看本机草稿')}}<Icon name="right"/></button>
      </div>
      <Library ref="library" :uid="uid" :key="legacy" :repo="repo" :checking="checking || offline" @login="login"/>
    </div>
  </div>
</template>
