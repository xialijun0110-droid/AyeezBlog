<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'
import { fetchLogs } from '@/api'
import { sectionEnabled, site, studio } from '@/studio'
import { updatePageSeo } from '@/utils/seo'
import { usePosterMotion } from '@/usePosterMotion'
import ResumeProjectCover from '@/components/ResumeProjectCover.vue'
import ToolProjectCover from '@/tools/ToolProjectCover.vue'
import { toolProject } from '@/tools/projects'
import Icon from '@/components/ReadingIcon.vue'
import PageBack from '@/components/PageBack.vue'
import '@/assets/css/project-pages.css'

const route = useRoute()
const posterEvents = usePosterMotion()
const card = ref(null)
const error = ref('')
const tab = ref('项目介绍')
const slide = ref(0)
const failed = ref(false)
const copied = ref(false)
const shareUrl = ref('')
const logs = ref(null)
const logError = ref('')
const logBusy = ref(false)
let alive = true
let copyTimer
const detail = computed(() => card.value?.detail || {})
const tabs = computed(() => detail.value.retrospective?.trim()
  ? ['项目介绍','技术架构','项目复盘','更新日志']
  : ['项目介绍','技术架构','更新日志'])
const tool = computed(() => toolProject(route.params.key))
const images = computed(() => {
  const screens = detail.value.screenshots || []
  // 内置作品的首图为响应式插画，后面才是界面截图。
  if (tool.value) return [null, ...screens]
  return [...new Set([card.value?.cover, ...screens].filter(Boolean))]
})
const home = computed(() => card.value?.path === '/')
const intro = computed(() => {
  const text = card.value.description
  if (detail.value.overview) return { lead:text, body:detail.value.overview }
  const first = text.indexOf('。') + 1
  return first && first < text.length ? { lead:text.slice(0,first), body:text.slice(first) } : { lead:'',body:text }
})
const tools = computed(() => home.value ? site.showcase.cards.filter(item =>
  ['/explore','/archive','/albums/covers'].includes(item.path)) : [])
const groups = computed(() => {
  const rows = new Map()
  for (const tag of card.value.techStack || []) {
    const name = /^(vue|vite|react|typescript|javascript|nuxt|css|html|angular|next)/i.test(tag) ? '前端'
      : /^(mysql|redis|mongo|postgres|sqlite|mybatis|jpa|oracle)/i.test(tag) ? '数据'
      : /^(java|spring|go\b|python|node|express|nestjs|php|django|rust|kotlin)/i.test(tag) ? '后端' : '其他'
    if (!rows.has(name)) rows.set(name, [])
    rows.get(name).push(tag)
  }
  return [...rows]
})

async function load() {
  error.value = ''
  try {
    card.value = tool.value ?? await studio('project?key=' + encodeURIComponent(route.params.key))
    if (alive) updatePageSeo({ localize: Boolean(tool.value), title: card.value.name, description: card.value.description, canonicalPath: route.path })
  } catch (e) { error.value = e.message || '项目加载失败' }
}
async function changeTab(name) {
  tab.value = name
  if (name !== '更新日志' || !home.value || detail.value.changes || logs.value || logBusy.value) return
  logBusy.value = true
  logError.value = ''
  try {
    const result = await fetchLogs()
    if (result.code !== 200 || !Array.isArray(result.data)) throw new Error()
    logs.value = result.data
  } catch { logError.value = '更新日志加载失败' }
  finally { logBusy.value = false }
}
async function share() {
  try {
    await navigator.clipboard.writeText(location.href)
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => { copied.value = false }, 2200)
  } catch { shareUrl.value = location.href }
}
function go(index) {
  failed.value = false
  slide.value = (index + images.value.length) % images.value.length
}
onMounted(load)
onBeforeUnmount(() => { alive = false; clearTimeout(copyTimer) })
</script>

