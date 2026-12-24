<script setup>
import { computed, ref } from 'vue'
import { getLenis } from '@/plugins/smoothScroll'
import { site } from '../studio'
import { usePublications } from '@/usePublications'
import { topicCounts } from '@/utils/publications'
import ProjectCards from '@/components/ProjectCards.vue'
import '@/assets/css/project-pages.css'
import PostRows from '@/components/PostRows.vue'
const {posts, loading, failed, reload} = usePublications(true, { reusePreview: true })
const writings = computed(() => posts.value.filter(p => p.topics.includes(site.showcase.projectTopic)))
const related = computed(() => writings.value.length
  ? writings.value : posts.value.filter(post => post.topics.includes(site.showcase.writingTopic)).slice(0,4))
const features = site.showcase.cards
const heading = computed(() => writings.value.length ? '项目手记' : site.showcase.writingTopic)
const topics = computed(() => {
  const labels = topicCounts(posts.value).slice(0, 3).map(t => t.name)
  return labels.length === 3 ? labels : ['技术', '标签', '时间']
})
const covers = computed(() => [...new Set(posts.value.map(post => post.cover).filter(Boolean))].slice(0, 5))
const illustrations = { '/explore': 'paper', '/archive': 'nodes', '/albums/covers': 'gallery' }
const cards = computed(() => {
  const items = features.map(item => ({ ...item, kind: illustrations[item.path] }))
  // 仅在确实有相关文章时展示页内入口，不更改后台配置的项目及其顺序。
  if (items.length === 3 && related.value.length) {
    items.splice(2, 0, { name: heading.value, description: related.value[0].title, path: '#project-notes', kind: 'wave' })
  }
  return items
})
const notes = ref(null)
function revealNotes(event) {
  if (!notes.value || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  notes.value.focus({ preventScroll: true })
  const lenis = getLenis()
  if (lenis) lenis.scrollTo(notes.value, { offset: -90 })
  else notes.value.scrollIntoView()
}
</script>
<template>
  <section class="project-page page-width">
    <header class="page-head">
      <div>
        <h1>项目展示</h1>
        <p>体验 {{ site.name }} 的{{ features.length ? site.showcase.projectHeading : '功能' }}，探索项目背后的实践。</p>
      </div>
      <router-link to="/open-source">开源仓库 ↗</router-link>
    </header>
    <section v-if="site.cases"><h2>项目案例</h2><p class="cases">{{ site.cases }}</p></section>
    <ProjectCards v-if="features.length" :cards="cards" :label="site.showcase.projectHeading"
      :topics="topics" :covers="covers" @notes="revealNotes" />
    <p v-if="loading" class="status" role="status">正在加载文章…</p>
    <p v-else-if="failed" class="status" role="alert">文章加载失败。<button @click="reload">重试</button></p>
    <template v-else-if="related.length">
      <h2 id="project-notes" ref="notes" tabindex="-1" class="list-head">{{ heading }}</h2>
      <PostRows :posts="related" />
    </template>
  </section>
</template>
<style scoped>
#project-notes { scroll-margin-top: 90px; }
.cases { white-space: pre-wrap; margin: 10px 0 28px; }
</style>
