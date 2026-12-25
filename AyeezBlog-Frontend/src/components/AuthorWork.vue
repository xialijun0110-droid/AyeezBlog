<script setup>
import { computed } from 'vue'
import { usePublications } from '@/usePublications'
import { topicCounts } from '@/utils/publications'
import { site } from '@/studio'
import PostRows from './PostRows.vue'
const props = defineProps({ resume: Boolean })
const { posts, loading, failed, reload } = usePublications()
const articles = computed(() => props.resume
  ? posts.value.filter(post => post.topics.includes(site.showcase.writingTopic))
  : posts.value)
const topics = computed(() => topicCounts(posts.value).slice(0,10))
</script>
<template>
  <section class="work">
    <p v-if="loading" class="motion-loading" role="status">正在获取作品…</p>
    <p v-else-if="failed" role="alert">暂时无法获取作品。<button @click="reload">重试</button></p>
    <template v-else-if="articles.length">
      <template v-if="!resume && topics.length">
        <h2>写作主题</h2>
        <div class="topics">
          <router-link v-for="item in topics" :key="item.name" :to="{path:'/archive',query:{topic:item.name}}">
            {{ item.name }} <small>{{ item.count }}</small>
          </router-link>
        </div>
      </template>
      <h2>{{ resume ? '技术文章' : '近期文章' }}
        <router-link v-if="site.menu.includes('archive')" :to="resume ? {path:'/archive', query:{topic:site.showcase.writingTopic}} : '/archive'">
          全部 {{ articles.length }} 篇 ↗
        </router-link>
      </h2>
      <div v-if="resume" class="titles">
        <router-link v-for="post in articles.slice(0,3)" :key="post.id" :to="{name:'PostDetail', params:{id:post.id}}">
          {{ post.title }} <span aria-hidden="true">↗</span>
        </router-link>
      </div>
      <PostRows v-else :posts="articles.slice(0,3)" />
    </template>
  </section>
</template>
<style scoped>
.work { margin:32px 0; }
.work h2 { display:flex; align-items:center; justify-content:space-between; margin:30px 0 12px; font:700 22px var(--serif); }
.work a { line-height:1.6; font-weight:400; font-family:inherit; font-size:14px; text-decoration:none; }
.titles { display:grid; gap:2px; margin-block:-8px; }
.titles a { display:block; padding-block:8px; font-size:16px; }
.titles span { color:var(--quiet); }
.titles a:is(:hover,:focus-visible) { color:var(--note); }
@media print {
  .titles { margin:0; }
  .titles a { padding:0; font-size:10.5pt; break-inside:avoid; }
  .titles span { display:none; }
}
.topics { display:flex; flex-wrap:wrap; gap:8px; }
.topics a { border:1px solid var(--rule); background:var(--base); border-radius:24px; padding:6px 14px; }
small { font:11px var(--mono); color:var(--quiet); }
</style>
