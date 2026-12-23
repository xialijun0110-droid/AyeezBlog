<script setup>
import { computed } from 'vue'
import { usePublications } from '@/usePublications'
import { topicCounts } from '@/utils/publications'
import PostRows from './PostRows.vue'
const { posts, loading, failed, reload } = usePublications()
const topics = computed(() => topicCounts(posts.value).slice(0,10))
</script>
<template>
  <section class="work">
    <p v-if="loading" role="status">正在获取作品…</p>
    <p v-else-if="failed" role="alert">暂时无法获取作品。<button @click="reload">重试</button></p>
    <template v-else-if="posts.length">
      <h2>写作主题</h2>
      <div class="topics">
        <router-link v-for="item in topics" :key="item.name" :to="{path:'/archive',query:{topic:item.name}}">
          {{ item.name }} <small>{{ item.count }}</small>
        </router-link>
      </div>
      <h2>近期作品 <router-link to="/archive">全部 {{ posts.length }} 篇 ↗</router-link></h2>
      <PostRows :posts="posts.slice(0,3)" />
    </template>
  </section>
</template>
<style scoped>
.work { margin:32px 0; }
.work h2 { display:flex; align-items:center; justify-content:space-between; margin:30px 0 12px; font:700 22px var(--serif); }
.work a { line-height:1.6; font-weight:400; font-family:inherit; font-size:14px; text-decoration:none; }
.topics { display:flex; flex-wrap:wrap; gap:8px; }
.topics a { border:1px solid var(--rule); background:var(--base); border-radius:24px; padding:6px 14px; }
small { font:11px var(--mono); color:var(--quiet); }
</style>
