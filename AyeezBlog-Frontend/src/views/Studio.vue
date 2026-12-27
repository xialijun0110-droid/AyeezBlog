<script setup>
import { t } from '@/i18n/index.js'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { site, studio } from '../studio'

import AuthorProfile from '@/components/AuthorProfile.vue'
import MemberToast from '@/center/MemberToast.vue'
import { searchPreview } from '@/utils/publications'
const route = useRoute()
const router = useRouter()
// 简历和搜索按路由独立挂载。缓存中的简历不应随当前地址切换成搜索表单。
const page = route.name
const q = ref('')
const mode = ref('text')
const busy = ref(false)
const error = ref('')
const result = ref(null)
const submitted = ref('')
const notice = ref('')
const modes = { text: '全文搜索', semantic: '语义搜索', ask: 'AI 问答' }

async function load(notify = true) {
  if (busy.value) return
  if (!q.value.trim() || (mode.value !== 'text' && !site.publicAi)) return
  submitted.value = q.value.trim()
  if (mode.value === 'text' && route.query.q !== submitted.value) {
    router.replace({ name: 'explore', query: { q: submitted.value } })
  }
  busy.value = true
  notice.value = ''
  error.value = ''
  result.value = null
  try {
    result.value = await studio('search', { query: q.value.trim(), mode: mode.value })
    if (notify && mode.value !== 'ask' && result.value.sources.length) {
      const count = result.value.sources.length
      notice.value = t(`搜索成功，找到 ${count} 条结果`, `Found ${count} ${count === 1 ? 'result' : 'results'}`)
    }
  } catch (e) {
    error.value = e.message || '请求失败，请稍后重试'
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  if (page === 'explore' && route.query.q) {
    q.value = String(route.query.q).slice(0, 200)
    load(false)
  }
})
</script>

<template>
  <AuthorProfile v-if="page === 'resume'" resume />
  <section v-else class="studio page-width">
    <MemberToast v-model="notice" />
    <h1>{{ $t('探索文章') }}</h1>
    <div class="modes motion-options" role="group" :aria-label="$t('搜索模式')">
      <button v-for="(name,key) in modes" :key="key" :disabled="busy" :aria-pressed="mode === key"
        @click="mode = key; result = null; error = ''; notice = ''">{{ $t(name) }}</button>
    </div>
    <form class="search-field" :aria-busy="busy" @submit.prevent="load()">
      <input v-model="q" :aria-label="$t('关键词或问题')" maxlength="200" required :disabled="busy" @input="notice = ''"
        :placeholder="mode === 'ask' ? $t('想了解文章里的什么内容？') : $t('搜索标题、正文或代码片段')">
      <span class="input-count">{{ q.length }} / 200</span>
      <button :disabled="busy || !q.trim() || (mode !== 'text' && !site.publicAi)">
        <span v-if="busy" aria-hidden="true" class="motion-busy"></span>
        {{ busy ? $t('检索中…') : mode === 'ask' ? $t('提问') : $t('搜索') }}
      </button>
    </form>
    <p v-if="mode !== 'text'">{{ !site.publicAi ? $t('站长还未开放 AI 服务，全文搜索仍然可用。') :
      mode === 'ask' ? $t('问题与匹配的公开文章片段将发送给站点配置的模型。请对照原文核实。') : $t('模型会扩展近义词，并根据问题与候选文章片段的相关性排序。') }}</p>
    <p v-if="!result && !busy && !error && mode === 'text'">{{ $t('按关键词查找，最多显示 30 条结果。也可以浏览') }}<router-link to="/archive">{{ $t('文章归档') }}</router-link>{{ $t('。', '.') }}</p>
    <p v-if="mode !== 'text' && !site.publicAi"><button @click="mode='text';load()">{{ $t('使用全文搜索') }}</button></p>
    <template v-if="result">
      <article v-if="result.answer" class="answer"><small>{{ $t('基于本站文章的回答') }}</small><p>{{ result.answer }}</p></article>
      <p v-if="!result.sources.length" role="status">{{ $t('没有找到相关内容，试试更短的关键词。') }}</p>
      <h2 v-else>{{ mode === 'ask' ? $t('参考原文') : $t('搜索结果') }} · {{ result.sources.length }}</h2>
      <router-link v-for="(hit,i) in result.sources" :key="hit.id" class="hit" :to="{name:'PostDetail',params:{id:hit.id}}">
        <strong>[{{ i+1 }}] {{ hit.title }}</strong><p>{{ searchPreview(hit.snippet, submitted) }}</p>
      </router-link>
    </template>
    <p v-if="error" role="alert">{{ $t(error) }} <button @click="load()">{{ $t('重试') }}</button></p>
  </section>
</template>

<style scoped>
.studio{padding:32px 0;overflow-wrap:anywhere}
small,.studio a{color:var(--note)}

h1{font:700 clamp(32px,5vw,44px) var(--serif);margin:12px 0 25px;letter-spacing:-1px;text-align:center}
.studio > p{text-align:center}
.studio > a{display:table;margin:12px auto}
.modes{justify-content:center}
h2{font-size:21px;margin:26px 0 12px}
p{line-height:1.9;color:var(--quiet);white-space:pre-wrap}
form,.modes{display:flex;gap:8px}
button{border:0;border-radius:22px;padding:10px 16px;background:var(--wash);color:var(--ink);font:inherit}
button:disabled{opacity:.55}
button[aria-pressed=true],form button{background:var(--ink);color:var(--base);font-weight:600}
form{margin:20px 0;background:var(--base);border:1px solid var(--rule);border-radius:14px;padding:9px}
input{background:transparent;border:none;padding:8px 10px;min-width:0;flex:1;font:inherit;color:var(--ink)}
article,.hit{display:block;padding:22px;border:1px solid var(--rule);border-radius:14px;background:var(--base);margin:16px 0;text-decoration:none}
article h2{margin:0}
.answer p{color:var(--ink)}
.hit{transition:border-color .15s, background-color .15s}
.hit:is(:hover,:focus-visible){border-color:var(--note);background-color:var(--wash)}
form button{white-space:nowrap}
.hit p{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;margin-bottom:0}
@media(max-width:520px){button{font-size:14px;padding:10px}.modes{flex-wrap:wrap}}
@media(max-width:520px) {
  input:lang(en):placeholder-shown + .input-count { display:none; }
}
@media(max-width:380px){
  input::placeholder { font-size:14px; }
  input:placeholder-shown + .input-count { display:none; }
}
@media print {
  :global(.blog-header), :global(.site-footer), .studio > p:last-of-type {display:none}
  .studio {width:100%;padding:0}
}
</style>
