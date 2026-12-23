<template>
  <section ref="feed" class="feed" aria-label="近期文章" :style="{ minHeight: reservedHeight }">
    <header>
      <h2>近期文章</h2>
      <router-link to="/explore">搜索文章 · AI 问答 ↗</router-link>
    </header>
    <div class="filters" role="group" aria-label="筛选文章">
      <button v-for="filter in filters" :key="filter.label" type="button"
        :aria-pressed="filter === selected" @click="select(filter)">
        {{ filter.label }}<span v-if="filter === filters[0] && allCount !== null">({{ allCount }})</span>
      </button>
    </div>
    <p v-if="isLoading && !posts.length" role="status">文章加载中…</p>
    <p v-else-if="error" role="alert">文章加载失败，<button type="button" @click="loadPosts">重新加载</button></p>
    <p v-else-if="!posts.length" role="status">
      {{ selected === filters[0] ? '这里还没有文章。' : '该分类下暂无文章。' }}
      <router-link v-if="selected.topic === site.showcase.projectTopic" to="/open-source">查看 GitHub 项目 ↗</router-link>
    </p>
    <TransitionGroup v-else tag="div" class="posts" name="card" :aria-busy="isLoading">
      <router-link v-for="post in posts" :key="post.id" class="post"
        :to="{ name: 'PostDetail', params: { id: post.id } }">
        <div class="meta" aria-hidden="true">
          <span>- Article -</span><span>({{ post.number }})</span>
        </div>
        <div class="cover">
          <PostCover v-if="post.cover || post.fallbackCover" :src="post.cover || post.fallbackCover"
            @error="useFallback(post)" />
          <div v-else class="typographic" aria-hidden="true">
            <img :src="$site.logo || '/mark.svg'" alt="" width="36" height="36" />
            <strong>{{ post.title }}</strong>
          </div>
        </div>
        <div class="summary">
          <div class="text">
            <h3>
              <small v-for="badge in post.cardBadges" :key="badge.key" :class="badge.className">{{ badge.label }}</small>
              {{ post.title }}
            </h3>
            <p>{{ post.description || post.dateLabel || '暂无描述' }}</p>
          </div>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 15L15 5M15 5H7.5M15 5V12.5" />
          </svg>
        </div>
      </router-link>
    </TransitionGroup>
    <nav v-if="totalPages > 1 && !error" aria-label="文章翻页">
      <button type="button" :disabled="isLoading || currentPage === 1" @click="turn(-1)">上一页</button>
      {{ currentPage }} / {{ totalPages }}
      <button type="button" :disabled="isLoading || currentPage >= totalPages" @click="turn(1)">下一页</button>
    </nav>
  </section>
</template>

<script setup>
import { ref, shallowRef, onMounted } from 'vue'
import { fetchPosts, fetchAlbums, fetchAlbumById, HOME_PAGE_SIZE, takeHomeFeed } from '@/api'
import PostCover from './PostCover.vue'
import { getPostCardBadges } from '@/utils/postCardBadges'
import { displayDate } from '@/utils/portfolio'
import { site } from '../studio'
import { getLenis } from '@/plugins/smoothScroll'

const filters = [
  { label: '全部' },
  { label: '🔥 推荐', featured: true },
  ...site.showcase.filters,
]
const selected = shallowRef(filters[0])
const feed = ref(null)
const reservedHeight = ref('')
const posts = ref([])
const allCount = ref(null)
const currentPage = ref(1)
const totalPages = ref(1)
const error = ref(false)
const isLoading = ref(true)
const pageSize = HOME_PAGE_SIZE
let requestNo = 0
let coverPool = []
let coversTask
const articleNumbers = new Map()

function select(filter) {
  if (selected.value === filter && !error.value) return
  // 只保留现在可见的高度，防止结果变少时浏览器把筛选栏推到屏幕下方。
  const { top, height } = feed.value.getBoundingClientRect()
  const visible = Math.min(height, Math.max(0, window.innerHeight - top))
  reservedHeight.value = 'min(' + visible + 'px, 100svh)'
  selected.value = filter
  currentPage.value = 1
  loadPosts()
}

function turn(delta) {
  currentPage.value += delta
  loadPosts()
  const scroller = getLenis()
  if (scroller) scroller.scrollTo(feed.value, { offset: -74 })
  else feed.value.scrollIntoView()
}

