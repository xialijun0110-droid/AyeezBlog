<script setup>
import { computed, onMounted, ref } from 'vue'
import '@/assets/css/project-pages.css'
import '@/assets/css/project-glass.css'
import ProjectCards from '@/components/ProjectCards.vue'
import { displayDate } from '@/utils/portfolio'
import { site, studio, sectionEnabled } from '../studio'
const catalog = ref(null)
const error = ref('')
const loading = ref(false)
const query = ref('')
const sort = ref('updated')
const projects = computed(() => catalog.value?.projects || [])
const stars = computed(() => projects.value.reduce((n, repo) => n + repo.stars, 0))
const visible = computed(() => {
  const term = query.value.toLowerCase().trim()
  const matched = projects.value.filter(p => [p.name,p.description,p.language,...p.topics].join(' ').toLowerCase().includes(term))
  return sort.value === 'stars' ? matched.sort((a,b) => b.stars-a.stars) : matched
})
const featured = computed(() => site.showcase.cards.filter(card => card.onOpenSource && card.visible))
const tools = site.showcase.libraries
const showRepos = site.github && sectionEnabled('github')
const showRepoSection = computed(() => showRepos && (projects.value.length > 0 || loading.value || !!error.value || catalog.value?.stale))
async function load() {
  if (!showRepos || loading.value) return
  error.value = ''
  loading.value = true
  try {
    catalog.value = await studio('projects')
  } catch (e) {
    error.value = e.message || 'GitHub 暂时无法访问'
  } finally {
    loading.value = false
  }
}
onMounted(load)
const palette = ['#76afa5', '#aa9ec9', '#a8acb1']
const languages = computed(() => {
  const counts = new Map()
  for (const { language } of projects.value) {
    const name = language || '未标注'
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  const groups = [...counts].sort((a,b) => b[1] - a[1])
  if (groups.length > 3) groups.push(['其他', groups.splice(2).reduce((sum, [,n]) => sum + n, 0)])
  return groups.map(([name,count], i) => ({ name, count, color: palette[i] }))
})
function languageColor(language) {
  return languages.value.find(group => group.name === (language || '未标注'))?.color || palette[2]
}
// 每格是一天，按仓库最后更新时间计数，不代表历史提交次数。
const updates = computed(() => {
  const days = Array(28 * 7).fill(0)
  const end = Date.parse(catalog.value?.syncedAt)
  for (const repo of projects.value) {
    const index = days.length - 1 - (Math.floor(end / 86400000) - Math.floor(Date.parse(repo.updatedAt) / 86400000))
    if (index >= 0 && index < days.length) days[index]++
  }
  return days
})
// 按接口原顺序逐仓累计星标，搜索和排序不改变总览。
const sparkline = computed(() => {
  let count = 0
  return ['0,55', ...projects.value.map((repo,i) => {
    count += repo.stars
    return [(i+1)*300/projects.value.length, 55 - 50*count/(stars.value || 1)].join(',')
  })].join(' ')
})
</script>
<template>
  <section class="project-page projects-index page-width">
    <header class="page-head">
      <div>
        <h1>{{ $t('我的开源') }}</h1>
        <p>{{ showRepos ? $t('我的公开仓库与开源项目。') : $t('搭建本站用到的开源项目。') }}
          <router-link v-if="site.menu.includes('open-source')" :to="{ name: 'OpenSourcePicks' }" class="picks">{{ $t('开源推荐 →') }}</router-link>
        </p>
      </div>
      <a v-if="showRepos" class="github" :href="'https://github.com/'+site.github+'?tab=repositories'"
        target="_blank" rel="noopener" :aria-label="$t('查看 @')+site.github+$t(' 的 GitHub 仓库')">GitHub ↗</a>
    </header>
    <section v-if="showRepoSection">
      <p v-if="loading" class="status" role="status">{{ $t('正在同步 GitHub…') }}</p>
      <p v-else-if="error" class="status" role="alert">{{ $t(error) }} <button @click="load">{{ $t('重试') }}</button></p>
      <p v-if="catalog?.stale" class="status">{{ $t('GitHub 同步暂时不可用，仓库信息以上次成功同步为准。') }}</p>
      <div v-if="projects.length" class="stats">
        <div class="tile project-glass" :title="$t('公开原创仓库 · 近 28 周按最后更新日期分布（UTC）')">
          <h2><i class="book"></i>{{ $t('公开仓库') }}</h2>
          <strong>{{ projects.length }}</strong>
          <div class="heat" aria-hidden="true">
            <i v-for="(n,i) in updates" :key="i" :style="n ? { background: 'var(--mint)', opacity: Math.min(1,.45+n*.18) } : null"></i>
          </div>
        </div>
        <div class="tile project-glass languages" :title="$t('按各仓库的主要语言统计仓库数量占比')">
          <h2><span aria-hidden="true">&lt;/&gt;</span>{{ $t('主要语言') }}</h2>
          <div class="bar">
            <span v-for="g in languages" :key="g.name" :style="{flex:g.count, background:g.color}"></span>
          </div>
          <div class="legend">
            <span v-for="g in languages" :key="g.name"><i :style="{background:g.color}"></i>{{ $t(g.name) }} {{ +(100*g.count/projects.length).toFixed(1) }}%</span>
            <span v-if="!languages.length">{{ $t('暂无语言数据') }}</span>
          </div>
        </div>
        <div class="tile project-glass" :title="$t('按仓库最近更新顺序逐个累加 Stars，非历史趋势')">
          <h2><i class="star"></i>{{ $t('累计 Stars') }}</h2>
          <strong>{{ stars.toLocaleString($locale) }}</strong>
          <svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">
            <polyline :points="stars ? sparkline : '0,55 300,55'" pathLength="1" vector-effect="non-scaling-stroke" />
          </svg>
        </div>
      </div>
      <template v-if="projects.length">
        <header class="list-head">
          <h2>{{ $t('仓库列表') }}<small role="status" v-if="query.trim()"> · {{ visible.length }} {{ $t('个', visible.length === 1 ? 'repo' : 'repos') }}</small></h2>
          <div class="controls search-filters">
            <label class="search-count">
              <input v-model="query" type="search" maxlength="120" :placeholder="$t('搜索仓库')" :aria-label="$t('按名称、技术栈或主题搜索仓库')">
              <span class="input-count">{{ query.length }} / 120</span>
            </label>
            <select v-model="sort" :aria-label="$t('仓库排序')"><option value="updated">{{ $t('最近更新') }}</option><option value="stars">{{ $t('Stars 最多') }}</option></select>
          </div>
        </header>
        <a class="repo project-glass" v-for="repo in visible" :key="repo.name" :href="repo.url" target="_blank" rel="noopener">
          <i class="book"></i>
          <div><strong>{{ repo.name }}</strong><p>{{ repo.description || repo.topics.join(' · ') }}</p></div>
          <span><i :style="{background:languageColor(repo.language)}"></i>{{ repo.language || $t('未标注') }}</span>
          <span><i class="star"></i>{{ repo.stars }}</span>
          <time :datetime="repo.updatedAt">{{ displayDate(repo.updatedAt, $locale) }}</time>
          <b class="glass-arrow" aria-hidden="true">↗</b>
        </a>
        <p v-if="!visible.length" class="status">{{ $t('没有匹配的仓库。') }}<button @click="query=''">{{ $t('清空搜索') }}</button></p>
      </template>
    </section>
    <section v-if="featured.length">
      <header class="list-head"><h2>{{ $t('精选项目') }}</h2><router-link to="/projects">{{ $t('全部项目 ↗') }}</router-link></header>
      <ProjectCards :cards="featured" :label="$t('精选项目')" />
    </section>
    <p v-if="!tools.length && !featured.length && !showRepoSection" class="status">{{ $t('暂未展示开源项目。') }}<router-link to="/projects">{{ $t('查看项目 ↗') }}</router-link></p>
    <header v-if="tools.length" class="list-head"><h2>{{ $t('本站用到的开源项目') }}</h2><router-link to="/projects">{{ $t('项目展示 ↗') }}</router-link></header>
    <a class="repo tool project-glass" v-for="{name,repo,description} in tools" :key="repo" :href="'https://github.com/'+repo" target="_blank" rel="noopener">
      <i class="book"></i><div><strong>{{ name }}</strong><p>{{ description }}</p></div><small>{{ repo }}</small><b class="glass-arrow" aria-hidden="true">↗</b>
    </a>
  </section>
</template>
<style scoped>
.page-head + section > .list-head:first-child { margin-top: 0; }
.page-head .picks { margin-left:6px; color:var(--note); white-space:nowrap; }
.picks:is(:hover,:focus-visible) { text-decoration:underline; text-underline-offset:4px; }
.stats { display:grid; grid-template-columns: 1.15fr 1.16fr .96fr; gap:16px; }
.tile { display:flex; flex-direction:column; padding:20px; min-height:186px; gap:10px; --glow-strength:24%; }
.stats .tile:first-child { --glow:#6edabe; }
.languages { --glow:#aa9ec9; }
.tile h2, .legend, .repo span { display:flex; align-items:center; gap:10px; }
.tile h2 { font-size:16px; font-weight:500; }
.tile strong { font-size:32px; font-weight:500; line-height:1.2; font-variant-numeric:tabular-nums; }
.tile svg, .heat { margin-top:auto; height:60px; width:100%; }
polyline { fill:none; stroke:var(--mint); stroke-width:1.6; }
@keyframes trace { from { stroke-dashoffset:1; } }
.heat { display:grid; grid-template-rows:repeat(7,1fr); grid-auto-flow:column; gap:3px; }
.heat i { border-radius:1px; background:var(--track); }
.bar { display:flex; height:18px; border-radius:4px; background:var(--track); overflow:hidden; margin:auto 0 8px; }
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) {
    & polyline { stroke-dasharray:1; animation:trace 1.2s ease-out; transition:stroke-width .18s; }
    & .bar span { transform-origin:left; animation:expand .85s ease-out; }
    @media (hover:hover) and (pointer:fine) {
      & .tile:hover polyline { stroke-width:2.1; }
      & .heat i { transition:filter .16s, transform .16s; }
      & .heat i:hover { transform:scale(1.5); filter:brightness(1.5); }
    }
  }
}
@keyframes expand { from { transform:scaleX(0); } }
.legend { flex-wrap:wrap; font-size:13px; gap:6px 18px; margin-bottom:10px; }
.legend span { display:flex; align-items:center; gap:7px; min-width:0; }
.legend i,.repo span i:not(.star) { width:10px; height:10px; flex:none; border-radius:50%; }
.github, input, select { background:var(--paper); border:1px solid var(--hair); border-radius:9px; padding:8px 14px; font-size:14px; }
.github::before,.book,.star { content:''; display:block; width:18px; height:18px; background:currentColor; mask:center/contain no-repeat; flex:none; }
.github::before { mask-image:url('@fortawesome/fontawesome-free/svgs/brands/github.svg'); }
.book { mask-image:url('@fortawesome/fontawesome-free/svgs/solid/book.svg'); }
.star { mask-image:url('@fortawesome/fontawesome-free/svgs/regular/star.svg'); }
.controls { display:flex; gap:12px; }
.search-count { max-width:255px; }
.search-count:not(:focus-within) .input-count { visibility:hidden; }
.controls:lang(en) { flex-wrap: wrap; }
.controls:lang(en) .search-count { flex: 1 1 200px; min-width: 0; }
.repo {
  display:grid;
  grid-template-columns:20px minmax(0,1fr) 14% 10% 100px 28px;
  gap:16px;
  align-items:center;
  padding:16px 20px;
  font-size:14px;
  --glow:var(--mint);
  --glow-strength:10%;
  --glass-depth:0 7px 18px -12px;
}
.repo + .repo { margin-top:12px; }
@media (min-width: 701px) {
  .repo:not(.tool):lang(en) { grid-template-columns:20px minmax(0,1fr) max(110px, 14%) 10% 100px 28px; }
}
.tool { grid-template-columns:20px minmax(0,1fr) 26% 28px; }
.repo strong { font-size:17px; font-weight:550; }
.repo p, small, time { font-size:14px; color:var(--quiet); }
.repo b { font-weight:400; }
.repo:is(:hover,:focus-visible) :is(strong,b,.book) { color:var(--note); }
.github { transition:background-color .14s; }
.github:is(:hover,:focus-visible) { background:var(--track); }
@media(max-width:850px) {
  .stats { gap:10px; }
  .tile { padding:14px; min-height:165px; }
  .legend { margin:0; }
  .repo { gap:12px; }
}
@media(max-width:700px) {
  .stats { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .languages { grid-column:1/-1; grid-row:2; min-height:0; }
  .bar { margin:4px 0; height:12px; }
  .tile:not(.languages) { min-height:138px; }
  .tile h2 { font-size:14px; gap:6px; }
  .tile strong { font-size:25px; }
  .heat,.tile svg { gap:1px; height:38px; }
  .controls { width:100%; gap:8px; }
  .controls:lang(en) select { flex-grow: 1; }
  .search-count { flex:1; min-width:0; max-width:none; --count-space:8px; }
  .controls :is(input,select) { min-height:44px; }
  .input-count { display:none; }
  .repo { grid-template-columns:auto auto minmax(0,1fr) 28px; gap:8px 12px; padding:14px 16px; }
  .repo .book { display:none; }
  .repo div { grid-column:1/4; }
  .repo b { grid-column:4; grid-row:1; align-self:start; }
  .repo time { grid-column:3/-1; }
  .repo small { grid-column:1/-1; }
  .repo span, time, small { font-size:12px; }
}
</style>
