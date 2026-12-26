<script setup>
import { computed, ref, toRef, watch, nextTick, onActivated, onDeactivated } from 'vue'
import { useRouter } from 'vue-router'
import { studio } from '@/studio'
import { getLenis } from '@/plugins/smoothScroll'
import ToolIcon from '../ToolIcon.vue'
import SkillBadge from './SkillBadge.vue'
import SkillMenu from './SkillMenu.vue'
import { skills } from './examples.js'
import { contentOf } from './workshop.js'
import { base, categories, mineTabs, results, skillPage, sorts } from './library.js'
import { useSkillSearches } from './searches.js'

const props = defineProps({ cloud: Boolean, library: Object, personal: Boolean })
defineEmits(['copy', 'favorite', 'import'])
const router = useRouter()
const library = props.library
const source = computed(() => props.personal ? 'mine' : 'discover')
const query = toRef(library, 'query')
const { popular, record } = useSkillSearches(studio)
const filter = computed(() => query.value || (!props.personal && library.category !== '全部'))
const found = computed(() => results(library, props.personal))
const pageKey = computed(() => props.personal ? library.mineTab : 'discover')
const pagination = computed(() => skillPage(found.value, library.pages[pageKey.value]))
watch(pagination, ({ page }) => {
  if (library.pages[pageKey.value] > page) library.pages[pageKey.value] = page
}, { immediate: true })
const search = ref(null)
const filters = ref(null)
const resultsArea = ref(null)
const reservedHeight = ref('')
const mini = { 开发编程: '开发', 办公效率: '办公', 内容创作: '创作', 数据分析: '数据', 设计创意: '设计' }
const activeFilter = computed(() => props.personal ? 'mineTab' : 'category')
const empty = computed(() => ({ 我创建的: '还没有创建技能', 最近查看: '还没有查看记录', 我的收藏: '还没有收藏技能' }[library.mineTab]))
const detail = id => base + '/skill/' + id + '/' + source.value
const starred = id => library.favorites.includes(id)

function reserveHeight(height) {
  reservedHeight.value = height > 0 ? 'min(' + Math.ceil(height) + 'px, 100svh)' : ''
}

// 详情页刷新会丢失列表缓存。短末页只补足恢复历史滚动位置所缺的高度。
onActivated(() => {
  const top = window.history.state?.scroll?.top
  if (!props.personal || !found.value.length || !(top > 0)) return
  const missing = top + window.innerHeight - document.documentElement.scrollHeight
  if (missing > 0) reserveHeight(resultsArea.value.getBoundingClientRect().height + missing)
})

// 换到空分类或短末页时，保留原来露出的列表高度，防止浏览器把分类栏推到屏幕下方。
watch([pageKey, () => library.category, () => pagination.value.page], () => {
  if (!resultsArea.value?.isConnected) return
  const scroll = getLenis()
  if (scroll?.isSmooth) {
    scroll.stop()
    scroll.start()
  }
  const { top, height } = resultsArea.value.getBoundingClientRect()
  reserveHeight(Math.min(height, window.innerHeight - Math.max(0, top)))
})

async function changePage(next) {
  const { page, count } = pagination.value
  if (next === page || next < 1 || next > count) return
  library.pages[pageKey.value] = next
  await nextTick()
  if (!filters.value || pagination.value.page !== next) return
  // 翻页与定位在同一帧完成，避免滚动动画带走下一次点击的按钮。
  const scroll = getLenis()
  scroll?.resize()
  const header = document.querySelector('.blog-header')?.offsetHeight || 0
  const offset = filters.value.getBoundingClientRect().top - header - 14
  if (offset >= 0) return
  const top = Math.max(0, window.scrollY + offset)
  if (scroll) scroll.scrollTo(top, { immediate: true })
  else window.scrollTo({ top, behavior: 'instant' })
}

