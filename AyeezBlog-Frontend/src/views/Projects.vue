<script setup>
import { t } from '@/i18n/index.js'
import { computed, ref } from 'vue'
import { getLenis } from '@/plugins/smoothScroll'
import { site } from '../studio'
import { usePublications } from '@/usePublications'
import { topicCounts } from '@/utils/publications'
import { projectGroups } from '@/utils/projectShowcase'
import { withToolProjects } from '@/tools/projects'
import ProjectCards from '@/components/ProjectCards.vue'
import '@/assets/css/project-pages.css'
import PostRows from '@/components/PostRows.vue'
const {posts, loading, failed, reload} = usePublications(true, { reusePreview: true })
const writings = computed(() => posts.value.filter(p => p.topics.includes(site.showcase.projectTopic)))
const related = computed(() => writings.value.length
  ? writings.value : posts.value.filter(post => post.topics.includes(site.showcase.writingTopic)).slice(0,4))
const heading = computed(() => writings.value.length ? t('项目手记') : site.showcase.writingTopic)
const topics = computed(() => {
  const labels = topicCounts(posts.value).slice(0, 3).map(t => t.name)
  return labels.length === 3 ? labels : [t('技术'), t('标签'), t('时间')]
})
const covers = computed(() => [...new Set(posts.value.map(post => post.cover).filter(Boolean))].slice(0, 5))
const groups = computed(() => {
  const { projects, tools } = projectGroups(site.showcase.cards)
  // 兼容原来三张卡的手记快捷入口，已有三个工具时不再补位。
  if (site.showcase.cards.length === 3 && tools.length < 3 && related.value.length) {
    tools.push({ name: heading.value, description: related.value[0].title, path: '#project-notes', kind: 'wave' })
  }
  return { projects: withToolProjects(projects), tools }
})
const notes = ref(null)
function revealNotes(event) {
  if (!notes.value || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  notes.value.focus({ preventScroll: true })
  const lenis = getLenis()
  if (lenis) lenis.scrollTo(notes.value)
  else notes.value.scrollIntoView()
}
</script>
<template>
  <section class="project-page projects-index page-width">
    <header class="page-head">
      <div>
        <h1>{{ $t('我的作品') }}</h1>
        <p>{{ $t('我做的产品，以及它们背后的技术实践。') }}</p>
      </div>
    </header>
    <section v-if="site.cases"><h2>{{ $t('项目案例') }}</h2><p class="cases">{{ site.cases }}</p></section>
    <ProjectCards class="works-grid" :cards="groups.projects" :label="$t('项目展示')" static-tools />
    <template v-if="groups.tools.length">
      <h2 class="list-head">{{ site.showcase.projectHeading }}</h2>
      <ProjectCards compact :cards="groups.tools" :label="site.showcase.projectHeading"
        :topics="topics" :covers="covers" @notes="revealNotes" />
    </template>
    <p v-if="loading" class="status motion-loading" role="status">{{ $t('正在加载文章…') }}</p>
    <p v-else-if="failed" class="status" role="alert">{{ $t('文章加载失败。') }}<button @click="reload">{{ $t('重试') }}</button></p>
    <template v-else-if="related.length">
      <h2 id="project-notes" ref="notes" tabindex="-1" class="list-head">{{ heading }}</h2>
      <PostRows :posts="related" />
    </template>
  </section>
</template>
<style scoped>
/* 在全站页头预留量之外，避开个人信息导航。 */
#project-notes { scroll-margin-top: calc(16px + var(--author-nav-height)); }
.cases { white-space: pre-wrap; margin: 10px 0 28px; }
</style>
