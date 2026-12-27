<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch, watchEffect } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { scrollPageToElement } from '@/plugins/smoothScroll'
import { usePortfolioFocus } from '@/usePortfolioFocus'
import { reveal as vReveal } from '@/utils/motion'
import { focusPortfolioFallback, isPortfolioItemVisible, portfolioEntry, skillColumns, skillFrameNames, skillReturnFrame, skillReturnStep } from '@/utils/portfolio'
import SkillIcon from './SkillIcon.vue'
import SkillArticleLink from './SkillArticleLink.vue'

const props = defineProps({
  skills: { type: Array, required: true },
  loading: Boolean,
  // 首页关闭动效时为 false，关于我和简历不参与轮播。
  carousel: { type: Boolean, default: null },
  offscreen: Boolean,
})
const { saved, save } = portfolioEntry()
const isWall = props.carousel !== null
const list = ref(null)
const activePointers = reactive(new Set())
const focusedLink = ref(null)
const focusedSkill = computed(() => focusedLink.value?.dataset.skill || '')
const columns = computed(() => skillColumns(props.skills))
const initial = skillReturnFrame(columns.value, saved)
const step = ref(initial.step)
// pending 只记录还在显示上一组的列，悬停时去掉动画层，保留各格当前的原生链接。
const pending = reactive(new Set(initial.pending))
const rotating = reactive(new Set())
const visible = computed(() => {
  if (!props.carousel) return props.skills.map(skill => [skill])
  return columns.value.map((column, index) => {
    const current = column[step.value % column.length]
    if (!rotating.has(index) && !pending.has(index)) return [current]
    const previous = column[(step.value - 1) % column.length]
    return rotating.has(index) ? [previous, current] : [previous]
  })
})

// 首页的轮播画面独立保存。只有点技能进入归档，才额外记录返回时要定位的链接。
let selection
function selectSkill(event, skill) {
  selection = { name: skill.name, topic: skill.topic.name, keyboard: event.detail === 0 }
}
function snapshot(target, selectedName) {
  const frame = isWall ? skillFrameNames(columns.value, step.value, pending, selectedName) : undefined
  return {
    ...target, step: step.value, frame, carousel: Boolean(props.carousel),
    width: window.innerWidth, height: window.innerHeight,
  }
}
onBeforeRouteLeave(to => {
  if (selection && to.name === 'Archive' && to.query.topic === selection.topic) {
    save(snapshot(selection, selection.name))
  } else if (isWall) {
    save(snapshot())
  } else if (saved) {
    save(null)
  }
})

// 文章链接可能还在加载，先按始终存在的技能项定位。
function skillItem(name) {
  return Array.from(list.value.querySelectorAll('[data-skill-name]'))
    .find(item => item.dataset.skillName === name && !item.inert)
}
function revealSkill(name) {
  const item = skillItem(name) || list.value
  const rect = item.getBoundingClientRect()
  const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  const margin = parseFloat(getComputedStyle(item).scrollMarginTop) || 0
  if (rect.top < top + margin - 1 || rect.bottom > window.innerHeight + 1) {
    scrollPageToElement(props.carousel ? list.value : item)
  }
}

function focusSkill(name) {
  if (!list.value || document.activeElement !== document.body) return
  const item = skillItem(name)
  const link = item?.querySelector('a[data-skill]')
  // 请求失败或文章已经下架时，轮播格子仍然存在。它不代表可点击的链接，也不锁住轮播。
  if (!link) return focusPortfolioFallback(item?.parentElement || list.value)
  link.focus({ preventScroll: true })
  return link
}

// 轮播画面和定位意图分开记录。读者已经移开后，前进再后退只恢复画面。
const followSkill = ref(Boolean(saved?.name && saved.followSkill !== false))
const restoring = ref(followSkill.value && saved.keyboard)
function onSkillFocus({ target }) {
  focusedLink.value = target
  if (!focusedSkill.value) return
  // 浏览器认为链接已在视口内时，Shift+Tab 仍可能把焦点留在吸顶导航下面。
  if (!restoring.value && target.matches(':focus-visible')) {
    followSkill.value = true
    revealSkill(focusedSkill.value)
  }
}

