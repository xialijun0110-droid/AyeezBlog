<template>
  <section ref="feed" class="feed" :aria-label="$t('近期文章')" :style="{ minHeight: reservedHeight }">
    <header>
      <h2>{{ $t('近期文章') }}</h2>
      <router-link v-if="site.menu.includes('explore')" to="/explore"><Icon name="search" /> {{ $t('搜索与问答') }}</router-link>
      <router-link v-if="site.menu.includes('archive')" to="/archive">{{ $t('文章归档') }} <Icon name="right" /></router-link>
    </header>
    <div class="filters" role="group" :aria-label="$t('筛选文章')">
      <button v-for="filter in filters" :key="filter.label" type="button"
        :aria-pressed="filter === selected" @click="select(filter)">
        {{ filter === filters[0] || filter === filters[1] ? $t(filter.label) : filter.label }}<span v-if="filter === filters[0] && allCount !== null">({{ allCount }})</span>
      </button>
    </div>
    <p v-if="isLoading && !posts.length" class="motion-loading" role="status"><span class="motion-busy" aria-hidden="true"></span> {{ $t('文章加载中…') }}</p>
    <p v-else-if="error" role="alert">{{ $t('文章加载失败，') }}<button type="button" @click="loadPosts">{{ $t('重新加载') }}</button></p>
    <p v-else-if="!posts.length" role="status">
      {{ selected === filters[0] ? $t('这里还没有文章。') : $t('该分类下暂无文章。') }}
      <router-link v-if="selected.topic === site.showcase.projectTopic" to="/open-source">{{ $t('查看 GitHub 项目 ↗') }}</router-link>
    </p>
    <div v-else class="posts" :aria-busy="isLoading">
      <router-link v-for="(post, index) in posts" :key="post.id" class="post" data-no-trail
        :to="{ name: 'PostDetail', params: { id: post.id } }">
        <div class="cover">
          <PostCover v-if="post.cover || post.fallbackCover" :src="post.cover || post.fallbackCover"
            :native-lazy="index < nearbyCoverCount && post.cover?.startsWith('/api/media/images/')"
            @error="useFallback(post)" />
          <div v-else class="typographic" aria-hidden="true">
            <img :src="$site.logo || '/mark.svg'" alt="" width="36" height="36" />
          </div>
        </div>
        <div class="summary">
          <div class="text">
            <h3>
              <small v-for="badge in post.cardBadges" :key="badge.key" :class="badge.className">{{ $t(badge.label) }}</small>
              {{ post.title }}
            </h3>
            <p v-if="post.description || post.category">{{ post.description || post.category }}</p>
          </div>
          <time v-if="post.date">{{ displayDate(post.date, $locale) }}</time>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 15L15 5M15 5H7.5M15 5V12.5" />
          </svg>
        </div>
      </router-link>
    </div>
    <PostPager v-if="!error" :page="currentPage" :total-pages="totalPages" :loading="isLoading" @change="turn" />
  </section>
</template>