async function loadPosts() {
  const request = ++requestNo
  isLoading.value = true
  error.value = false
  try {
    const initial = request === 1 ? takeHomeFeed() : null
    const response = await (initial || fetchPosts(currentPage.value, pageSize, 'update_time', 'desc', selected.value))
    if (!response) throw new Error('首页文章读取失败')
    if (request !== requestNo) return
    const { rows, total, pageSize: perPage } = response.data || {}
    if (response.code !== 200 || !Array.isArray(rows) || !Number.isSafeInteger(total)) {
      throw new Error('文章分页响应格式错误')
    }
    // 服务端开启严格分页时以它返回的页大小为准。
    const size = perPage > 0 ? perPage : rows.length || pageSize
    totalPages.value = Math.max(1, Math.ceil(total / size))
    const all = selected.value === filters[0]
    if (all) {
      allCount.value = total
      reservedHeight.value = ''
      if (currentPage.value === 1) articleNumbers.clear()
    }
    // 跨页筛选可能命中尚未展示的文章，不混用全局编号和分类内编号。
    const knownNumbers = !all && rows.every(post => articleNumbers.has(post.id))
    const offset = (currentPage.value - 1) * size
    posts.value = rows.map((post, i) => {
      const ordinal = total - offset - i
      if (all) articleNumbers.set(post.id, ordinal)
      const date = displayDate(post.updateTime) || displayDate(post.createTime)
      return {
        ...post,
        number: String(knownNumbers ? articleNumbers.get(post.id) : ordinal).padStart(3, '0'),
        cardBadges: getPostCardBadges(post),
        dateLabel: date,
        fallbackCover: pickCover(post.id),
      }
    })
    if (posts.value.some(post => !post.cover)) ensureCovers()
  } catch {
    if (request === requestNo) error.value = true
  } finally {
    if (request === requestNo) isLoading.value = false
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

onMounted(loadPosts)
</script>

<style scoped>
.feed {
  --columns: 1;
  width: calc(100% - 32px);
  margin: 34px auto 0;
  color: var(--ink);
  font-family: Inter, 'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
}
header, nav, .filters, .meta, .summary {
  display: flex;
  align-items: center;
}
header {
  justify-content: space-between;
  margin: 0 auto;
  width: min(100%, 758px);
  font-size: 14px;
  color: var(--quiet);
}
h2 {
  margin: 0;
  color: var(--ink);
  font: 700 22px var(--serif);
}
header a, .post { text-decoration: none; }
.filters, nav {
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px;
}
.filters { border-bottom: 1px dashed var(--thin); }
button {
  color: var(--ink);
  background: var(--base);
  padding: 10px 24px;
  letter-spacing: .25px;
  font-size: 15px;
  line-height: 16px;
  border: 1px solid color-mix(in srgb, var(--ink) 19%, var(--base));
  border-radius: 32px;
  transition: background-color .25s, color .25s;
  white-space: nowrap;
}
button:hover { background: var(--wash); }
button[aria-pressed="true"] {
  background: var(--ink);
  color: var(--base);
  font-weight: 500;
}
button span {
  font-size: 12px;
  font-weight: 300;
  vertical-align: bottom;
  padding-left: 3px;
  letter-spacing: -.25px;
  opacity: .75;
}
.feed > p {
  color: var(--quiet);
  padding: 48px 16px;
  text-align: center;
}
.posts {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
  gap: 36px 32px;
  margin: 48px 16px;
}
.posts[aria-busy="true"] {
  opacity: .55;
  transition: opacity .2s .16s;
}
.post {
  display: block;
  min-width: 0;
  color: inherit;
}
.meta {
  justify-content: space-between;
  margin-bottom: 6px;
  padding: 0 10px;
  font-size: 12px;
  letter-spacing: 1px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.cover {
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  background: var(--wash);
  border: 1px solid var(--thin);
  padding-bottom: calc(100% * 2 / 3);
}
.cover > img, .typographic {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform .5s;
}
.typographic {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 9%;
  background: var(--tint);
  font: 700 22px/1.35 var(--serif);
  overflow-wrap: anywhere;
}
.typographic strong {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.summary {
  margin-top: 12px;
  align-items: flex-start;
}
.text { min-width: 0; flex: 1; }
.text h3, .text p {
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
h3 {
  color: color-mix(in srgb, var(--ink) 90%, var(--base));
  font-size: 18px;
  font-weight: 600;
  line-height: 27px;
}
.text p {
  color: color-mix(in srgb, var(--ink) 76%, var(--base));
  font-size: 14px;
  line-height: 21px;
  margin-top: 4px;
}
small {
  display: inline-block;
  vertical-align: middle;
  padding: 0 8px;
  margin-right: 6px;
  background: var(--tint);
  color: var(--ink);
  border-radius: 4px;
  font-size: 12px;
  line-height: 22px;
  font-weight: 400;
  letter-spacing: 1px;
}
.post-badge--featured { background: #368aca; color: #fff; }
.post-badge--pinned { background: var(--spot); color: var(--spot-ink, #191918); }
.summary svg {
  width: 29px;
  height: 32px;
  padding: 6px 3px 6px 6px;
  color: var(--quiet);
  transition: transform .35s ease-in-out;
}
@media (hover: hover) {
  .cover:hover > * { transform: scale(1.05); }
  .summary svg:hover { transform: rotate(45deg); }
}
.post:focus-visible .summary svg { transform: rotate(45deg); }
.card-move, .card-enter-active { transition: transform .38s ease, opacity .3s; }
.card-enter-from { opacity: 0; transform: scale(.94); }
.card-leave-active { position: absolute; visibility: hidden; }
@media (min-width: 768px) {
  .feed {
    --columns: 3;
    width: min(1024px, 100%);
  }
}
@media (min-width: 768px) and (max-width: 991px) {
  .posts { gap: 28px 20px; margin-block: 36px; }
  .meta { padding-inline: 6px; }
  .summary { margin-top: 9px; }
  .summary svg { width: 24px; height: 26px; padding: 3px 0 3px 4px; }
  h3 { font-size: 16px; line-height: 24px; }
  .text p { font-size: 13px; line-height: 20px; }
  small { font-size: 11px; line-height: 19px; padding-inline: 6px; margin-right: 4px; }
}
@media (max-width: 520px) {
  header { padding-inline: 4px; font-size: 12px; }
  h2 { font-size: 19px; }
  .filters { gap: 10px 8px; padding-inline: 6px; }
  .filters button { padding-inline: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .feed * { transition: none; transform: none !important; }
}
</style>