<template>
  <section class="project-page page-width detail">
    <div class="back-link"><PageBack fallback="/projects" :fallback-label="$t('返回项目展示')" /><span v-if="card"> /　{{ tool ? $t(card.name) : card.name }}</span></div>
    <p v-if="error" class="status" role="alert">{{ $t(error) }}　<button @click="load">{{ $t('重试') }}</button></p>
    <p v-else-if="!card" class="status" role="status">{{ $t('正在加载项目…') }}</p>
    <template v-else>
      <header class="intro">
        <div>
          <div class="title"><h1>{{ tool ? $t(card.name) : card.name }}</h1>
            <span v-if="detail.status || home">{{ (tool ? $t(detail.status) : detail.status) || $t('本站项目') }}</span>
          </div>
          <p v-if="intro.lead">{{ intro.lead }}</p>
        </div>
        <div class="actions">
          <router-link v-if="card.path.startsWith('/')" class="page-action primary" :to="card.path">{{ $t('在线体验 ↗') }}</router-link>
          <a v-else class="page-action primary" :href="card.path" target="_blank" rel="noopener noreferrer">{{ $t('在线体验 ↗') }}</a>
          <button v-if="sectionEnabled('sharing')" class="page-action copy" :aria-label="$t('复制项目链接')" :title="$t('复制项目链接')" @click="share">
            <Icon :name="copied ? 'check' : 'share'" /><span v-if="copied" role="status">{{ $t('已复制') }}</span>
          </button>
        </div>
      </header>
      <input v-if="shareUrl" :aria-label="$t('手动复制链接')" :value="shareUrl" readonly @focus="$event.target.select()">
      <div v-if="images.length" class="gallery tile" @keydown.left="go(slide - 1)" @keydown.right="go(slide + 1)">
        <ToolProjectCover v-if="tool && slide === 0" :kind="tool.kind" detail v-on="posterEvents" />
        <img v-else-if="!failed" :key="slide" :class="{ screen: tool }" :src="images[slide]" :alt="(tool ? $t(card.name) : card.name) + $t(' 展示图 ') + (slide+1)" @error="failed=true">
        <p v-else>{{ $t('图片加载失败') }}　<button @click="failed=false">{{ $t('重试') }}</button></p>
        <template v-if="images.length > 1">
          <button class="prev" :aria-label="$t('上一张')" @click="go(slide-1)"><Icon name="left" /></button>
          <button class="next" :aria-label="$t('下一张')" @click="go(slide+1)"><Icon name="right" /></button>
          <div class="dots">
            <button v-for="(_,i) in images" :key="i" :aria-label="$t(`第 ${i+1} 张`, `Image ${i+1}`)" :aria-pressed="slide===i" @click="go(i)"></button>
          </div>
        </template>
      </div>
      <div v-else-if="card.icon === 'resume'" class="gallery tile cat-poster" v-on="posterEvents">
        <ResumeProjectCover />
      </div>
      <nav :aria-label="$t('项目详情')">
        <button v-for="name in tabs" :key="name" :aria-pressed="tab===name" @click="changeTab(name)">{{ $t(name) }}</button>
      </nav>
      <div class="layout">
        <section v-if="tab==='项目介绍'">
          <h2>{{ $t('关于项目') }}</h2>
          <p class="body">{{ intro.body || $t('暂无详细介绍') }}</p>
          <router-link class="feature" v-for="tool in tools" :key="tool.path" :to="tool.path">
            <span><Icon :name="tool.path==='/explore'?'search':'book'" /></span>
            <div><strong>{{ tool.name }}</strong><p>{{ tool.description }}</p></div>
          </router-link>
        </section>
        <section v-else-if="tab==='技术架构'">
          <h2>{{ $t('技术架构') }}</h2>
          <p v-if="detail.architecture" class="body">{{ detail.architecture }}</p>
          <div class="layers" v-else-if="groups.length">
            <div v-for="[name,tags] in groups" :key="name"><strong>{{ $t(name) }}</strong><span v-for="tag in tags" :key="tag">{{ tag }}</span></div>
          </div>
          <p v-else>{{ $t('暂未发布架构说明') }}</p>
        </section>
        <section v-else-if="tab==='项目复盘'" :aria-label="$t('项目复盘')">
          <p class="body">{{ detail.retrospective }}</p>
        </section>
        <section v-else>
          <h2>{{ $t('更新日志') }}</h2>
          <p v-if="detail.changes" class="body">{{ detail.changes }}</p>
          <p v-else-if="logBusy" role="status">{{ $t('正在加载日志…') }}</p>
          <p v-else-if="logError" role="alert">{{ $t(logError) }}　<button @click="changeTab(tab)">{{ $t('重试') }}</button></p>
          <p v-else-if="!logs?.length">{{ $t('暂无更新记录') }}</p>
          <article v-else v-for="log in logs" :key="log.version">
            <strong>{{ log.version }}　{{ log.date }}</strong><p v-for="(item,i) in log.changes" :key="i">{{ item }}</p>
          </article>
        </section>
        <aside v-if="groups.length && tab!=='技术架构'" class="tile">
          <h3><Icon name="stack" />{{ $t('技术栈') }}</h3>
          <dl><div v-for="[name,tags] in groups" :key="name"><dt>{{ $t(name) }}</dt><dd>{{ tags.join('　·　') }}</dd></div></dl>
        </aside>
      </div>
    </template>
  </section>
