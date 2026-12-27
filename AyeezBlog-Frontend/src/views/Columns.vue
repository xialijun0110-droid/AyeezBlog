<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageBack from '@/components/PageBack.vue'
import { site, studio } from '@/studio'
import { center, member, allowed, settings } from '@/center/member'
import { columnReading } from '@/utils/columnReading'
import { updatePageSeo } from '@/utils/seo'
import ColumnBook from '@/components/ColumnBook.vue'
import Icon from '@/components/ReadingIcon.vue'
import '@/assets/css/project-pages.css'

const route = useRoute()
const router = useRouter()
const volumes = ref(null)
const error = ref('')
const reverse = computed(() => route.query.order === 'desc')
function toggleOrder() {
  router.replace({ query: { ...route.query, order: reverse.value ? undefined : 'desc' } })
}
const personal = ref(null)
const syncError = ref('')
const busy = ref(false)
let revision = 0
let alive = true
const volume = computed(() => route.params.slug ? volumes.value?.find(v => v.slug===route.params.slug) : volumes.value?.[0])
const reading = computed(() => columnReading(volume.value?.chapters || [], personal.value?.progress || []))
const visible = computed(() => reverse.value ? [...reading.value.rows].reverse() : reading.value.rows)
const saved = computed(() => personal.value?.saved.includes(volume.value?.slug))
const link = row => ({ name:'PostDetail', params:{ id:row.id }, query:{ column:volume.value.slug } })
async function load() {
  error.value = ''
  try {
    volumes.value = await studio('columns')
  } catch (e) { error.value = e.message || '专栏加载失败' }
}
async function state() {
  const current = ++revision
  personal.value = null
  syncError.value = ''
  if (!member.value || !volume.value) return
  try {
    const value = await center('columns')
    if (current === revision) personal.value = value
  } catch (e) { if (current === revision) syncError.value = e.message || '阅读记录加载失败' }
}
async function bookmark() {
  if (busy.value || !personal.value) return
  busy.value = true
  const current = revision
  syncError.value = ''
  try {
    const result = await center('column', { slug:volume.value.slug, on:saved.value?'0':'1' })
    if (current === revision) personal.value.saved = result.saved
  } catch (e) { if (current === revision) syncError.value = e.message || '收藏失败' }
  finally { busy.value = false }
}
watch([volume, () => route.fullPath], ([item]) => {
  if (alive && item && route.name === 'Columns') {
    updatePageSeo({ title:item.name, description:item.description, canonicalPath:route.path })
  }
})
watch([volume, () => member.value?.id], state)
onMounted(load)
onBeforeUnmount(() => { alive = false; revision++ })
</script>
<template>
  <section class="project-page page-width columns">
    <PageBack class="back-link" :fallback="route.params.slug ? '/columns' : '/archive'"
      :fallback-label="route.params.slug ? $t('返回技术专栏') : $t('返回文章归档')" />
    <p v-if="error" class="status" role="alert">{{ $t(error) }}　<button @click="load">{{ $t('重试') }}</button></p>
    <p v-else-if="!volumes" class="status" role="status">{{ $t('正在读取专栏…') }}</p>
    <p v-else-if="!volume" class="status">{{ volumes.length?$t('专栏不存在或已下线'):$t('暂无已发布的专栏') }}　
      <router-link :to="volumes.length?'/columns':'/archive'">{{ volumes.length?$t('查看其他专栏'):$t('查看文章归档') }} ↗</router-link>
    </p>
    <template v-else>
      <nav v-if="volumes.length>1" :aria-label="$t('切换专栏')">
        <router-link v-for="item in volumes" :key="item.slug" :aria-current="item===volume?'page':undefined"
          :to="item === volume ? route.fullPath : { path:'/columns/'+item.slug, query:route.query }">{{ item.name }}</router-link>
      </nav>
      <header class="tile hero">
        <ColumnBook :name="volume.name" />
        <div class="copy">
          <p class="eyebrow">{{ site.displayName }}　{{ $t('/　技术专栏') }}</p>
          <h1>{{ volume.name }}</h1>
          <p class="summary">{{ volume.description || $t('从《') + volume.chapters[0].title + $t('》开始阅读。') }}</p>
          <p class="numbers">{{ $t('共') }} {{ visible.length }} {{ $t('篇　·　约') }} {{ reading.minutes }} {{ $t('分钟') }}</p>
          <div class="progress">
            <progress :value="reading.count" :max="visible.length" :aria-label="$t('专栏阅读进度')"></progress>
            <span v-if="member && !personal">{{ syncError?$t('记录不可用'):$t('正在同步…') }}</span>
            <span v-else-if="member">{{ $t('已读') }} {{ reading.count }} / {{ visible.length }} {{ $t('篇') }}</span>
            <span v-else>{{ $t('登录后同步进度') }}</span>
          </div>
          <div class="buttons">
            <router-link class="page-action primary" :to="link(reading.next)">
              {{ reading.count===visible.length ? $t('重新阅读') : reading.last?$t('继续阅读'):$t('开始阅读') }} →
            </router-link>
            <router-link v-if="!member" class="page-action" to="/account" :title="$t('登录后收藏专栏')">
              <Icon name="bookmark" />{{ $t('收藏专栏') }}
            </router-link>
            <button v-else-if="allowed('library') || saved" class="page-action" :aria-busy="busy" :disabled="busy || !personal" :aria-pressed="saved" @click="bookmark">
              <span v-if="busy" class="motion-busy" aria-hidden="true"></span><Icon v-else name="bookmark" />{{ saved?$t('已收藏'):$t('收藏专栏') }}
            </button>
          </div>
          <p v-if="syncError" role="alert">{{ $t(syncError) }} <button @click="state">{{ $t('重新同步') }}</button></p>
          <router-link v-else-if="member && settings.history!=='1'" class="pref" to="/account?tab=preferences">{{ $t('在阅读偏好中开启进度同步 ↗') }}</router-link>
        </div>
      </header>
      <div class="list-head">
        <h2>{{ $t('章节目录') }}</h2>
        <button type="button" @click="toggleOrder" :aria-label="$t('切换章节顺序')">{{ reverse?$t('倒序 ↑'):$t('正序 ↓') }}</button>
      </div>
      <ol>
        <li v-for="row in visible" :key="row.id" :class="{ current:reading.last && reading.next===row && !row.done }">
          <router-link :to="link(row)">
            <span class="number">{{ String(row.number).padStart(2,'0') }}</span>
            <strong>{{ row.title }}<small v-if="reading.last===row && !row.done">{{ $t('上次读到') }}</small></strong>
            <span class="duration"><Icon name="clock" />{{ row.minutes }} {{ $t('分钟') }}</span>
            <span :class="{done:row.done}" :aria-label="row.done?$t('已读'):$t('未读')"><Icon :name="row.done?'check':'circle'" /></span>
          </router-link>
        </li>
      </ol>
    </template>
  </section>