// 缓存预览刷新后链接可能被换成纯文本。移除节点不一定触发 focusout，更新前主动释放旧引用。
watch(() => props.skills, async skills => {
  const name = focusedSkill.value
  if (!name || skills.some(skill => skill.name === name && skill.topic)) return
  const link = focusedLink.value
  const handOver = document.activeElement === link && link.matches(':focus-visible') && isPortfolioItemVisible(link)
  focusedLink.value = null
  followSkill.value = false
  if (!handOver) return
  await nextTick()
  focusSkill(name)
})

// 滚回后仍校正当前焦点，但不重新开启历史记录的自动定位。
const { checkFocus, isAdjusting } = usePortfolioFocus(focusedLink, () => { followSkill.value = false })
defineExpose({ checkFocus })

// 归档期间切换动效也会改变技能区高度。原位置可见时仍沿用路由保存的坐标。
const layoutChanged = followSkill.value && (saved.carousel !== Boolean(props.carousel) ||
  (saved.width && (saved.width !== window.innerWidth || saved.height !== window.innerHeight)))
if (saved?.name) {
  const input = new AbortController()
  let observer, frame, timeout, stopLoading
  let userScrolling = false
  function cancel() {
    stopLoading?.()
    restoring.value = false
    observer?.disconnect()
    cancelAnimationFrame(frame)
    clearTimeout(timeout)
    timeout = undefined
  }
  function takeOver() {
    userScrolling = true
    if (restoring.value) followSkill.value = false
    if (timeout || restoring.value) cancel()
  }
  function onScroll() {
    // 路由恢复和异步内容撑开也可能触发 scroll，只有用户接管后才放弃旧定位。
    if (isAdjusting() || !userScrolling || !followSkill.value || !list.value?.isConnected) return
    const name = focusedSkill.value || history.state?.skillReturn?.name
    if (!isPortfolioItemVisible(skillItem(name) || list.value)) followSkill.value = false
  }
  function onFocusChange(event) {
    if (list.value?.contains(event.target)) return
    followSkill.value = false
    if (restoring.value) cancel()
  }
  function check() {
    if (list.value?.isConnected && followSkill.value && !input.signal.aborted) revealSkill(saved.name)
  }
  function restoreFocus() {
    if (!restoring.value || props.loading) return
    stopLoading?.()
    const link = focusSkill(saved.name)
    restoring.value = false
    // 慢请求可能晚于布局观察结束，此时仍需检查刚出现的链接。
    if (link && !frame) check()
  }
  onMounted(() => {
    const options = { capture: true, passive: true, signal: input.signal }
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      window.addEventListener(event, takeOver, options)
    }
    window.addEventListener('scroll', onScroll, { passive: true, signal: input.signal })
    window.addEventListener('focusin', onFocusChange, options)
    if (!layoutChanged && !restoring.value) return
    // 连续前进、后退也要用最近的模式、轮次和尺寸。
    if (layoutChanged) save(snapshot(saved))
    // 等路由先恢复滚动位置，再校正异步内容造成的偏移。
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = undefined
        check()
      })
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(check)
        observer.observe(document.body)
      }
    })
    timeout = setTimeout(() => {
      observer?.disconnect()
      timeout = undefined
    }, 2000)
    if (restoring.value && props.loading) {
      stopLoading = watch(() => props.loading, restoreFocus, { flush: 'post' })
    } else {
      restoreFocus()
    }
  })
  onBeforeUnmount(() => {
    input.abort()
    cancel()
  })
}

// 切换动效会重建列表。静态列表中选中的技能可能不在当前轮播组。
watch(() => props.carousel, async carousel => {
  const active = document.activeElement
  if (!list.value?.contains(active)) return
  // 临时聚焦的格子也会被重建。只在交接时读取当前技能，避免把格子当作链接锁住轮播。
  let name = focusedSkill.value
  if (!name && active !== list.value) {
    name = Array.from(active.querySelectorAll('[data-skill-name]')).find(item => !item.inert)?.dataset.skillName
    focusedLink.value = null
  }
  if (!name) return
  if (!isPortfolioItemVisible(active)) {
    focusedLink.value = null
    followSkill.value = false
    return
  }
  if (carousel && !visible.value.some(([skill]) => skill.name === name)) {
    pending.clear()
    step.value = skillReturnStep(columns.value, { name, step: step.value })
  }
  await nextTick()
  if (focusSkill(name)) revealSkill(name)
})