</template>
<style scoped>
.detail { margin-top:clamp(18px,2vw,30px); }
button { background:none; border:0; padding:0; }
.intro,.title,.actions,.feature,h3,nav { display:flex; align-items:center; gap:16px; }
.intro { justify-content:space-between; margin-bottom:24px; }
.intro p { margin-top:8px; max-width:780px; }
.title { flex-wrap:wrap; gap:6px 22px; }
.title span { font-size:14px; color:var(--quiet); }
.title span::before { content:''; display:inline-block; border-radius:50%; width:8px; height:8px; background:var(--mint); margin-right:10px; }
.actions { flex:none; gap:12px; }
.actions .copy { padding:10px; position:relative; }
.copy span { position:absolute; top:-30px; white-space:nowrap; font-size:13px; }
input { width:100%; }
.gallery { position:relative; display:grid; place-items:center; height:clamp(220px,21vw,320px); }
.gallery img { width:100%; height:100%; object-fit:cover; object-position:50% 48%; position:absolute; }
.gallery .screen { object-fit:contain; padding:2px min(12vw,58px); }
.gallery button { display:grid; place-items:center; color:white; }
.next,.prev { position:absolute; width:44px; height:44px; background:#10172083; border:1px solid #ffffff53; border-radius:50%; }
.next { right:20px; }
.prev { left:20px; }
.dots { position:absolute; bottom:0; display:flex; }
.dots button { height:38px; padding:6px; }
.dots button::after { content:''; width:9px; height:9px; background:#ffffff97; box-shadow:0 1px 4px #0005; border-radius:10px; }
.dots [aria-pressed=true]::after { width:25px; background:white; }
nav { gap:clamp(20px,4vw,48px); margin:16px 0 30px; border-bottom:1px solid var(--hair); }
nav button { color:var(--quiet); font-size:16px; font-weight:550; padding:14px 0; border-bottom:3px solid transparent; margin-bottom:-1px; }
nav [aria-pressed=true] { color:var(--ink); border-color:currentColor; }
.layout { display:grid; grid-template-columns: minmax(0,1.5fr) minmax(280px,1fr); align-items:start; gap:clamp(32px,7vw,96px); }
.layout section:only-child { grid-column:1/-1; }
h2 { margin-bottom:12px; }
.body { white-space:pre-line; overflow-wrap:anywhere; margin-bottom:12px; line-height:1.85; }
.feature, article { padding:16px 0; border-bottom:1px solid var(--line); }
.feature span { display:grid; flex:none; place-items:center; width:48px; height:48px; background:var(--panel); border:1px solid var(--line); border-radius:12px; font-size:21px; }
.feature:hover span { color:var(--note); }
.feature strong { font-size:17px; }
.feature p { margin-top:3px; font-size:14px; }
aside { padding:20px 28px 8px; }
h3 { margin:0; font-size:18px; gap:12px; padding-bottom:18px; }
dl,dd { margin:0; }
dl div,.layers div { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:15px 0; border-top:1px solid var(--line); }
dt,.layers strong { min-width:22%; }
dd { color:var(--quiet); flex:1; }
.layers span { padding:7px 14px; background:var(--panel); border:1px solid var(--line); border-radius:8px; }
@media(max-width:740px) {
  .intro { align-items:start; flex-direction:column; }
  .actions { width:100%; }
  .actions .primary { flex:1; }
  .gallery { height:clamp(150px,48vw,240px); }
  .next { right:10px; } .prev { left:10px; }
  .layout { grid-template-columns:1fr; gap:22px; }
  nav { justify-content:space-between; margin-bottom:20px; gap:0 clamp(4px,2vw,14px); flex-wrap:wrap; }
  nav button { font-size:clamp(14px,4vw,15px); }
  aside { padding:18px 18px 6px; }
}
</style>