</template>
<style scoped>
.columns { margin-top:clamp(16px,2vw,30px); }
nav,.buttons,.progress,.duration,li span { display:flex; align-items:center; gap:14px; }
nav { overflow:auto; margin:0 0 16px; padding-bottom:6px; }
nav a { white-space:nowrap; color:var(--quiet); border-radius:8px; padding:6px 12px; }
nav [aria-current] { background:var(--track); color:var(--ink); }
.hero { padding:clamp(30px,3vw,44px) 6% clamp(30px,3vw,44px) 3%; display:grid; grid-template-columns:39% minmax(0,1fr); align-items:center; }
.eyebrow,.numbers,.progress,.pref { font-size:14px; color:var(--quiet); }
h1 { margin:12px 0 6px; }
.summary { font-size:16px; }
.numbers { margin-top:18px; }
.progress { gap:20px; margin:12px 0 24px; }
progress { width:0; flex:1; height:9px; appearance:none; border:0; border-radius:9px; background:var(--track); accent-color:var(--mint); overflow:hidden; }
progress::-webkit-progress-bar { background:var(--track); }
progress::-webkit-progress-value { background:var(--mint); border-radius:10px; }
progress::-moz-progress-bar { background:var(--mint); }
.buttons { gap:18px; flex-wrap:wrap; }
.buttons .page-action { padding-inline:24px; }
[aria-pressed=true] svg { fill:var(--spot); }
.pref,.copy [role=alert] { display:inline-block; margin-top:10px; font-size:13px; }
button { border:none; background:none; padding:0; min-height:38px; }
.list-head { margin:30px 0 12px; }
.list-head button,.number,.duration { color:var(--quiet); font-size:14px; }
ol { border-top:1px solid var(--hair); margin:0; padding:0; list-style:none; }
li { border-bottom:1px solid var(--line); }
li a { display:grid; grid-template-columns:44px minmax(0,1fr) 110px 24px; padding:14px 18px; align-items:center; gap:12px; min-height:56px; font-size:17px; }
li a { transition:background-color .14s; }
li a:is(:hover,:focus-visible) { background:var(--panel); }
.list-head button:is(:hover,:focus-visible) { color:var(--ink); }
li strong { font-weight:550; }
.number { font-variant-numeric:tabular-nums; }
.duration { gap:8px; }
.done { color:var(--mint); }
.current { background:color-mix(in srgb,var(--spot) 10%,transparent); box-shadow:inset 3px 0 var(--spot); }
small { display:inline-block; margin-left:14px; color:var(--note); font-size:13px; }
@media(max-width:850px) {
  .hero { grid-template-columns:35% minmax(0,1fr); padding-inline:0 4%; }
  .buttons .page-action { padding-inline:15px; }
}
@media(max-width:650px) {
  .hero { grid-template-columns:100%; padding:24px 16px 20px; text-align:center; gap:24px; }
  .summary { font-size:14px; }
  .eyebrow,.numbers,.progress { font-size:13px; }
  h1 { font-size:24px; margin:6px 0; }
  .numbers { margin-top:12px; }
  .progress { margin:8px 0 16px; }
  .buttons { display:grid; gap:10px; grid-template-columns:1fr 1fr; }
  .buttons .page-action { font-size:14px; padding:8px 4px; gap:6px; }
  .list-head { margin-top:20px; }
  li a { grid-template-columns:24px minmax(0,1fr) 22px; padding:12px 8px; gap:3px 9px; font-size:15px; }
  .number { grid-row:1/3; align-self:start; }
  .duration { grid-row:2; grid-column:2; font-size:12px; }
  li a span:last-child { grid-row:1/3; grid-column:3; }
}
</style>
