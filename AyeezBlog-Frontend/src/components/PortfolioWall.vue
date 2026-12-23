<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { site, sectionEnabled } from '../studio'
import { fetchTwikooComments, getTwikooEnvId, htmlToText } from '@/utils/twikoo'
import { skillColumns, splitGuestbook, displayDate } from '@/utils/portfolio'
import GuestNote from './GuestNote.vue'
import { marks } from '../assets/portfolioMarks'

const wall = ref()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const paused = ref(reduced.matches)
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
  paused.value = event.matches
}
onMounted(() => {
  loadNotes()
  observer = new IntersectionObserver(([entry]) => {
    hidden.value = !entry.isIntersecting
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
            :style="{ '--count': lane.length * Math.ceil(3 / lane.length) }"
          >
            <template v-for="copy in 2 * Math.ceil(3 / lane.length)" :key="copy">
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
    <!-- 图形均为站内静态资源，站点配置只提供纯文本。 -->
    <svg aria-hidden="true" width="0" height="0" style="position: absolute">
      <defs>
        <symbol id="tech-0" viewBox="0 0 32 32">
          <g fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round">
            <path
              d="M20 1c3 6-15 6-5 14M23 6q-12 4-5 10M10 15Q-4 20 23 17M25 15q7 1-1 6M9 20Q4 23 20 21M11 24Q7 27 19 25M5 25q-9 6 20 3M9 31q17 1 19-4"
            />
          </g>
        </symbol>
        <symbol id="tech-1" viewBox="0 0 32 32">
          <path d="M0 3h6l10 17L26 3h6L16 31Z" />
          <path opacity=".58" d="M6 3h6l4 7 4-7h6L16 20Z" />
        </symbol>
        <symbol id="tech-2" viewBox="0 0 32 32">
          <path
            d="M16 1A15 15 0 0 0 11 30q1 .3 1-1v-3q-5 1-6-2c-1-2-2-2-2-2-1-1 1-1 2 0 2 3 4 2 6 2q.2-2 1-2c-5-.7-8-2-8-8 0-2 1-3 2-4Q6 7 7.5 5q2 0 5 2 3.5-1 7 0 3-2 5-2 1.5 2 .5 5 2 2 2 4c0 6-3 7-8 8q1.5 1 1.5 4v3q0 1 1 .6A15 15 0 0 0 16 1Z"
          />
        </symbol>
        <symbol id="tech-3" viewBox="0 0 32 32">
          <path
            d="M1 16h22q-2-4 0-7 3 1 4 5 2-1 5 0-1 3-5 4C24 29 5 32 1 16ZM2 12h4v3H2zm5 0h4v3H7zm5 0h4v3h-4zm5 0h4v3h-4zM7 8h4v3H7zm5 0h4v3h-4zm0-4h4v3h-4z"
          />
        </symbol>
        <symbol id="tech-4" viewBox="0 0 32 32">
          <path
            d="M30 1Q27 7 26 5A15 15 0 1 0 30 14ZM5 25Q10 18 18 17T28 8C26 23 18 24 10 24Q8 24 5 26Z"
            fill-rule="evenodd"
          />
          <circle cx="7" cy="26" r="1.6" fill="var(--base)" />
        </symbol>
        <symbol id="tech-5" viewBox="0 0 32 32">
          <rect x="2" y="2" width="28" height="28" rx="3" />
          <text x="6" y="26" font-size="16" font-weight="700" font-family="Arial,sans-serif" fill="var(--base)">
            TS
          </text>
        </symbol>
        <symbol id="tech-6" viewBox="0 0 32 32">
          <path d="M1 21l15 6 15-6v3L16 30 1 24zM1 15l15 6 15-6v3l-15 6-15-6zM1 9l15-6 15 6v3l-15 6-15-6Z" />
          <path fill="var(--base)" d="M8 9l5-2 5 2-5 2zm10 2 5-2 3 1-5 2Z" />
        </symbol>
        <symbol id="tech-7" viewBox="0 0 32 32">
          <path d="M16 1h-5a5 5 0 1 0 0 10h5Z" />
          <path opacity=".68" d="M16 1h5a5 5 0 1 1 0 10h-5Z" />
          <path opacity=".74" d="M16 11h-5a5 5 0 1 0 0 10h5Z" />
          <circle cx="21" cy="16" r="5" />
          <path d="M16 21h-5a5 5 0 1 0 5 5Z" />
        </symbol>
      </defs>
    </svg>
  </section>
</template>
