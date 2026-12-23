<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePublications } from '@/usePublications'
import { topicCounts } from '@/utils/publications'
import PostRows from '@/components/PostRows.vue'

const route = useRoute()
const router = useRouter()
const { posts, failed, loading, reload } = usePublications(true, { reusePreview: true })
const topics = computed(() => topicCounts(posts.value))
const param = key => typeof route.query[key] === 'string' ? route.query[key] : ''
const searchTerm = computed(() => param('q').slice(0, 120))
const topic = computed(() => param('topic'))
const byYear = computed(() => param('year'))
const byMonth = computed(() => param('month'))
const ascending = computed(() => param('order') === 'asc')
function set(values) {
  const query = { ...route.query, ...values }
  for (const key of Object.keys(query)) if (!query[key]) delete query[key]
  router.replace({ name: 'Archive', query })
}
const dated = computed(() => posts.value.map(post => {
  const d = new Date(post.date)
  const valid = Number.isFinite(d.getTime())
  return { ...post, year: valid ? String(d.getFullYear()) : '', month: valid ? String(d.getMonth()+1).padStart(2,'0') : '' }
}))
const years = computed(() => [...new Set(dated.value.map(p => p.year).filter(Boolean))])
const months = computed(() => [...new Set(dated.value.filter(p => !byYear.value || p.year === byYear.value)
  .map(p => p.month).filter(Boolean))].sort())
const visible = computed(() => {
  const term = searchTerm.value.trim().toLowerCase()
  const matches = dated.value.filter(post =>
    (!topic.value || post.topics.includes(topic.value)) &&
    (!byYear.value || byYear.value === post.year) && (!byMonth.value || byMonth.value === post.month) &&
    (!term || [post.title, post.description, ...post.topics].join(' ').toLowerCase().includes(term)))
  return ascending.value ? matches.reverse() : matches
})
const groups = computed(() => {
  const result = new Map()
  for (const post of visible.value) {
    const key = post.year ? post.year + ' / ' + post.month : '未标日期'
    if (!result.has(key)) result.set(key, [])
    result.get(key).push(post)
  }
  return [...result]
})
</script>

<template>
  <section class="archive-inner page-width">
    <header class="archive-header">
      <span class="section-label">BLOG</span>
      <h1 class="archive-title-gradient">文章归档</h1>
      <p class="archive-subtitle">按主题和时间浏览文章，或去
        <router-link :to="{path:'/explore',query:{q:param('q') || topic || undefined}}">搜索全文 ↗</router-link>
      </p>
    </header>
    <p v-if="loading" role="status">正在读取文章…</p>
    <p v-else-if="failed" role="alert">文章加载失败。<button @click="reload">重试</button></p>
    <template v-else>
      <div class="filters">
        <label class="search-count">
          <input type="search" :value="searchTerm" maxlength="120" aria-label="搜索文章" placeholder="搜索标题、描述或标签"
            @input="!$event.isComposing && set({q:$event.target.value})" @compositionend="set({q:$event.target.value})">
          <span class="input-count">{{ searchTerm.length }} / 120</span>
        </label>
        <select aria-label="年份" :value="byYear" @change="set({year:$event.target.value,month:''})">
          <option value="">全部年份</option><option v-for="y in years" :key="y" :value="y">{{ y }} 年</option>
        </select>
        <select aria-label="月份" :value="byMonth" @change="set({month:$event.target.value})">
          <option value="">全部月份</option><option v-for="m in months" :key="m" :value="m">{{ m }} 月</option>
        </select>
        <button :aria-pressed="!ascending" @click="set({order:''})">倒序</button>
        <button :aria-pressed="ascending" @click="set({order:'asc'})">正序</button>
        <button @click="router.replace('/archive')">清空</button>
      </div>
      <div class="topics" role="group" aria-label="文章合集">
        <button :aria-pressed="!topic" @click="set({topic:''})">全部 ({{ posts.length }})</button>
        <button v-for="item in topics.slice(0,5)" :key="item.name" :aria-pressed="topic===item.name"
          @click="set({topic:item.name})">{{ item.name }}</button>
        <select v-if="topics.length>5" aria-label="更多标签" :value="topics.slice(5).some(t=>t.name===topic) ? topic : ''"
          @change="set({topic:$event.target.value})">
          <option value="">更多标签</option>
          <option v-for="t in topics.slice(5)" :key="t.name" :value="t.name">{{ t.name }} ({{ t.count }})</option>
        </select>
      </div>
      <div class="total" role="status">{{ topic ? topic + ' · ' : '' }}共 {{ visible.length }} 篇</div>
      <p v-if="!visible.length">没有匹配的文章。<button @click="router.replace('/archive')">查看全部</button></p>
      <section v-for="[label, items] in groups" :key="label">
        <h2>{{ label }}</h2>
        <PostRows :posts="items" />
      </section>
    </template>
  </section>
</template>

<style scoped>
.archive-inner { padding:20px 0 36px; }
.filters,.topics { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
.filters { padding:14px 0; border-block:1px dashed var(--rule); }
.topics { justify-content:center; margin:20px auto; }
button,input,select { font-size:14px; padding:8px 14px; border:1px solid var(--rule); background:var(--base); border-radius:22px; min-height:38px; }
.search-count { flex:1; min-width:180px; }
input { border-radius:10px; }
select { max-width:100%; }
button:hover { background:var(--wash); }
button[aria-pressed=true] { background:var(--ink); color:var(--base); }
.total { text-align:center; color:var(--quiet); font-size:13px; }
h2 { margin:30px 0 0; padding:0 0 12px; font:600 14px var(--mono); border-bottom:1px solid var(--rule); }
@media(max-width:740px) {
  .filters { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); }
  .filters .search-count { grid-column:span 6; min-width:0; }
  .filters input { font-size:16px; }
  .filters select { grid-column:span 3; width:100%; }
  .filters button { grid-column:span 2; }
  button,select { flex:auto; padding:7px 9px; font-size:13px; }
  .filters,.topics { gap:6px; }
}
</style>
