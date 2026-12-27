<script setup>
import { site, sectionEnabled } from '../studio'
import { computed } from 'vue'
import { usePublications } from '@/usePublications'
import ShareLink from './ShareLink.vue'
const props = defineProps({ id: String })
const { posts, failed, reload } = usePublications(sectionEnabled('adjacent'))
const at = computed(() => posts.value.findIndex(post => post.id === props.id))
const nearby = computed(() => at.value < 0 ? [] : [
  { label:'上一篇', post:posts.value[at.value+1] },
  { label:'下一篇', post:posts.value[at.value-1] },
].filter(entry => entry.post))
</script>
<template>
  <nav class="reading-links" :aria-label="$t('继续阅读')">
    <div>
      <router-link to="/archive">{{ $t('全部文章') }}</router-link>
      <router-link to="/columns">{{ $t('技术专栏') }}</router-link>
      <router-link v-if="site.menu.includes('support-me')" to="/support-me">{{ $t('支持作者') }}</router-link>
      <ShareLink v-if="sectionEnabled('sharing')" :key="id" />
    </div>
    <p v-if="failed">{{ $t('相关文章加载失败。') }}<button @click="reload">{{ $t('重试') }}</button></p>
    <router-link v-for="entry in nearby" :key="entry.post.id" :to="{name:'PostDetail',params:{id:entry.post.id}}">
      <small>{{ $t(entry.label) }}</small> {{ entry.post.title }} ↗
    </router-link>
  </nav>
</template>
<style scoped>
.reading-links { margin-top:32px; border-top:1px dashed var(--rule); padding-top:18px; font-size:14px; }
div { display:flex; align-items:center; gap:16px; flex-wrap:wrap; }
nav > a {display:block; margin-top:14px; text-decoration:none;}
small { color:var(--quiet); margin-right:6px; }
</style>
