<script setup>
import '@/assets/css/portfolio.css'
import { settings } from '../center/member'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { site, sectionEnabled } from '../studio'
import { useSkills } from '@/useSkills'
import { usePortfolioFocus } from '@/usePortfolioFocus'
import { fetchTwikooComments, getTwikooEnvId, htmlToText } from '@/utils/twikoo'
import { guestbookRepeats, isPortfolioItemVisible, splitGuestbook } from '@/utils/portfolio'
import GuestNote from './GuestNote.vue'
import SkillList from './SkillList.vue'

const wall = ref()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const systemReduced = ref(reduced.matches)
const reduceMotion = computed(() => systemReduced.value || ['reduced', 'off'].includes(settings.value.motion))
const hidden = ref(false)
const { skills, loading: postsLoading, failed: postsFailed, reload: reloadPosts } = useSkills()
const envId = getTwikooEnvId()
const demo = import.meta.env.DEV && sectionEnabled('guestPreview') && !envId && !site.offline
const items = ref([])
const loading = ref(false)
const failed = ref(false)
const notes = computed(() => splitGuestbook(items.value))
const scrollFeatured = computed(() => !reduceMotion.value && notes.value.featured.length > 1)
const focusedControl = ref(null)
const { checkFocus } = usePortfolioFocus(focusedControl)
const heading = ref()
const streams = ref()
const scrollable = ref([])
const laneWidth = ref(0)
const cardWidth = ref(0)
const repeats = computed(() => notes.value.lanes.map(lane =>
  guestbookRepeats(lane.length, laneWidth.value, cardWidth.value)))
let observer
let headingLane = null

// 原控件已滚出视野时只转移键盘焦点，避免把读者拉回留言区。
function focusControl(target, wasVisible, lane = 0) {
  if (!target?.isConnected) return
  if (target === heading.value) headingLane = lane
  target.focus({ preventScroll: true })
  if (wasVisible && document.activeElement === target) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

async function measureManual(lanes) {
  const active = document.activeElement
  const index = lanes.indexOf(active)
  scrollable.value = lanes.map(lane => lane.scrollWidth > lane.clientWidth)
  if (index >= 0 && !scrollable.value[index]) {
    // 在 Vue 移除 tabindex 之前接住焦点。再次收窄时，只从临时停留的标题回到原行。
    focusControl(heading.value, isPortfolioItemVisible(active), index)
  } else if (active === heading.value && headingLane !== null && scrollable.value[headingLane]) {
    const wasVisible = isPortfolioItemVisible(active)
    await nextTick()
    if (document.activeElement === active && reduceMotion.value && scrollable.value[headingLane]) {
      focusControl(lanes[headingLane], wasVisible)
    }
  }
}

// 留言异步加载和切换动效都会创建新轨道。两行共用卡片宽度，容器断点变化时重新测量。
watch(streams, (element, previous, onCleanup) => {
  if (!element) return
  const lanes = [...element.querySelectorAll('.xa-lane')]
  const card = element.querySelector('.xa-comment')
  function measure() {
    if (reduceMotion.value) {
      measureManual(lanes)
    } else {
      laneWidth.value = lanes[0].getBoundingClientRect().width
      cardWidth.value = card.getBoundingClientRect().width
    }
  }
  measure()
  if (typeof ResizeObserver !== 'undefined') {
    const resize = new ResizeObserver(measure)
    resize.observe(lanes[0])
    resize.observe(card)
    onCleanup(() => resize.disconnect())
  } else {
    // 与 ResizeObserver 保持相同顺序，先校正焦点，再判断留言行是否需要移交给标题。
    let frame
    function onResize() {
      checkFocus()
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    window.addEventListener('resize', onResize)
    onCleanup(() => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
    })
  }
}, { flush: 'post' })

// 自动滚动会重建留言行。标题暂存原行号，切回手动浏览时由 measureManual 恢复焦点。
watch(reduceMotion, async manual => {
  if (manual || !streams.value) return
  const active = document.activeElement
  const index = Array.from(streams.value.children).indexOf(active)
  if (index < 0) return
  const wasVisible = isPortfolioItemVisible(active)
  await nextTick()
  if (reduceMotion.value) return
  if (document.activeElement !== document.body && document.activeElement !== active) return
  focusControl(heading.value, wasVisible, index)
})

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
          name: String(comment.nick || '').slice(0, 24),
          quote: String(comment.commentText || comment.text || htmlToText(comment.comment)).trim(),
          created: comment.created,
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
  systemReduced.value = event.matches
}
onMounted(() => {
  loadNotes()
  observer = new IntersectionObserver(entries => {
    hidden.value = !entries.at(-1).isIntersecting
  })
  observer.observe(wall.value)
  reduced.addEventListener('change', motionChanged)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  reduced.removeEventListener('change', motionChanged)
})
</script>

