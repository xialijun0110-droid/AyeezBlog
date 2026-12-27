<script setup>
import { monthLabel } from '@/i18n/index.js'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getLenis, scrollPageTo } from '@/plugins/smoothScroll'
import { usePublications } from '@/usePublications'
import { topicCounts } from '@/utils/publications'
import PostRows from '@/components/PostRows.vue'
import PostPager from '@/components/PostPager.vue'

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
  // 筛选和排序从第一页开始，主动翻页时才保留指定页码。
  const query = { ...route.query, page: undefined, ...values }
  for (const key of Object.keys(query)) if (!query[key]) delete query[key]
  return router.replace({ name: 'Archive', query })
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
const pageSize = 10
const totalPages = computed(() => Math.max(1, Math.ceil(visible.value.length / pageSize)))
const page = computed(() => {
  const value = param('page')
  return /^[1-9]\d*$/.test(value) ? Math.min(Number(value), totalPages.value) : 1
})
async function changePage(next) {
  if (next < 1 || next > totalPages.value || next === page.value) return
  const failure = await set({ page: next > 1 ? String(next) : undefined })
  if (failure || route.name !== 'Archive' || page.value !== next) return
  // 末页可能比上一页短，翻页后先同步实际滚动位置，避免快速点击时停在页尾。
  getLenis()?.resize()
  scrollPageTo(0)
}
const groups = computed(() => {
  // 按文章条数分页，再为当前页生成月份标题，避免跨月时漏掉文章。
  const start = (page.value - 1) * pageSize
  const result = new Map()
  for (const post of visible.value.slice(start, start + pageSize)) {
    const key = post.year ? post.year + ' / ' + post.month : '未标日期'
    if (!result.has(key)) result.set(key, [])
    result.get(key).push(post)
  }
  return [...result]
})
</script>

<template>
  <section class="archive-inner page-width search-filters">
    <header class="archive-header">
      <h1 class="archive-title-gradient">{{ $t('文章归档') }}</h1>
      <p class="archive-subtitle">{{ $t('按主题和时间浏览文章，或去') }}
        <router-link :to="{path:'/explore',query:{q:param('q') || topic || undefined}}">{{ $t('搜索全文 ↗') }}</router-link>
        · <router-link to="/columns">{{ $t('技术专栏 ↗') }}</router-link>
      </p>
    </header>
    <p v-if="loading" class="motion-loading" role="status"><span class="motion-busy" aria-hidden="true"></span> {{ $t('正在读取文章…') }}</p>
    <p v-else-if="failed" role="alert">{{ $t('文章加载失败。') }}<button @click="reload">{{ $t('重试') }}</button></p>
    <template v-else>
      <div class="archive-controls" data-no-trail>
        <div class="filters motion-options">
          <label class="search-count">
            <input type="search" :value="searchTerm" maxlength="120" :aria-label="$t('搜索文章')" :placeholder="$t('搜索标题、描述或标签')"
              @input="!$event.isComposing && set({q:$event.target.value})" @compositionend="set({q:$event.target.value})">
            <span class="input-count">{{ searchTerm.length }} / 120</span>
          </label>
          <select :aria-label="$t('年份')" :class="{ selected: byYear }" :value="byYear" @change="set({year:$event.target.value,month:''})">
            <option value="">{{ $t('全部年份') }}</option><option v-for="y in years" :key="y" :value="y">{{ $t(y + ' 年', y) }}</option>
          </select>
          <select :aria-label="$t('月份')" :class="{ selected: byMonth }" :value="byMonth" @change="set({month:$event.target.value})">
            <option value="">{{ $t('全部月份') }}</option><option v-for="m in months" :key="m" :value="m">{{ monthLabel(m) }}</option>
          </select>
          <button :aria-pressed="!ascending" @click="set({order:''})">{{ $t('倒序') }}</button>
          <button :aria-pressed="ascending" @click="set({order:'asc'})">{{ $t('正序') }}</button>
          <button @click="router.replace('/archive')">{{ $t('清空') }}</button>
        </div>
        <div class="topics motion-options" role="group" :aria-label="$t('文章合集')">
          <button :aria-pressed="!topic" @click="set({topic:''})">{{ $t('全部 (') }}{{ posts.length }})</button>
          <button v-for="item in topics.slice(0,5)" :key="item.name" :aria-pressed="topic===item.name"
            @click="set({topic:item.name})">{{ item.name }}</button>
          <select v-if="topics.length>5" :aria-label="$t('更多标签')" :value="topics.slice(5).some(t=>t.name===topic) ? topic : ''"
            @change="set({topic:$event.target.value})">
            <option value="">{{ $t('更多标签') }}</option>
            <option v-for="t in topics.slice(5)" :key="t.name" :value="t.name">{{ t.name }} ({{ t.count }})</option>
          </select>
        </div>
      </div>
      <p v-if="!visible.length" role="status">{{ $t('没有匹配的文章。') }}<button @click="router.replace('/archive')">{{ $t('查看全部') }}</button></p>
      <section v-for="[label, items] in groups" :key="label">
        <h2>{{ $t(label) }}</h2>
        <PostRows :posts="items" cards />
      </section>
      <PostPager :page="page" :total-pages="totalPages" @change="changePage" />
    </template>
  </section>
</template>

<style scoped>
.archive-inner { padding:20px 0 36px; }
.archive-inner .archive-header, .archive-inner .archive-header .archive-subtitle { text-align:left; }
.archive-inner .archive-header .archive-title-gradient { font-family:inherit; }
.archive-subtitle a { display:inline-block; white-space:nowrap; padding-block:7px; margin-block:-7px; }
.archive-controls { padding:16px; margin-bottom:20px; border-radius:20px; background:var(--base); outline:1px solid var(--rule); }
.filters,.topics { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
.topics { margin-top:12px; }
button,input,select { font-size:14px; padding:8px 14px; border:1px solid var(--rule); background:var(--base); border-radius:22px; min-height:38px; }
.search-count { flex:1; min-width:180px; }
.search-count:lang(en) { min-width: min(280px, 100%); }
input { border-radius:14px; }
select { max-width:100%; }
select.selected { border-color:var(--note); color:var(--note); background:var(--tint); }
select option { color:var(--ink); background:var(--base); }
.filters :is(button,input,select) { min-height:42px; }
@media(prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .archive-inner :deep(.rows .post-card) {
    animation: archive-appear .18s var(--motion-out);
  }
  button { transition:background-color .16s, color .16s, transform .12s; }
  button:active { transform:scale(.96); }
}
@keyframes archive-appear { from { opacity:.65; translate:0 3px; } }
button:hover { background:var(--wash); }
button[aria-pressed=true] { background:var(--ink); color:var(--base); border-color:var(--ink); }
h2 { margin:30px 0 12px; font:600 14px var(--mono); }
@media (prefers-contrast:more), (forced-colors:active) {
  .archive-controls { outline-color:var(--ink); }
  .archive-controls :where(button,input,select) { border-color:var(--ink); box-shadow:none; }
}
@media(max-width:740px) {
  .archive-controls { padding:10px; border-radius:17px; }
  .filters { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); }
  .filters .search-count { grid-column:span 6; min-width:0; }
  .filters :is(button,input,select),.topics :is(button,select) { min-height:44px; }
  .filters input::placeholder { font-size:14px; }
  .filters select { grid-column:span 3; width:100%; }
  .filters button { grid-column:span 2; }
  button,select { flex:auto; padding:7px 9px; font-size:13px; }
  .filters,.topics { gap:6px; }
}
</style>
