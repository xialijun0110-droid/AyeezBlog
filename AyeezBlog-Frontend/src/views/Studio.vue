<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { site, studio, sectionEnabled } from '../studio'

import AuthorWork from '@/components/AuthorWork.vue'
import { searchPreview } from '@/utils/publications'
const route = useRoute()
const router = useRouter()
const page = computed(() => route.name)
const q = ref('')
const mode = ref('text')
const busy = ref(false)
const error = ref('')
const result = ref(null)
const submitted = ref('')
const modes = { text: '全文搜索', semantic: '语义搜索', ask: 'AI 问答' }
const skills = computed(() => (site.skills || '').split(/[，,、\n]/).map(s => s.trim()).filter(Boolean))

function printResume() { window.print() }

async function load() {
  if (busy.value) return
  if (!q.value.trim() || (mode.value !== 'text' && !site.publicAi)) return
  submitted.value = q.value.trim()
  if (mode.value === 'text' && route.query.q !== submitted.value) {
    router.replace({ name: 'explore', query: { q: submitted.value } })
  }
  busy.value = true
  error.value = ''
  result.value = null
  try {
    result.value = await studio('search', { query: q.value.trim(), mode: mode.value })
  } catch (e) {
    error.value = e.message || '请求失败，请稍后重试'
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  if (page.value === 'explore' && route.query.q) {
    q.value = String(route.query.q).slice(0, 200)
    load()
  }
})
</script>

<template>
  <section class="studio page-width">
    <div class="section-label">{{ page === 'resume' ? 'PROFILE' : 'KNOWLEDGE' }}</div>
    <template v-if="page === 'explore'">
      <h1>探索文章</h1>
      <div class="modes">
        <button v-for="(name,key) in modes" :key="key" :disabled="busy" :aria-pressed="mode === key"
          @click="mode = key; result = null; error = ''">{{ name }}</button>
      </div>
      <form @submit.prevent="load">
        <input v-model="q" aria-label="关键词或问题" maxlength="200" required :disabled="busy"
          :placeholder="mode === 'ask' ? '想了解博客里的什么内容？' : '搜索标题、正文或代码片段'">
        <span class="input-count">{{ q.length }} / 200</span>
        <button :disabled="busy || !q.trim() || (mode !== 'text' && !site.publicAi)">{{ busy ? '检索中…' : mode === 'ask' ? '提问' : '搜索' }}</button>
      </form>
      <p v-if="mode !== 'text'">{{ !site.publicAi ? '站长还未开放 AI 服务，全文搜索仍然可用。' :
        mode === 'ask' ? '问题与匹配的公开文章片段将发送给站点配置的模型。请对照原文核实。' : '模型会扩展近义词，并根据问题与候选文章片段的相关性排序。' }}</p>
      <p v-if="!result && !busy && !error && mode === 'text'">按关键词查找，最多显示 30 条结果。也可以浏览<router-link to="/archive">文章归档</router-link>。</p>
      <p v-if="mode !== 'text' && !site.publicAi"><button @click="mode='text';load()">使用全文搜索</button></p>
      <template v-if="result">
        <article v-if="result.answer" class="answer"><small>基于本站文章的回答</small><p>{{ result.answer }}</p></article>
        <p v-if="!result.sources.length">没有找到相关内容，试试更短的关键词。</p>
        <h2 v-else>{{ mode === 'ask' ? '参考原文' : '搜索结果' }} · {{ result.sources.length }}</h2>
        <router-link v-for="(hit,i) in result.sources" :key="hit.id" class="hit" :to="{name:'PostDetail',params:{id:hit.id}}">
          <strong>[{{ i+1 }}] {{ hit.title }}</strong><p>{{ searchPreview(hit.snippet, submitted) }}</p>
        </router-link>
      </template>
    </template>
    <template v-else>
      <h1>{{ site.owner || site.name }}</h1><p>{{ site.bio }}</p>
      <div class="actions">
        <a v-if="site.github" :href="'https://github.com/' + site.github" target="_blank" rel="noopener">GitHub ↗</a>
        <button v-if="sectionEnabled('print')" type="button" @click="printResume">打印 / 保存 PDF</button>
      </div>
      <div v-if="skills.length" class="skills"><span v-for="s in skills" :key="s">{{s}}</span></div>
      <article v-if="site.experience"><h2>工作经历</h2><p>{{site.experience}}</p></article>
      <article v-if="site.cases"><h2>项目案例</h2><p>{{site.cases}}</p></article>
      <AuthorWork v-if="sectionEnabled('authorWork')" />
      <p><router-link to="/about">关于我</router-link>　·　<router-link to="/open-source">查看开源项目 ↗</router-link></p>
    </template>
    <p v-if="error" role="alert">{{error}} <button @click="load">重试</button></p>
  </section>
</template>

<style scoped>
.studio{padding:32px 0;overflow-wrap:anywhere}
small,.studio a,.skills span{color:var(--note)}

h1{font:700 clamp(32px,5vw,44px) var(--serif);margin:12px 0 25px;letter-spacing:-1px;text-align:center}
.studio > p{text-align:center}
.studio > a{display:table;margin:12px auto}
.modes,.skills{justify-content:center}
h2{font-size:21px;margin:26px 0 12px}
p{line-height:1.9;color:var(--quiet);white-space:pre-wrap}
form,.modes,.skills{display:flex;gap:8px}
.skills{flex-wrap:wrap;margin:24px 0}
button,.skills span{border:0;border-radius:22px;padding:10px 16px;background:var(--wash);color:var(--ink);font:inherit}
button:disabled{opacity:.55}
button[aria-pressed=true],form button{background:var(--ink);color:var(--base);font-weight:600}
form{margin:20px 0;background:var(--base);border:1px solid var(--rule);border-radius:14px;padding:9px}
input{background:transparent;border:none;padding:8px 10px;min-width:0;flex:1;font:inherit;color:var(--ink)}
article,.hit{display:block;padding:22px;border:1px solid var(--rule);border-radius:14px;background:var(--base);margin:16px 0;text-decoration:none}
article h2{margin:0}
.answer p{color:var(--ink)}
.hit:hover{border-color:var(--note)}
.hit p{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;margin-bottom:0}
@media(max-width:520px){button{font-size:14px;padding:10px}.modes{flex-wrap:wrap}}
.actions {display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap}
@media print {
  :global(.blog-header), :global(.site-footer), .actions, .studio > p:last-of-type {display:none}
  .studio {width:100%;padding:0}
}
</style>
