<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { site, readJourney } from '@/studio'
import { categories, categoryKey, journeyYears } from '@/utils/journey'
import Icon from '@/components/ReadingIcon.vue'

const route = useRoute()
const router = useRouter()
const entries = shallowRef([])
const loading = ref(true)
const failed = ref(false)
const filter = computed(() => categoryKey(route.query.type))
const years = computed(() => journeyYears(entries.value, filter.value))
const filters = { '': '全部', ...categories }

function select(type) {
  if (type !== filter.value) router.replace({ query: { ...route.query, type: type || undefined } })
}

async function load() {
  loading.value = true
  failed.value = false
  try {
    const data = await readJourney()
    if (!Array.isArray(data?.entries)) throw new Error('经历列表格式错误')
    entries.value = data.entries
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<template>
  <article class="journey page-width">
    <header>
      <div>
        <h1>毕业以后<span>。</span></h1>
        <p>从第一份工作开始，记下做过的项目、学到的东西，还有工作之外的日子。</p>
      </div>
    </header>
    <div class="topics" role="group" aria-label="筛选经历">
      <button v-for="(label, key) in filters" :key="key" type="button"
        :aria-pressed="key === filter" @click="select(key)">{{ label }}</button>
    </div>
    <p v-if="loading" class="state motion-loading" role="status"><span class="motion-busy" aria-hidden="true"></span> 正在读取经历…</p>
    <p v-else-if="failed" class="state" role="alert">经历暂时无法加载。<button type="button" @click="load">重新加载</button></p>
    <div v-else-if="!years.length" class="state" role="status">
      <template v-if="entries.length">暂时没有这类记录。<button type="button" @click="select('')">查看全部经历</button></template>
      <template v-else>
        <Icon name="book" />
        <h2>还没有公开的经历</h2>
        <router-link v-if="site.menu.includes('projects')" to="/projects">看看我的作品 <Icon name="right" /></router-link>
        <router-link v-if="site.menu.includes('archive')" to="/archive">阅读技术文章 <Icon name="right" /></router-link>
      </template>
    </div>
    <section v-for="[year, events] in years" v-else :key="year">
      <h2>{{ year }}</h2>
      <ol>
        <li v-for="(item, index) in events" :key="item.date + item.category + item.title + index">
          <time :datetime="item.date">{{ Number(item.date.slice(5)) }} 月</time>
          <span>{{ categories[item.category] }}</span>
          <h3>{{ item.title }}</h3>
          <p v-if="item.description">{{ item.description }}</p>
          <img v-if="item.image" :key="item.image" :src="item.image" :alt="item.title + '配图'"
            loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="$event.target.hidden = true">
          <router-link v-if="item.link?.startsWith('/')" :to="item.link">查看详情 <Icon name="right" /></router-link>
          <a v-else-if="item.link?.startsWith('https://')" :href="item.link" target="_blank" rel="noopener noreferrer">相关链接 ↗</a>
        </li>
      </ol>
    </section>
  </article>
</template>

<style scoped>
.journey { margin-block: var(--author-gap) 80px; overflow-wrap: anywhere; }
header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
h1, h2, h3, p, ol { margin:0; }
h1 { font-size:var(--author-title); letter-spacing:-.05em; line-height:1.3; }
h1 span { color:var(--spot); }
header p { color:var(--quiet); margin-top:12px; }
a, button { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:44px;
  border:0; background:none; text-decoration:none; color:inherit; font-size:14px; font-weight:550; }
a:hover, button:hover { color:var(--note); }
.topics { display:flex; gap:clamp(12px,3vw,34px); margin:36px 0 8px; border-bottom:1px solid var(--rule); flex-wrap:wrap; row-gap:0; }
.topics button { padding:0 1px; position:relative; min-width:44px; min-height:50px; color:var(--quiet); }
.topics button:is([aria-pressed=true],:hover) { color:var(--ink); }
.topics button[aria-pressed=true] { font-weight:650; }
.topics button::after { content:""; position:absolute; bottom:-1px; height:3px; inset-inline:0; background:var(--spot); transform:scaleX(0); }
.topics button[aria-pressed=true]::after { transform:scaleX(1); }
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .topics button::after { transition:transform .18s var(--motion-out); }
}
.state { padding:clamp(56px,9vw,110px) 0; text-align:center; color:var(--quiet); }
.state button { text-decoration:underline; text-underline-offset:4px; }
.state h2 { margin:12px 0; font-size:20px; color:var(--ink); }
.state > svg { width:44px; height:44px; stroke-width:1.2px; }
.state a { padding-inline:10px; }
section { display:grid; grid-template-columns:19% 1fr; }
section h2 { font-size:clamp(24px,3.6vw,40px); line-height:1; letter-spacing:-.05em;
  position:sticky; top:calc(100px + var(--author-nav-height)); align-self:start; margin-top:40px; font-variant-numeric:tabular-nums; }
ol { padding:0; list-style:none; min-width:0; }
li { position:relative; padding:42px 0 0 clamp(24px,4vw,54px); }
li::before { content:''; position:absolute; top:0; bottom:0; left:0; width:1px; background:var(--rule); }
section:first-of-type li:first-child::before { top:52px; }
li::after { content:''; position:absolute; top:49px; left:-5px; width:9px; height:9px; border-radius:50%;
  background:var(--paper); border:1px solid var(--quiet); box-shadow:0 0 0 5px var(--paper); }
section:first-of-type li:first-child::after { background:var(--spot); border-color:var(--ink); }
li > span, time { font-size:14px; color:var(--quiet); }
time { margin-right:16px; }
h3 { text-wrap:balance; margin-top:6px; font-size:clamp(20px,2.4vw,26px); }
li p { font-size:16px; line-height:1.95; white-space:pre-line; margin-top:10px; }
li img:not([hidden]) { display:block; max-width:100%; max-height:440px; border-radius:10px; margin-top:18px; }
li a { margin-top:8px; }
@media(max-width:600px) {
  .topics { gap:0; justify-content:space-between; margin-top:18px; }
  .topics button { font-size:13px; padding:0; }
  section { grid-template-columns:74px minmax(0,1fr); }
  section h2 { top:calc(78px + var(--author-nav-height)); margin-top:32px; font-size:21px; }
  li { padding:30px 0 0 18px; }
  li::after { top:37px; }
  section:first-of-type li:first-child::before { top:40px; }
  li p { font-size:15px; }
}
</style>