// 实时筛选后直接点结果也算一次搜索。回车、热词点击已经计过，浏览列表和切换标签不计。
let typedInPlaza = false
function selectResult() {
  if (typedInPlaza) record(query.value, props.personal)
  typedInPlaza = false
}
function doSearch() {
  typedInPlaza = false
  if (found.value.length) record(query.value, props.personal)
  if (found.value.length === 1) router.push(detail(found.value[0].id))
  else filters.value.scrollIntoView({ block: 'start' })
}
function quick(value) {
  typedInPlaza = false
  query.value = value
  if (!props.personal) library.category = '全部'
  if (value) record(value, props.personal)
}
function random() {
  router.push(detail(skills[Math.floor(Math.random() * skills.length)].id))
}
function keydown(e) {
  if (e.defaultPrevented || e.isComposing || e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return
  if (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
    e.preventDefault()
    search.value.focus()
    search.value.select()
  }
}
onActivated(() => window.addEventListener('keydown', keydown))
onDeactivated(() => window.removeEventListener('keydown', keydown))
</script>

<template>
  <section class="hero">
    <div class="intro">
      <h1>AI Skill 知识库<span class="period">.</span></h1>
      <p>从审查代码到整理周报，找到适合你的 AI 技能。</p>
      <form class="search" role="search" @submit.prevent="doSearch">
        <ToolIcon n="search" :s="21" />
        <input ref="search" v-model="query" type="text" aria-label="搜索技能" placeholder="搜索技能，或输入你想做的事…"
          @input="typedInPlaza = !personal" @keydown.esc="query = ''; search.blur()" />
        <button v-if="query" class="square" aria-label="清空搜索" type="button" @click="query = ''; search.focus()"><ToolIcon n="x" /></button>
        <kbd v-else>/</kbd>
      </form>
      <div v-if="popular.length" class="quick">
        <span>热门搜索</span>
        <button v-for="q in popular" :key="q" @click="quick(q)">{{ q }}</button>
      </div>
    </div>
    <button class="mascot" aria-label="随机看看一个技能" @click="random">
      <img src="@/assets/imgs/ai-skills-drawer.webp" alt="装有文字、代码和图片卡片的技能索引盒" />
      <span class="bubble">随机抽一张技能卡！</span>
    </button>
  </section>
  <div class="workspace-bar">
    <div class="tabs" role="group" aria-label="技能导航">
      <button :aria-pressed="!personal" @click="router.push(base)">技能广场</button>
      <button :aria-pressed="personal" @click="router.push(base + '/mine')">我的技能</button>
    </div>
    <div class="actions">
      <button class="bare import" @click="$emit('import')"><ToolIcon n="upload" :s="17" />导入</button>
      <router-link class="btn primary" :to="base + '/create/' + source"><ToolIcon n="plus" :s="18" />创建技能</router-link>
    </div>
  </div>
  <div ref="filters" class="filters">
    <div class="filters-inner" role="group" :aria-label="personal ? '我的分类' : '技能分类'">
      <button v-for="label in personal ? mineTabs : ['全部', ...categories]" :key="label"
        :aria-pressed="library[activeFilter] === label" :aria-label="label" @click="library[activeFilter] = label">
        <span>{{ label }}</span><span class="mini-label">{{ mini[label] || label }}</span>
      </button>
    </div>
    <div class="filter-controls">
      <SkillMenu :label="'排序，' + library.sort">
        <template #trigger>{{ library.sort }}</template>
        <button v-for="option in sorts" :key="option" @click="library.sort = option">
          {{ option }}<ToolIcon v-if="library.sort === option" n="check" :s="16" />
        </button>
      </SkillMenu>
      <div class="display" role="group" aria-label="显示方式">
        <button class="square" title="网格视图" aria-label="网格视图" :aria-pressed="!library.list" @click="library.list = false"><ToolIcon n="layout-grid" :s="19" /></button>
        <button class="square" title="列表视图" aria-label="列表视图" :aria-pressed="library.list" @click="library.list = true"><ToolIcon n="list" :s="20" /></button>
      </div>
    </div>
  </div>
  <p v-if="personal" class="search-notice">收藏和自建技能{{ cloud ? '跟随当前账号跨设备同步' : '保存在当前浏览器' }}，最近查看记录刷新后清空。</p>
  <div v-if="query && found.length" class="search-notice row" role="status">
    <span>找到 {{ found.length }} 个匹配的技能</span><button class="bare" @click="quick('')">清空筛选 <ToolIcon n="x" :s="15" /></button>
  </div>
  <div ref="resultsArea" :style="{ minHeight: reservedHeight }">
    <section v-if="found.length" class="cards" :class="{ list: library.list }" aria-label="技能列表">
      <article v-for="skill in pagination.items" :key="skill.id" class="card">
        <div class="card-top">
          <SkillBadge :id="skill.id" />
          <div class="card-id">
            <h3><router-link :to="detail(skill.id)" @click="selectResult">{{ skill.name }}</router-link></h3>
            <small>{{ skill.github ? 'GitHub · ' + skill.github.author : skill.id }}</small>
          </div>
          <button class="square star" :class="{ marked: starred(skill.id) }" :title="starred(skill.id) ? '取消收藏' : '加入我的收藏'"
            :aria-pressed="starred(skill.id)" :aria-label="(starred(skill.id) ? '取消收藏 ' : '收藏 ') + skill.name" @click="$emit('favorite', skill.id)">
            <ToolIcon :n="starred(skill.id) ? 'saved' : 'bookmark'" :s="20" />
          </button>
        </div>
        <p>{{ skill.desc }}</p>
        <div class="card-tail">
          <div class="tags"><span v-for="tag in skill.tags" :key="tag">{{ tag }}</span></div>
          <button class="bare copy" title="复制 SKILL.md" :aria-label="'复制 ' + skill.name" @click="$emit('copy', contentOf(skill))">
            <ToolIcon n="copy" :s="16" /><span>复制</span>
          </button>
        </div>
      </article>
    </section>
    <div v-else class="empty">
      <ToolIcon :n="filter ? 'search' : 'folder-open'" :s="42" />
      <h2>{{ filter ? '没有匹配的技能' : empty }}</h2>
      <button v-if="filter" class="btn" @click="quick('')">清空筛选</button>
      <router-link v-else-if="library.mineTab === '我创建的'" class="btn" :to="base + '/create/mine'">创建第一个技能</router-link>
      <router-link v-else class="btn" :to="base">去技能广场看看</router-link>
    </div>
    <nav v-if="pagination.count > 1" class="skill-pages" aria-label="技能分页" data-no-trail>
      <span role="status">共 {{ found.length }} 个技能 · 第 {{ pagination.page }} / {{ pagination.count }} 页</span>
      <div class="page-buttons">
        <button aria-label="上一页" :disabled="pagination.page === 1" @click="changePage(pagination.page - 1)">
          <ToolIcon n="chevron-left" :s="16" /><span>上一页</span>
        </button>
        <button v-for="n in pagination.numbers" :key="n" :aria-label="'第 ' + n + ' 页'"
          :aria-current="n === pagination.page ? 'page' : undefined" @click="changePage(n)">{{ n }}</button>
        <button aria-label="下一页" :disabled="pagination.page === pagination.count" @click="changePage(pagination.page + 1)">
          <span>下一页</span><ToolIcon class="next-arrow" n="chevron-left" :s="16" />
        </button>
      </div>
    </nav>
  </div>
</template>