// 错峰淡入期间每格只开放更清晰的链接，延迟开始的格子仍可点击原技能。
function handOver(incoming, index) {
  function checkOpacity() {
    if (!rotating.has(index) || !pending.has(index) || !incoming.isConnected) return
    if (Number(getComputedStyle(incoming).opacity) < .5) {
      requestAnimationFrame(checkOpacity)
      return
    }
    pending.delete(index)
  }
  checkOpacity()
}
function finishRotation(incoming, index) {
  // 淡入比位移动画先结束，等两者都完成再移除旧项。
  if (incoming.getAnimations().some(animation => animation.playState === 'running')) return
  pending.delete(index)
  rotating.delete(index)
}

function advance() {
  if (document.hidden || rotating.size) return
  // 先让被打断的列跟上，再开始完整的下一轮。
  if (!pending.size) {
    step.value++
    columns.value.forEach((column, index) => {
      if (column.length > 1) pending.add(index)
    })
  }
  for (const index of pending) rotating.add(index)
}

// 鼠标悬停、触屏按住时暂停。逐个记录触点，最后一根手指离开后才恢复。
function holdPointer(event) {
  if (event.type === 'pointerenter' && event.pointerType !== 'mouse') return
  activePointers.add(event.pointerId)
}
function releasePointer(event) {
  if (event.type === 'pointerup' && event.pointerType === 'mouse') return
  activePointers.delete(event.pointerId)
}

// 同时停止正在进行的错峰切换和下一轮计时。离开、松手后重新等待一整轮。
watchEffect(onCleanup => {
  if (!props.carousel || props.offscreen || restoring.value || activePointers.size || focusedSkill.value ||
    props.skills.length <= columns.value.length) {
    rotating.clear()
    return
  }
  const timer = setInterval(advance, 2400)
  onCleanup(() => clearInterval(timer))
})

// 浏览器前进、后退时离开守卫已来不及写入。即使没点过技能，也在暂停和轮播稳定时记录画面。
if (isWall || saved?.name) {
  const sources = [() => props.carousel, () => rotating.size === 0]
  if (saved?.name) sources.push(focusedSkill, followSkill)
  watch(sources, () => {
    const previous = history.state?.skillReturn
    if (previous?.open === false) return
    if (rotating.size && (!previous?.name || followSkill.value === (previous.followSkill !== false))) return
    if (!previous?.name) return save(snapshot())
    // 已经离开技能区域时保留原先的画面，不再跟随历史焦点换组。
    const focus = followSkill.value ? focusedSkill.value : ''
    save(snapshot({
      name: focus || previous.name,
      followSkill: followSkill.value,
      // 文章还没加载完时焦点暂时为空，切换动效不能抹掉尚未完成的键盘恢复。
      keyboard: Boolean(focus || restoring.value),
    }, focus))
  }, { flush: 'post' })
}
</script>

