<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import ToolIcon from '../ToolIcon.vue'
import { labs, searchLabs } from './engine.js'
import vue from '@/assets/imgs/fault-lab-vue.webp'
import java from '@/assets/imgs/fault-lab-java.webp'
import redis from '@/assets/imgs/fault-lab-redis.webp'

const props = defineProps({ cloud: Boolean, section: String, records: Object, bookmarks: Set })
defineEmits(['pin'])
const storageNote = computed(() => props.cloud ? '进度和收藏跟随账号跨设备同步' : '进度和收藏保存在当前浏览器')
const covers = { vue, java, redis }
const tabs = { hall: '实验大厅', path: '学习路线', runs: '我的实验' }
const guide = [
  ['activity', '观察正常运行', '先看一次正常请求，了解接口和指标。'],
  ['bolt', '注入故障', '调节延迟或请求量，播放同一批请求。'],
  ['search', '排查原因', '点击链路节点、拖动时间轴，结合日志判断原因。'],
  ['tool', '修复与验证', '选择方案，用相同条件重放，对照修复前后的差异。']
]
const router = useRouter()
const help = ref(null)
const query = ref('')
const search = ref(null)
const filter = ref('全部')
const duration = labs.reduce((sum, lab) => sum + lab.time, 0)
const completed = computed(() => labs.filter((lab) => props.records[lab.id]?.completed).length)
const next = computed(
  () =>
    labs.find((lab) => props.records[lab.id] && !props.records[lab.id].completed) ||
    labs.find((lab) => !props.records[lab.id]?.completed)
)
const found = computed(() => searchLabs(query.value))
const mine = computed(() =>
  labs.filter(({ id }) => {
    const item = props.records[id]
    if (filter.value === '进行中') return item && !item.completed
    if (filter.value === '已完成') return item?.completed
    if (filter.value === '已收藏') return props.bookmarks.has(id)
    return item || props.bookmarks.has(id)
  })
)
function progress(id) {
  const state = props.records[id]
  if (!state) return '未开始'
  if (state.completed) return '已通过验证'
  const step =
    state.phase === 'fixed'
      ? '验证修复'
      : state.diagnosed
        ? '选择修复方案'
        : state.phase === 'fault'
          ? '定位原因'
          : '观察基线'
  return '进行中 · ' + step
}
function start(lab) {
  help.value.close()
  router.push(lab ? '/tools/fault-lab/run/' + lab.id : '/tools/fault-lab/runs')
}
function clearSearch(blur = false) {
  query.value = ''
  if (blur) search.value.blur()
  else search.value.focus()
}
function shortcut(e) {
  if (
    e.key !== '/' ||
    !search.value ||
    help.value.open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.isContentEditable ||
    e.target.matches('input, textarea, select')
  )
    return
  e.preventDefault()
  search.value.focus()
}
onMounted(() => document.addEventListener('keydown', shortcut))
onBeforeUnmount(() => document.removeEventListener('keydown', shortcut))
</script>

