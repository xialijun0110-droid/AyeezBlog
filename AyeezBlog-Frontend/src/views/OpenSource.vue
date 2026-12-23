<script setup>
import { computed, onMounted, ref } from 'vue'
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
const tools = site.showcase.libraries
const showRepos = site.github && sectionEnabled('github')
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
</script>
<template>
  <section class="library page-width">
    <span class="section-label">OPEN SOURCE</span>
    <h1>开源</h1>
    <p class="intro">{{ showRepos ? '我的公开仓库与开源项目。' : '搭建本站用到的开源项目。' }}</p>
    <section v-if="showRepos">
      <header><h2>公开仓库</h2><a :href="'https://github.com/'+site.github+'?tab=repositories'" target="_blank" rel="noopener">@{{ site.github }} ↗</a></header>
      <p v-if="loading" role="status">正在同步 GitHub…</p>
      <p v-else-if="error" role="alert">{{ error }} <button @click="load">重试</button></p>
      <p v-if="catalog?.stale">同步暂时不可用，以下为上一次成功同步的数据。</p>
      <template v-if="projects.length">
        <p>{{ projects.length }} 个原创仓库 · 累计 {{ stars }} Stars</p>
        <div class="controls">
          <label class="search-count">
            <input v-model="query" type="search" maxlength="120" placeholder="按名称、技术栈或主题搜索" aria-label="搜索仓库">
            <span class="input-count">{{ query.length }} / 120</span>
          </label>
          <select v-model="sort" aria-label="仓库排序"><option value="updated">最近更新</option><option value="stars">Stars 最多</option></select>
        </div>
        <div class="grid">
          <a v-for="repo in visible" :key="repo.name" :href="repo.url" target="_blank" rel="noopener">
            <strong>{{ repo.name }} ↗</strong><p>{{ repo.description || repo.topics.join(' · ') }}</p>
            <small>★ {{ repo.stars }}　{{ repo.language }}</small>
          </a>
        </div>
        <p v-if="!visible.length">没有匹配的仓库。<button @click="query=''">清空搜索</button></p>
      </template>
      <p v-else-if="catalog && !error && !loading">目前没有公开的原创仓库。<router-link to="/projects">查看站内项目 ↗</router-link></p>
    </section>
    <p v-if="!tools.length && !showRepos">暂未展示开源项目。<router-link to="/projects">查看项目 ↗</router-link></p>
    <header v-if="tools.length"><h2>本站用到的开源项目</h2><router-link to="/projects">项目展示 ↗</router-link></header>
    <div class="grid">
      <a v-for="{name,repo,description} in tools" :key="repo" :href="'https://github.com/'+repo" target="_blank" rel="noopener">
        <strong>{{ name }} ↗</strong><p>{{ description }}</p><small>{{ repo }}</small>
      </a>
    </div>
  </section>
</template>
<style scoped>
.library { margin-block:40px; overflow-wrap:anywhere; }
h1 { font:700 42px var(--serif); margin:14px 0; text-align:center; }
.intro { text-align:center; }
header,.controls { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; margin:32px 0 14px; }
header { border-bottom:1px dashed var(--rule); padding-bottom:12px; }
h2 { font:700 22px var(--serif); margin:0; }
p,header a,small { color:var(--quiet); font-size:14px; }
a { text-decoration:none; }
a:hover { color:var(--note); }
.grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr)); gap:14px; }
.grid a { display:flex; flex-direction:column; padding:20px; border:1px solid var(--rule); border-radius:10px; background:var(--base); }
.grid a:hover { border-color:var(--note); }
small { margin-top:auto; font:12px var(--mono); }
input,button,select { border:1px solid var(--rule); padding:7px 13px; border-radius:18px; background:var(--base); }
.search-count { flex: 1 1 250px; min-width: 0; }
</style>