<template>
  <ul ref="list" class="skills" :class="{ carousel }" data-no-trail
    :style="carousel ? { '--columns': columns.length } : null"
    @pointerenter="holdPointer" @pointerdown="holdPointer"
    @pointerup="releasePointer" @pointerleave="releasePointer" @pointercancel="releasePointer"
    @focusin="onSkillFocus" @focusout="focusedLink = null">
    <li v-for="(items, index) in visible" :key="carousel ? index : items[0].name"
      :style="{ '--delay': (carousel ? index * 125 : Math.min(index, 7) * 35) + 'ms' }">
      <div v-for="(skill, position) in items" :key="skill.name" class="skill-item" :data-skill-name="skill.name"
        :class="items.length > 1 ? (position ? 'rotate-enter' : 'rotate-leave') : null"
        :inert="items.length > 1 && position !== (pending.has(index) ? 0 : 1)"
        @animationstart.self.once="position && handOver($event.currentTarget, index)"
        @animationend.self="position && finishRotation($event.currentTarget, index)">
        <SkillIcon v-reveal :name="skill.name" />
        <SkillArticleLink v-if="skill.topic" :name="skill.name" :topic="skill.topic" :data-skill="skill.name"
          @click.capture.left.exact="selectSkill($event, skill)" />
        <span v-else class="skill-label">{{ skill.name }}</span>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.skills {
  display: grid; grid-template-columns: repeat(4, minmax(0, max-content));
  gap: 12px 24px; list-style: none; padding: 0; margin: 0;
}
.skills li { min-width: 0; justify-self: start; }
.skill-item {
  scroll-margin-top: var(--author-nav-height, 0px);
  display: flex; align-items: center; gap: 7px; position: relative;
  font-size: 16px; font-weight: 500; line-height: 1.6; overflow-wrap: anywhere;
}
/* 按技能区实际宽度分列，给长名称和文章数同时留出空间。 */
@container (min-width: 860px) {
  .skills { grid-template-columns: repeat(6, minmax(0, max-content)); }
}
@container (max-width: 599px) {
  .skills { grid-template-columns: repeat(3, minmax(0, max-content)); }
}
@container (max-width: 459px) {
  .skills { grid-template-columns: repeat(2, minmax(0, max-content)); }
}
@media print {
  .skills { display: block; margin: -6px -9px; text-wrap: balance; }
  .skills li { display: inline-flex; vertical-align: middle; margin: 6px 9px; max-width: calc(100% - 18px); }
  .skill-item { font-size: 10.5pt; line-height: 1.65; }
  .symbol { width: 20px; height: 20px; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}
@media screen and (prefers-reduced-motion: no-preference) {
  html:not([data-motion=off], [data-motion=reduced]) .skills {
    & .symbol { transition: transform .22s var(--motion-pop); }
    & .symbol.motion-revealed { animation-delay: var(--delay); animation-fill-mode: backwards; }
    &.carousel .symbol { animation: none; }
    & li:focus-within .symbol { transform: translateY(-2px) rotate(-6deg) scale(1.1); }
    @media (hover: hover) and (pointer: fine) {
      & li:has(a):hover .symbol { transform: translateY(-2px) rotate(-6deg) scale(1.1); }
    }
  }
}

/* 首页保留等宽轮播格子，点击范围覆盖整格。 */
.carousel {
  /* 补足上下位移，命中区由固定的 li 裁切，换组时边缘也始终可点。 */
  --skill-travel: 35%;
  --skill-hit-area: calc(-1 * var(--skill-travel)) 0;
  display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: 0;
}
.carousel li { position: relative; justify-self: stretch; height: 68px; overflow: clip; }
.carousel li + li { border-left: 1px dashed var(--rule); }
.carousel .skill-item { position: absolute; inset: 0; justify-content: center; padding-inline: 8px; }
/* 平板沿用原列宽和行距。上下各用一半行距，避免相邻技能的触控区重叠。 */
@media screen and (width > 720px) and (any-pointer: coarse) {
  .skills:not(.carousel) { --skill-hit-area: -6px -10px; }
  .skills:not(.carousel) li { justify-self: stretch; }
}
@media screen and (max-width: 720px), screen and (pointer: coarse) and (max-height: 500px) {
  .skills { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  /* 单行 30px，上下各扩 7px 成为 44px 点击区，18px 行距中仍留 4px。 */
  .skills:not(.carousel) {
    --skill-hit-area: -7px 0;
    gap: 18px clamp(12px, 20cqw - 48px, 24px);
    align-items: center;
  }
  .skills:not(.carousel) li { justify-self: stretch; }
  .skills:not(.carousel) .skill-item { min-height: 30px; }
  .carousel li { height: 54px; }
  .carousel li:only-child { grid-column: 1 / -1; }
  .carousel li:nth-child(3) { border-left: 0; }
  .carousel li:nth-child(n + 3) { border-top: 1px dashed var(--rule); }
  .carousel .skill-item { padding-inline: 3px; line-height: 1.3; }
}
@container (max-width: 299px) {
  .carousel .skill-item { padding-inline: 2px; letter-spacing: -.02em; }
}
.rotate-enter { animation: fade-in .26s var(--delay) both, slide-in .32s var(--motion-out) var(--delay) both; }
.rotate-leave { animation: fade-out .26s var(--delay) both, slide-out .32s var(--motion-out) var(--delay) both; }
@keyframes fade-in { from { opacity: 0; } }
@keyframes fade-out { to { opacity: 0; } }
@keyframes slide-in { from { transform: translateY(var(--skill-travel)); } }
@keyframes slide-out { to { transform: translateY(calc(-1 * var(--skill-travel))); } }
</style>