<template>
  <section class="hero">
    <div class="intro">
      <h1>程序员故障实验室<span class="period">.</span></h1>
      <p>在这里，让系统出一次故障。然后，亲手把它修好。</p>
      <div class="actions">
        <button class="btn primary" @click="start(next)">
          <ToolIcon :n="next ? 'player-play' : 'trophy'" :s="17" />
          {{ next ? (records[next.id] ? '继续实验' : '开始实验') : '查看我的复盘' }}
        </button>
        <button class="bare guide-link" @click="help.showModal()"><ToolIcon n="book" />玩法说明</button>
      </div>
    </div>
    <button class="mascot" aria-label="随机进入一个实验" @click="start(labs[Math.floor(Math.random() * labs.length)])">
      <img src="@/assets/imgs/fault-lab-debug.webp" alt="放大镜在电脑波形图上定位程序故障" />
      <span class="bubble">随机挑个故障试试？</span>
    </button>
  </section>
  <div class="workspace-bar" :class="{ 'with-search': section === 'hall' }">
    <div class="tabs" role="group" aria-label="实验导航">
      <button
        v-for="(title, key) in tabs"
        :key="key"
        :aria-pressed="section === key"
        @click="router.push(key === 'hall' ? '/tools/fault-lab' : '/tools/fault-lab/' + key)"
      >
        {{ title }}
      </button>
    </div>
    <form
      v-if="section === 'hall'"
      role="search"
      class="search"
      @submit.prevent="found.length === 1 && start(found[0])"
    >
      <ToolIcon n="search" :s="17" />
      <input
        v-model="query"
        ref="search"
        aria-label="搜索实验"
        placeholder="搜索实验或技术栈"
        @keydown.esc="clearSearch(true)"
      />
      <kbd v-if="!query">/</kbd>
      <button v-else-if="found.length" type="button" aria-label="清空搜索" class="square" @click="clearSearch()">
        <ToolIcon n="x" :s="17" />
      </button>
    </form>
  </div>
  <section v-if="section === 'path'" class="road">
    <div class="row">
      <h2>从浏览器到数据库</h2>
      <span>{{ completed }} / {{ labs.length }} 已完成</span>
    </div>
    <p>共 {{ labs.length }} 个实验，约 {{ duration }} 分钟。可以按顺序学习，也能直接跳到感兴趣的部分。</p>
    <RouterLink
      v-for="lab in labs"
      :key="lab.id"
      class="route-row"
      :class="lab.id"
      :to="'/tools/fault-lab/run/' + lab.id"
    >
      <span class="route-num"
        ><ToolIcon v-if="records[lab.id]?.completed" n="check" :s="21" /><template v-else>{{
          lab.number
        }}</template></span
      >
      <div>
        <h3>{{ lab.name }}</h3>
        <p>{{ lab.learn }}</p>
      </div>
      <span class="go"
        >{{ records[lab.id]?.completed ? '已完成' : records[lab.id] ? '继续实验' : '开始实验'
        }}<ToolIcon n="arrow-right" :s="16"
      /></span>
    </RouterLink>
  </section>
  <section v-else-if="section === 'runs'" class="records">
    <div class="row filters">
      <div>
        <button
          v-for="key in ['全部', '进行中', '已完成', '已收藏']"
          :key="key"
          :aria-pressed="filter === key"
          @click="filter = key"
        >
          {{ key }}
        </button>
      </div>
      <span>{{ storageNote }}</span>
    </div>
    <div v-for="lab in mine" :key="lab.id" class="saved" :class="lab.id">
      <div class="miniCover"><img :src="covers[lab.id]" alt="" /></div>
      <div>
        <h3>{{ lab.name }}</h3>
        <p>{{ progress(lab.id) }}{{ bookmarks.has(lab.id) ? ' · 已收藏' : '' }}</p>
      </div>
      <RouterLink class="go" :to="'/tools/fault-lab/' + (records[lab.id]?.completed ? 'report/' : 'run/') + lab.id">
        {{ records[lab.id]?.completed ? '查看复盘' : records[lab.id] ? '继续实验' : '进入实验'
        }}<ToolIcon n="arrow-up-right" />
      </RouterLink>
    </div>
    <div v-if="!mine.length" class="empty">
      <ToolIcon n="flask" :s="36" />
      <p>{{ filter === '全部' ? '开始或收藏一个实验，就能在这里找到它。' : '暂时没有这类实验记录。' }}</p>
      <RouterLink class="btn" to="/tools/fault-lab">去实验大厅</RouterLink>
    </div>
  </section>
  <section v-else-if="found.length" class="catalog" aria-label="故障实验">
    <article v-for="lab in found" :key="lab.id" class="experiment" :class="lab.id">
      <div class="cover"><img :src="covers[lab.id]" alt="" /></div>
      <div class="card-body">
        <div class="row metadata">
          <span class="meta"
            ><span class="level">{{ lab.level }}</span
            ><ToolIcon n="clock" :s="15" />{{ lab.time }} 分钟</span
          >
          <button
            class="square pin"
            :class="{ pinned: bookmarks.has(lab.id) }"
            :aria-pressed="bookmarks.has(lab.id)"
            :aria-label="(bookmarks.has(lab.id) ? '取消收藏 ' : '收藏 ') + lab.name"
            @click="$emit('pin', lab.id)"
          >
            <ToolIcon :n="bookmarks.has(lab.id) ? 'saved' : 'bookmark'" :s="19" />
          </button>
        </div>
        <h2>
          <RouterLink :to="'/tools/fault-lab/run/' + lab.id">{{ lab.name }}</RouterLink>
        </h2>
        <p>{{ lab.summary }}</p>
        <div class="row go-row">
          <span class="tags">
            <span v-if="records[lab.id]?.completed" class="done"><ToolIcon n="circle-check" :s="15" />已完成</span>
            <template v-else
              ><span>{{ lab.tag }}</span
              ><span>{{ lab.topic }}</span></template
            >
          </span>
          <span class="go"
            >{{ records[lab.id]?.completed ? '查看实验' : records[lab.id] ? '继续实验' : '进入实验'
            }}<ToolIcon n="arrow-up-right" :s="17"
          /></span>
        </div>
      </div>
    </article>
  </section>
  <div v-else class="empty">
    <ToolIcon n="search" :s="36" />
    <p>没有匹配的实验，试试 Vue、Java 或 Redis。</p>
    <button class="btn" @click="clearSearch()">清空搜索</button>
  </div>
  <dialog ref="help" aria-labelledby="lab-help-title" class="dialog-inner" data-lenis-prevent>
    <div class="row">
      <h2 id="lab-help-title">实验怎么玩？</h2>
      <button class="square" aria-label="关闭" @click="help.close()"><ToolIcon n="x" /></button>
    </div>
    <ol class="guide">
      <li v-for="[icon, title, text] in guide" :key="icon">
        <ToolIcon :n="icon" :s="21" />
        <div>
          <strong>{{ title }}</strong>
          <p>{{ text }}</p>
        </div>
      </li>
    </ol>
    <div class="actions help-actions">
      <span class="help-note">{{ storageNote }}。</span>
      <button class="btn primary" @click="start(next)">
        {{ next ? '开始实验' : '查看我的复盘' }}<ToolIcon n="arrow-right" />
      </button>
    </div>
  </dialog>
</template>
