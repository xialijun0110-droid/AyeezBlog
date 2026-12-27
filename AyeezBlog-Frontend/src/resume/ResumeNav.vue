<script setup>
import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'
import GlassNav from '@/components/GlassNav.vue'
import Icon from '@/components/ReadingIcon.vue'
import { isLocalResume, resumeActionsKey, resumeName, resumePage, resumeTabs } from './navigation'

const route=useRoute()
const actions=inject(resumeActionsKey)
const activeTab=computed(()=>route.name==='ResumeEdit'?0:resumeTabs.findIndex(([name])=>route.name===name))
const hasActionSpace=computed(()=>resumeTabs.some(([name])=>name===route.name))
const localDrafts=computed(()=>route.name==='ResumeMine' && isLocalResume(route))
</script>

<template>
  <div id="resume-navigation" class="cv-shell">
    <div class="cv-nav">
      <router-link class="cv-brand" :to="resumePage('ResumeHome',route)" :aria-label="$t(resumeName + ' 简历首页', 'Resume builder home')">
        <img src="@/assets/imgs/resume-logo.png" alt="" width="34" height="34"/><span>{{ $t(resumeName, 'Resume Builder') }}</span>
      </router-link>
      <GlassNav v-if="route.name!=='ResumeTemplatePreview'" :aria-label="$t('简历导航')">
        <router-link v-for="([name,label],index) in resumeTabs" :key="name" :to="resumePage(name,route)"
          :class="{chosen:activeTab===index}"><span data-nav-label>{{name==='ResumeHome'?$t(label,'Builder'):$t(label)}}</span></router-link>
      </GlassNav>
      <!-- 本机草稿不提供导入和新建，保留操作区尺寸，防止导航挪动。 -->
      <div v-if="hasActionSpace" class="cv-actions" :inert="localDrafts">
        <button class="cv-link" :aria-label="$t('导入简历')" :disabled="localDrafts || !actions" @click="actions.importResume()"><Icon name="upload"/><span>{{$t('导入简历')}}</span></button>
        <button class="cv-btn hot" :aria-label="$t('新建简历')" :disabled="localDrafts || !actions" @click="actions.start()"><Icon name="plus"/><span>{{$t('新建简历')}}</span></button>
      </div>
    </div>
  </div>
</template>
