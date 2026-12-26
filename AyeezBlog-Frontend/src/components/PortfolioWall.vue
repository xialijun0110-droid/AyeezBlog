<script setup>
import '@/assets/css/portfolio.css'
import { settings } from '../center/member'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { site, sectionEnabled } from '../studio'
import { fetchTwikooComments, getTwikooEnvId, htmlToText } from '@/utils/twikoo'
import { skillColumns, splitGuestbook, displayDate } from '@/utils/portfolio'
import GuestNote from './GuestNote.vue'
import { marks } from '../assets/portfolioMarks'

const wall = ref()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const paused = ref(reduced.matches)
watch(() => settings.value.motion, value => {
  paused.value = reduced.matches || ['reduced', 'off'].includes(value)
}, { immediate: true })
const hidden = ref(false)
const logoHover = ref(false)
const step = ref(0)
const columns = computed(() => skillColumns(site.skills, Object.keys(marks)))
const envId = getTwikooEnvId()
const demo = import.meta.env.DEV && sectionEnabled('guestPreview') && !envId && !site.offline
const items = ref([])
const loading = ref(false)
const failed = ref(false)
const notes = computed(() => splitGuestbook(items.value))
// 每段至少 4 张留言卡，覆盖首页最宽的 992px，循环时不留空。
const laneRepeats = (lane) => Math.ceil(4 / lane.length)
let observer, clock

async function loadNotes() {
  loading.value = true
  failed.value = false
  try {
    if (demo) {
      items.value = (await import('../assets/guestbookPreview.js')).default
    } else if (envId) {
      const response = await fetchTwikooComments(envId, { url: '/comments' })
      if (!Array.isArray(response?.data)) throw new Error('留言响应格式错误')
      items.value = response.data
        .map((comment) => ({
          name: String(comment.nick || '匿名').slice(0, 24),
          quote: String(comment.commentText || comment.text || htmlToText(comment.comment)).trim(),
          label: displayDate(comment.created) || '读者',
        }))
        .filter((note) => note.quote)
    }
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
function motionChanged(event) {
  paused.value = event.matches || ['reduced', 'off'].includes(settings.value.motion)
}
onMounted(() => {
  loadNotes()
  observer = new IntersectionObserver(entries => {
    hidden.value = !entries.at(-1).isIntersecting
  })
  observer.observe(wall.value)
  reduced.addEventListener('change', motionChanged)
  clock = setInterval(() => {
    if (!paused.value && !hidden.value && !document.hidden && !logoHover.value) step.value++
  }, 2400)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearInterval(clock)
  reduced.removeEventListener('change', motionChanged)
})
</script>

<template>
  <section ref="wall" class="xa-wall" :class="{ paused: paused || hidden }" aria-label="常用技术和读者留言">
    <h2>常用技术<span>TOOLBOX</span></h2>
    <div
      class="xa-logos"
      :style="{ '--columns': columns.length }"
      @mouseenter="logoHover = true"
      @mouseleave="logoHover = false"
    >
      <div
        v-for="(column, index) in columns"
        :key="index"
        class="xa-cell"
        :style="{ '--delay': index * 125 + 'ms' }"
      >
        <Transition name="rotate">
          <div class="xa-logo" :key="column[step % column.length]" :title="column[step % column.length]">
            <svg
              v-if="Object.hasOwn(marks, column[step % column.length])"
              viewBox="0 0 32 32"
              fill="currentColor"
              aria-hidden="true"
            >
              <use :href="'#' + marks[column[step % column.length]]" />
            </svg>
            <span>{{ column[step % column.length] }}</span>
          </div>
        </Transition>
      </div>
      <div aria-hidden="true" class="xa-hint">
        my stack<svg
          viewBox="0 0 42 27"
          fill="none"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
        >
          <path d="M3 2Q11 20 39 18M31 12L40 18L32 24" />
        </svg>
      </div>
    </div>
    <div class="xa-hatch"></div>
    <div class="xa-comments-title">
      <h2>
        <router-link v-if="envId" to="/comments">读者留言 ↗</router-link><template v-else>读者留言</template
        ><span>GUESTBOOK</span><small v-if="demo">示例</small>
      </h2>
      <button
        type="button"
        :aria-label="paused ? '播放滚动' : '暂停滚动'"
        :title="paused ? '播放滚动' : '暂停滚动'"
        @click="paused = !paused"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path :d="paused ? 'M5 3v14l12-7Z' : 'M5 3h3v14H5zM12 3h3v14h-3z'" />
        </svg>
      </button>
    </div>
    <div v-if="items.length" class="xa-comments">
      <div class="xa-feature">
        <GuestNote v-for="(item, i) in notes.featured" :key="i" :item="item" :index="i" pinned />
      </div>
      <div v-if="notes.lanes.length" class="xa-streams">
        <div v-for="(lane, i) in notes.lanes" :key="i" class="xa-lane">
          <!-- 两段完全相同的轨道连续衔接，小样本补齐可视宽度。 -->
          <div
            class="xa-belt"
            :class="{ reverse: i === 1 }"
            :style="{ '--count': lane.length * laneRepeats(lane) }"
          >
            <template v-for="copy in 2 * laneRepeats(lane)" :key="copy">
              <GuestNote
                v-for="(item, j) in lane"
                :key="j"
                :item="item"
                :index="2 + j + i * 5"
                :aria-hidden="copy > 1"
              />
            </template>
          </div>
        </div>
      </div>
    </div>
    <p v-else-if="loading" role="status">正在加载留言…</p>
    <p v-else-if="failed" role="alert">留言暂时无法加载。<button @click="loadNotes">重试</button></p>
    <p v-else-if="envId"><router-link to="/comments">还没有留言，写下第一条 ↗</router-link></p>
    <p v-else>暂未开启留言</p>
    <div class="xa-hatch"></div>
  </section>
</template>
