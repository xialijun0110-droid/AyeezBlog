<script setup>
import { monthLabel } from '@/i18n/index.js'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { site, readJourney } from '@/studio'
import { categories, categoryKey, journeyYears } from '@/utils/journey'
import { motionEnabled, reveal } from '@/utils/motion'
import Icon from '@/components/ReadingIcon.vue'

const route = useRoute()
const router = useRouter()
const entries = shallowRef([])
const loading = ref(true)
const failed = ref(false)
const filter = computed(() => categoryKey(route.query.type))
const hasPublished = computed(() => entries.value.some(item => item.published === true))
const years = computed(() => journeyYears(entries.value, filter.value))
const filters = { '': '全部', ...categories }
const results = ref(null)

// 筛选会移除年份和条目。记住已经进入视口的原始记录，切回全部时直接显示终态。
const seen = new Set()
const vMilestone = {
  mounted(el, { value }) {
    if (seen.has(value)) el.classList.add('visited')
    else reveal.mounted(el)
  },
  beforeUnmount(el, { value }) {
    if (el.classList.contains('motion-revealed')) seen.add(value)
    reveal.unmounted(el)
  },
}

watch(filter, (_, previous, onCleanup) => {
  if (route.name !== 'Journey' || !results.value?.animate || !motionEnabled()) return
  const fade = results.value.animate([{ opacity: .8 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' })
  onCleanup(() => fade.cancel())
}, { flush: 'post' })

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
        <h1>{{ $t('毕业以后') }}<span>{{ $t('。', '.') }}</span></h1>
        <p>{{ $t('从第一份工作开始，记下做过的项目、学到的东西，还有工作之外的日子。') }}</p>
      </div>
    </header>
    <div v-if="hasPublished" class="topics" role="group" :aria-label="$t('筛选经历')">
      <button v-for="(label, key) in filters" :key="key" type="button"
        :aria-pressed="key === filter" @click="select(key)">{{ key === 'work' ? $t(label, 'Work') : $t(label) }}</button>
    </div>
    <p v-if="loading" class="state motion-loading" role="status"><span class="motion-busy" aria-hidden="true"></span> {{ $t('正在读取经历…') }}</p>
    <p v-else-if="failed" class="state" role="alert">{{ $t('经历暂时无法加载。') }}<button type="button" @click="load">{{ $t('重新加载') }}</button></p>
    <div v-else-if="!years.length" ref="results" class="state" role="status">
      <template v-if="hasPublished">{{ $t('暂时没有这类记录。') }}<button type="button" @click="select('')">{{ $t('查看全部经历') }}</button></template>
      <template v-else>
        <Icon name="book" />
        <h2>{{ $t('还没有公开的经历') }}</h2>
        <router-link v-if="site.menu.includes('projects')" to="/projects">{{ $t('看看我的作品') }} <Icon name="right" /></router-link>
        <router-link v-if="site.menu.includes('archive')" to="/archive">{{ $t('阅读技术文章') }} <Icon name="right" /></router-link>
      </template>
    </div>
    <div v-else ref="results" class="timeline">
      <section v-for="[year, events] in years" :key="year">
        <h2 v-milestone="year">{{ year }}</h2>
        <ol>
          <li v-for="(item, index) in events" :key="item.date + item.category + item.title + index" v-milestone="item">
            <time :datetime="item.date">{{ monthLabel(Number(item.date.slice(5))) }}</time>
            <span>{{ $t(categories[item.category]) }}</span>
            <h3>{{ item.title }}</h3>
            <p v-if="item.description">{{ item.description }}</p>
            <img v-if="item.image" :key="item.image" :src="item.image" :alt="item.title + $t('配图')"
              loading="lazy" decoding="async" referrerpolicy="no-referrer"
              @load="$event.target.classList.add('loaded')" @error="$event.target.hidden = true">
            <router-link v-if="item.link?.startsWith('/')" :to="item.link">{{ $t('查看详情') }} <Icon name="right" /></router-link>
            <a v-else-if="item.link?.startsWith('https://')" :href="item.link" target="_blank" rel="noopener noreferrer">{{ $t('相关链接 ↗') }}</a>
          </li>
        </ol>
      </section>
    </div>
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
section h2::after { content:''; display:block; width:1.15em; height:3px; margin-top:10px; border-radius:2px; background:var(--spot); }
ol { padding:0; list-style:none; min-width:0; }
li { position:relative; padding:42px 0 0 clamp(24px,4vw,54px); }
li::before { content:''; position:absolute; top:0; bottom:0; left:0; width:1px; background:var(--rule); }
section:first-of-type li:first-child::before { top:52px; }
li::after { content:''; position:absolute; top:49px; left:-5px; width:9px; height:9px; border-radius:50%;
  background:var(--paper); border:1px solid var(--quiet); box-shadow:0 0 0 5px var(--paper); }
section:first-of-type li:first-child::after, li:is(.motion-revealed,.visited,:focus-within)::after {
  background:var(--spot); border-color:var(--ink);
}
li:is(.motion-revealed,.visited)::before { background:color-mix(in srgb, var(--spot) 45%, var(--rule)); }
@keyframes draw-axis { from { transform:scaleY(0); } }
@keyframes draw-year { from { transform:scaleX(0); } }
@keyframes light-point { from { transform:scale(.68); background:var(--paper); } }
@keyframes focus-photo { from { opacity:.7; filter:blur(3px); } }
@media screen and (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .timeline {
    /* 沿用站内首次可见检测，仅动画装饰线和圆点，正文和吸顶年份不位移。 */
    & .motion-revealed { animation:none; }
    & h2.motion-revealed::after { transform-origin:left; animation:draw-year .34s var(--motion-out); }
    & li.motion-revealed::before { transform-origin:top; animation:draw-axis .44s var(--motion-out); }
    & li.motion-revealed::after { animation:light-point .26s var(--motion-pop) 70ms backwards; }
    & li.motion-revealed img.loaded { animation:focus-photo .34s var(--motion-out); }
  }
}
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
