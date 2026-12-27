<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { fetchAboutAnimeList } from '@/api'
import { usePosterMotion } from '@/usePosterMotion'
import '@/assets/css/project-glass.css'

const posterEvents = usePosterMotion()
const animeList = ref([])
const loading = ref(true)
const failed = ref(false)
const grid = ref(null)
const expanded = ref(false)
const collapsedRows = 2
const visibleCount = ref(collapsedRows)
const displayed = computed(() => expanded.value ? animeList.value : animeList.value.slice(0, visibleCount.value))

function normalizeAnime(row) {
  const imageUrl = String(row?.imageUrl || row?.image_url || '').trim()
  if (!imageUrl) return null
  const sort = Number(row.sort)
  return {
    id: row.id,
    imageUrl,
    title: String(row.title ?? '').trim(),
    linkUrl: String(row.linkUrl || row.link_url || '').trim(),
    sort: Number.isFinite(sort) ? sort : 0,
  }
}

async function load() {
  loading.value = true
  failed.value = false
  try {
    const res = await fetchAboutAnimeList()
    const rows = Array.isArray(res) ? res : res?.data
    if (!Array.isArray(rows)) throw new Error('追番列表格式错误')
    animeList.value = rows.map(normalizeAnime).filter(Boolean)
      .sort((a, b) => a.sort - b.sort || Number(a.id ?? 0) - Number(b.id ?? 0))
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

// 按网格实际列数折叠为两行。切换栏目或离开页面时同步停止监听。
watch(grid, (el, _, onCleanup) => {
  if (!el) return
  function measure() {
    if (!el.isConnected || !el.clientWidth) return
    const columns = getComputedStyle(el).gridTemplateColumns.split(' ').length
    visibleCount.value = columns * collapsedRows
  }
  measure()
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    onCleanup(() => observer.disconnect())
  } else {
    window.addEventListener('resize', measure)
    onCleanup(() => window.removeEventListener('resize', measure))
  }
}, { flush: 'post' })
</script>

<template>
  <section class="anime" :aria-label="$t('追番列表')">
    <p v-if="loading" class="state motion-loading" role="status"><span class="motion-busy" aria-hidden="true"></span> {{ $t('正在读取追番列表…') }}</p>
    <p v-else-if="failed" class="state" role="alert">{{ $t('追番列表暂时无法加载。') }}<button type="button" @click="load">{{ $t('重新加载') }}</button></p>
    <p v-else-if="!animeList.length" class="state" role="status">{{ $t('还没有追番记录') }}</p>
    <template v-else>
      <div class="anime-title-row">
        <span>{{ $t('共') }} {{ animeList.length }} {{ $t('部') }}</span>
        <button v-if="animeList.length > visibleCount" type="button" class="anime-collapse-btn"
          :aria-expanded="expanded" aria-controls="anime-grid" @click="expanded = !expanded">
          {{ expanded ? $t('折叠') : $t('展开全部') }}
        </button>
      </div>
      <ul id="anime-grid" ref="grid" class="anime-grid" :aria-label="$t('追番卡片列表')">
        <li v-for="(item, i) in displayed" :key="item.id ?? item.imageUrl + i">
          <component :is="item.linkUrl ? 'a' : 'div'" class="anime-card project-glass glass-poster"
            data-no-trail v-on="item.linkUrl ? posterEvents : {}"
            :href="item.linkUrl || undefined" :target="item.linkUrl ? '_blank' : undefined"
            :rel="item.linkUrl ? 'noopener noreferrer' : undefined" :title="item.title || $t('番剧 ', 'Show ') + (i + 1)">
            <div v-if="!item.imageFailed" class="art">
              <img class="anime-card-img" :src="item.imageUrl" :alt="item.title || $t('番剧 ', 'Show ') + (i + 1)"
                loading="lazy" decoding="async" @error="item.imageFailed = true">
            </div>
            <div v-else class="anime-fallback">
              <span>{{ item.title || $t('番剧 ', 'Show ') + (i + 1) }}</span>
              <small>{{ $t('封面加载失败') }}</small>
            </div>
          </component>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.state { margin:0; padding:clamp(56px,9vw,110px) 0; text-align:center; color:var(--quiet); }
.anime-title-row { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;
  min-height:44px; font-size:14px; color:var(--quiet); }
button { border:0; background:none; min-height:44px; min-width:44px; padding:0; color:var(--ink); font-size:14px; }
.state button, button:is(:hover,:focus-visible) { color:var(--note); text-decoration:underline; text-underline-offset:4px; }
:is(button,.anime-card):focus-visible { outline:2px solid var(--note); outline-offset:3px; }
.anime-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(130px,100%),1fr));
  gap:clamp(10px,1.5vw,20px); padding:0; margin:0; list-style:none; }
.anime-card {
  --card-filter:blur(10px);
  --glass-depth:0 9px 22px -14px;
  display:grid;
  grid-template:100% / 100%;
  aspect-ratio:125 / 176;
  padding:5px;
  border-radius:19px;
  color:var(--ink);
  text-decoration:none;
}
.art { position:relative; overflow:hidden; border-radius:14px; background:var(--wash); }
.anime-card-img { display:block; width:100%; height:100%; object-fit:cover; }
.anime-fallback { align-self:center; padding:12px; text-align:center; font-size:14px; overflow-wrap:anywhere; }
.anime-fallback span { display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; }
.anime-fallback small { display:block; margin-top:4px; color:var(--quiet); }
@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .anime-card-img { transition:transform .24s var(--motion-out); }
  html:not([data-motion=off],[data-motion=reduced]) a.anime-card:is(:hover,:focus-visible) .anime-card-img { transform:scale(1.04); }
}
</style>