<script setup>
import { computed, ref, shallowRef, onBeforeUnmount, onMounted, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { fetchHomePage, fetchAlbums, fetchAlbumById, takeHomeFeed } from '@/api'
import { locale } from '@/i18n/index.js'
import PostCover from './PostCover.vue'
import PostPager from './PostPager.vue'
import Icon from './ReadingIcon.vue'
import { getPostCardBadges } from '@/utils/postCardBadges'
import { displayDate, homeFeedHeight } from '@/utils/portfolio'
import { site } from '../studio'
import { getLenis } from '@/plugins/smoothScroll'

const filters = [
  { label: '全部' },
  { label: '推荐', featured: true },
  ...site.showcase.filters,
]
// 只在当前历史记录中保留筛选。主动点击首页时仍从全部文章开始。
const { position, current, homeFeed: saved, homeFeedSize } = history.state ?? {}
const selected = shallowRef(filters.find(item => item.label === saved?.label) || filters[0])
const feed = ref(null)
// 仅让浏览器低优先级预取约半屏的本地封面，避免首次滑进列表时集中挂载和请求图片。
const nearbyCoverCount = 4
// 短列表原有的占位高度也影响下方技术栈位置，返回时在首帧恢复，仍由当前视口高度封顶。
const reservedPixels = ref(selected.value !== filters[0] && Number.isFinite(saved?.reservedPixels)
  ? saved.reservedPixels : 0)
const posts = ref([])
const allCount = ref(saved?.total ?? null)
const validPage = Number.isSafeInteger(saved?.page) && saved.page > 0
const currentPage = ref(validPage && selected.value.label === saved.label ? saved.page : 1)
function feedContext() {
  return { width: window.innerWidth, locale: locale.value, label: selected.value.label, page: currentPage.value }
}
const loadingHeight = ref(homeFeedHeight(homeFeedSize, feedContext()))
const reservedHeight = computed(() => {
  if (loadingHeight.value > reservedPixels.value) return `${loadingHeight.value}px`
  return reservedPixels.value > 0 ? `min(${reservedPixels.value}px, 100svh)` : ''
})
const totalPages = ref(1)
const error = ref(false)
const isLoading = ref(true)
let serverPageSize
let requestNo = 0
let coverPool = []
let coversTask
let feedResize
let sizeTimer

// 高度与筛选独立保存，默认「全部」第一页仍可使用首页预取。
function rememberSize() {
  clearTimeout(sizeTimer)
  const state = history.state
  if (isLoading.value || !feed.value || !state || state.position !== position || state.current !== current) return
  const previous = state.homeFeedSize
  if (error.value) {
    if (previous) history.replaceState({ ...state, homeFeedSize: null }, '')
    return
  }
  const context = feedContext()
  const height = feed.value.getBoundingClientRect().height
  if (height > 0 && homeFeedHeight(previous, context) !== height) {
    history.replaceState({ ...state, homeFeedSize: { ...context, height } }, '')
  }
}

// 加载时立即跟随布局切换，连续缩放结束后才测量。主动离开时提前保存最后一次尺寸。
function onFeedResize() {
  if (isLoading.value) {
    if (requestNo === 1) loadingHeight.value = homeFeedHeight(homeFeedSize, feedContext())
    return
  }
  clearTimeout(sizeTimer)
  sizeTimer = setTimeout(rememberSize, 120)
}
watch(isLoading, rememberSize, { flush: 'post' })
watch(locale, onFeedResize, { flush: 'post' })
onBeforeRouteLeave(rememberSize)
// 带查询参数的首页点击站标时，路由复用同一条记录，首页组件却会按新地址重建。
onBeforeRouteUpdate(rememberSize)

// 浏览器前进、后退时，离开守卫读到的已是目标记录。筛选、翻页或接口校正页码时就保存到当前项。
watch([selected, currentPage, allCount, reservedPixels], ([filter, page, total, pixels]) => {
  const state = history.state
  if (!state || state.position !== position || state.current !== current) return
  const homeFeed = filter === filters[0] && page === 1 ? null
    : { label: filter.label, page, total, reservedPixels: pixels }
  if (homeFeed || state.homeFeed) history.replaceState({ ...state, homeFeed }, '')
})

function select(filter) {
  if (selected.value === filter && !error.value) return
  // 只保留现在可见的高度，防止结果变少时浏览器把筛选栏推到屏幕下方。
  const { top, height } = feed.value.getBoundingClientRect()
  reservedPixels.value = Math.min(height, Math.max(0, window.innerHeight - top))
  selected.value = filter
  currentPage.value = 1
  loadPosts()
}

function turn(page) {
  currentPage.value = page
  loadPosts()
  const scroller = getLenis()
  if (scroller) scroller.scrollTo(feed.value)
  else feed.value.scrollIntoView()
}

async function loadPosts() {
  const request = ++requestNo
  if (request > 1) loadingHeight.value = 0
  isLoading.value = true
  error.value = false
  try {
    const result = await fetchHomePage(currentPage.value, selected.value, {
      initial: request === 1 ? takeHomeFeed() : null, serverPageSize,
    })
    if (request !== requestNo) return
    const { rows, total } = result
    serverPageSize = result.serverPageSize
    currentPage.value = result.page
    totalPages.value = result.totalPages
    const all = selected.value === filters[0]
    if (all) {
      allCount.value = total
      reservedPixels.value = 0
    }
    posts.value = rows.map(post => {
      return {
        ...post,
        cardBadges: getPostCardBadges(post),
        date: displayDate(post.updateTime) ? post.updateTime : post.createTime,
        fallbackCover: pickCover(post.id),
      }
    })
    if (posts.value.some(post => !post.cover)) ensureCovers()
  } catch {
    if (request === requestNo) {
      reservedPixels.value = 0
      error.value = true
    }
  } finally {
    if (request === requestNo) {
      loadingHeight.value = 0
      isLoading.value = false
    }
  }
}

function useFallback(post) {
  if (post.cover) {
    post.cover = ''
    ensureCovers()
  } else post.fallbackCover = ''
}

// 同一篇文章换页、换分类后仍使用同一张相册封面。
function pickCover(id) {
  if (!coverPool.length) return ''
  let hash = 0
  for (const char of String(id)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return coverPool[hash % coverPool.length]
}

function ensureCovers() {
  coversTask ??= loadCovers()
  return coversTask
}

async function loadCovers() {
  try {
    const { data } = await fetchAlbums()
    const album = data?.find(item => Number(item.defaultCoverSource) === 1)
    if (!album) return
    const detail = await fetchAlbumById(album.id)
    const photos = detail.data?.photos?.map(photo => photo.imageUrl) || []
    coverPool = [...new Set([...photos, ...(album.coverImages || [])].filter(url => typeof url === 'string' && url))]
    for (const post of posts.value) post.fallbackCover = pickCover(post.id)
  } catch (err) {
    console.error('加载默认封面相册失败:', err)
  }
}

onMounted(() => {
  loadPosts()
  if (typeof ResizeObserver !== 'undefined') {
    feedResize = new ResizeObserver(onFeedResize)
    feedResize.observe(feed.value)
  }
})
onBeforeUnmount(() => {
  requestNo++
  clearTimeout(sizeTimer)
  feedResize?.disconnect()
})
</script>

<style scoped>
header, header a, .filters, .post, .summary { display:flex; align-items:center; }
header { gap:22px; }
h2 { margin:0 auto 0 0; font-size:clamp(22px,2.2vw,28px); letter-spacing:-.03em; }
header a, .post { text-decoration:none; }
header a { gap:3px; min-height:44px; font-size:14px; color:var(--quiet); }
header a:hover { color:var(--ink); }
.filters { flex-wrap:wrap; gap:0 24px; margin-top:10px; border-bottom:1px solid var(--thin); }
button { background:none; border:none; color:var(--quiet); font-size:14px; padding:0; min-height:44px; }
button:is(:hover,[aria-pressed=true]) { color:var(--ink); }
button[aria-pressed=true] { font-weight:600; box-shadow:inset 0 -3px var(--spot); }
button span { margin-left:5px; font-size:12px; }
.feed > p { padding:40px 0; text-align:center; color:var(--quiet); }
.posts[aria-busy=true] { opacity:.68; }
.posts { margin-top:16px; }
.feed .posts .post {
  position:relative;
  min-width:0;
  gap:20px;
  padding:14px 20px 14px 14px;
  border-radius:20px;
  background:var(--base);
}
.post:not(:focus-visible), .summary svg { outline:1px solid var(--rule); }
.post + .post { margin-top:12px; }
.cover { flex:none; width:128px; aspect-ratio:1.6; border-radius:12px; background:var(--wash); overflow:clip; }
.cover img { display:block; width:100%; height:100%; object-fit:cover; }
.typographic { height:100%; display:grid; place-items:center; background:var(--tint); }
.typographic img { width:34px; height:34px; }
.summary { min-width:0; flex:1; gap:22px; }
.text { flex:1; min-width:0; }
h3 { margin:0; font-size:18px; font-weight:600; overflow-wrap:anywhere; }
.text p { margin:5px 0 0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; color:var(--quiet); font-size:14px; }
time { color:var(--quiet); font:13px var(--mono); }
.summary svg { flex:none; width:28px; height:28px; padding:4px; border-radius:50%; color:var(--quiet); pointer-events:none; }
.post:is(:hover,:focus-visible) .summary svg { color:var(--note); }
@media (prefers-contrast:more), (forced-colors:active) {
  .post:not(:focus-visible), .summary svg { outline-color:var(--ink); }
}
small { display:inline-block; vertical-align:middle; padding:0 6px; margin-right:5px; background:var(--tint);
  color:var(--ink); border-radius:4px; font-size:12px; line-height:22px; font-weight:500; }
.post-badge--pinned { background:var(--spot); color:var(--spot-ink,#191918); }
@media (max-width:740px) {
  header, .filters { gap:0 14px; }
  header a, button { font-size:13px; }
  .feed .posts .post { padding:10px; gap:12px; border-radius:17px; }
  .cover { width:88px; aspect-ratio:1.25; }
  .summary { display:block; }
  h3 { font-size:15px; }
  .text p, .summary svg { display:none; }
  time { font-size:12px; }
}
@media (max-width: 400px) {
  header:lang(en):has(a + a) { flex-wrap: wrap; row-gap: 4px; }
  header:lang(en):has(a + a) h2 { flex-basis: 100%; }
}
</style>