<template>
  <section ref="wall" class="xa-wall" :class="{ paused: hidden || reduceMotion }"
    :aria-label="skills.length ? $t('常用技术和读者留言') : $t('读者留言')">
    <h2 v-if="skills.length">{{ $t('常用技术') }}<span>TOOLBOX</span></h2>
    <div v-if="skills.length" class="xa-logos" :class="{ 'xa-static': reduceMotion }">
      <SkillList :skills="skills" :loading="postsLoading" :carousel="!reduceMotion" :offscreen="hidden" />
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
    <p v-if="postsFailed" role="alert">{{ $t('相关文章暂时无法加载。') }}<button @click="reloadPosts">{{ $t('重试') }}</button></p>
    <div v-if="skills.length" class="xa-hatch"></div>
    <div class="xa-comments-title">
      <h2 ref="heading" tabindex="-1" @focus="focusedControl = $event.currentTarget"
        @blur="headingLane = null; focusedControl = null">
        <router-link v-if="envId" to="/comments">{{ $t('读者留言 ↗') }}</router-link><template v-else>{{ $t('读者留言') }}</template
        ><span v-if="$locale !== 'en'">GUESTBOOK</span>
      </h2>
    </div>
    <div v-if="items.length" class="xa-comments">
      <div class="xa-feature">
        <!-- 首尾两组相同，窄屏将中间一组上下对调，让每行都能交替读到两条留言。 -->
        <div class="xa-feature-track" :class="{ scrolling: scrollFeatured }">
          <div v-for="copy in (scrollFeatured ? 3 : 1)" :key="copy" class="xa-feature-pair" :aria-hidden="copy > 1">
            <GuestNote v-for="(item, i) in notes.featured" :key="i" :item="item" :index="i" pinned />
          </div>
        </div>
      </div>
      <!-- 切回自动滚动时重建轨道，避免沿用手动浏览时的横向偏移。 -->
      <div v-if="notes.lanes.length" ref="streams" :key="reduceMotion ? 'manual' : 'auto'" class="xa-streams" :class="{ 'xa-manual': reduceMotion }">
        <div v-for="(lane, i) in notes.lanes" :key="i" class="xa-lane"
          @focus="focusedControl = $event.currentTarget" @blur="focusedControl = null"
          :tabindex="reduceMotion && scrollable[i] ? 0 : null" :role="reduceMotion ? 'group' : null"
          :aria-label="reduceMotion ? $t(`读者留言第 ${i + 1} 行`, `Guestbook row ${i + 1}`) : null">
          <!-- 手动浏览时每条只展示一次，自动滚动时使用两段相同内容无缝衔接。 -->
          <div
            class="xa-belt"
            :class="{ reverse: i === 1 }"
            :style="reduceMotion ? null : { '--count': lane.length * repeats[i] }"
          >
            <template v-for="copy in (reduceMotion ? 1 : 2 * repeats[i])" :key="copy">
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
    <p v-else-if="loading" role="status">{{ $t('正在加载留言…') }}</p>
    <p v-else-if="failed" role="alert">{{ $t('留言暂时无法加载。') }}<button @click="loadNotes">{{ $t('重试') }}</button></p>
    <p v-else-if="envId"><router-link to="/comments">{{ $t('还没有留言，写下第一条 ↗') }}</router-link></p>
    <p v-else>{{ $t('暂未开启留言') }}</p>
    <div class="xa-hatch"></div>
  </section>
</template>
