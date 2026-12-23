<script setup>
import { settings, saveSettings } from '../center/member'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { marks } from '@/assets/portfolioMarks'

// 两组立体图标来自 3dicons V1 (CC0)，技术图标复用首页技术墙的 symbol。
const modes = {
  DESIGN: ['game', 'hourglass', 'image', 'rocket', 'compass', 'battery', 'lamp', 'coffee-cup', 'weather', 'bezier'],
  SKILL: Object.values(marks),
  PRISM: ['star', 'flash', 'heart', 'rocket', 'camera', '3d', 'bulb', 'fire', 'bell'],
  OFF: [],
}
const choices = Object.keys(modes)
const key = 'xia-home-trail'
const media = window.matchMedia('(min-width: 769px) and (any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)')
const available = ref(media.matches)
const mode = ref('DESIGN')
const layer = ref(null)
const icons = computed(() => modes[mode.value])
const distance = 80
const duration = 950
let frame, last, pointer, follow, index = 0, order = 0

function cycle() {
  mode.value = choices[(choices.indexOf(mode.value) + 1) % choices.length]
  try {
    localStorage.setItem(key, mode.value)
    saveSettings({trail:mode.value}).catch(e => window.alert(e.message))
  } catch { /* 禁用本地存储时只在当前页面生效 */ }
}

function reset() {
  cancelAnimationFrame(frame)
  frame = last = pointer = follow = null
  index = order = 0
  layer.value?.getAnimations({ subtree: true }).forEach(animation => animation.cancel())
}

function move(event) {
  if (event.pointerType !== 'mouse' || event.buttons) return
  if (event.target?.closest?.('[data-no-trail]')) {
    if (pointer) reset()
    return
  }
  pointer = { x: event.clientX, y: event.clientY }
  if (!follow) follow = { ...pointer }
  if (!frame) frame = requestAnimationFrame(render)
}

// 一个图层循环复用，前半程追上光标，后半程在原位缩小淡出。
function render() {
  frame = null
  if (!layer.value || !pointer) return
  follow.x += (pointer.x - follow.x) * 0.1
  follow.y += (pointer.y - follow.y) * 0.1
  if (!last || Math.hypot(pointer.x - last.x, pointer.y - last.y) > distance) {
    const icon = layer.value.children[index]
    index = (index + 1) % icons.value.length
    icon.getAnimations().forEach(animation => animation.cancel())
    icon.style.zIndex = ++order
    const start = 'translate3d(' + follow.x + 'px,' + follow.y + 'px,0)'
    const end = 'translate3d(' + pointer.x + 'px,' + pointer.y + 'px,0)'
    const tilt = (index % 2 ? 1 : -1) * (8 + index * 2)
    icon.animate([
      { transform: start + ' scale(.65)', opacity: 1, easing: 'cubic-bezier(.25,.46,.45,.94)' },
      { transform: end + ' rotate(' + tilt + 'deg)', offset: 0.44, opacity: 1, easing: 'cubic-bezier(.165,.84,.44,1)' },
      { transform: end + ' translateY(35px) rotate(' + tilt * 2 + 'deg) scale(.3)', opacity: 0 },
    ], duration)
    last = pointer
  }
  // 静止后停止请求帧，不给原有滚动动画增加常驻开销。
  if (Math.hypot(pointer.x - follow.x, pointer.y - follow.y) > 0.5) frame = requestAnimationFrame(render)
}

function syncMedia() {
  available.value = media.matches
}
watch(() => settings.value.trail, trail => { if (choices.includes(trail)) mode.value=trail })
watch([mode, available, () => settings.value.motion], (_, __, onCleanup) => {
  if (!available.value || !icons.value.length || ['off','reduced'].includes(settings.value.motion)) return
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('blur', reset)
  onCleanup(() => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('blur', reset)
    reset()
  })
}, { immediate: true })

onMounted(() => {
  try {
    const saved = settings.value.trail || localStorage.getItem(key)
    if (choices.includes(saved)) mode.value = saved
  } catch { /* 使用默认模式 */ }
  media.addEventListener('change', syncMedia)
})
onBeforeUnmount(() => media.removeEventListener('change', syncMedia))
</script>

<template>
  <button v-if="available" type="button" class="trail-switch" :data-mode="mode"
    :aria-label="'切换鼠标拖尾，当前 ' + mode" title="切换鼠标拖尾 · 设计 / 技术 / 渐变 / 关闭" @click="cycle">
    {{ mode }}
  </button>
  <Teleport to="body">
    <div v-if="available && icons.length" ref="layer" class="trail" aria-hidden="true">
      <span v-for="icon in icons" :key="mode + icon">
        <svg v-if="mode === 'SKILL'" viewBox="0 0 32 32" fill="currentColor">
          <use :href="'#' + icon" />
        </svg>
        <img v-else :src="'/trail/' + mode.toLowerCase() + '/' + icon + '.png'" alt="" draggable="false" />
      </span>
    </div>
  </Teleport>
</template>

<style scoped>
.trail-switch {
  --tone: #f7d252;
  width: 68px;
  flex: none;
  margin-right: auto;
  color: var(--ink);
  background: transparent;
  border: 1px solid var(--tone);
  font: 12px/25px var(--mono);
  padding: 0;
  border-radius: 36px;
  transition: background .25s, box-shadow .25s;
}
[data-mode='SKILL'] { --tone: #4da7e8; }
[data-mode='PRISM'] { --tone: #6cc999; }
[data-mode='OFF'] { --tone: var(--rule); }
.trail-switch:not([data-mode='OFF']) {
  color: #191918;
  background: var(--tone);
  box-shadow: 0 2px 15px color-mix(in srgb, var(--tone) 38%, transparent);
}
.trail-switch:hover {
  background: var(--tone);
  color: #151515;
  box-shadow: 0 0 12px 4px color-mix(in srgb, var(--tone) 50%, transparent);
}
[data-mode='OFF']:hover { color: var(--ink); }
.trail {
  position: fixed;
  inset: 0;
  z-index: 99;
  pointer-events: none;
  overflow: hidden;
  contain: strict;
}
.trail span {
  position: absolute;
  top: -36px;
  left: -36px;
  width: 72px;
  height: 72px;
  opacity: 0;
  display: grid;
  place-items: center;
}
.trail img { width: 100%; height: 100%; object-fit: contain; }
.trail svg {
  width: 65%;
  filter: drop-shadow(0 4px 5px #1112);
}
.trail span:nth-child(1) { color: #e45b32; }
.trail span:nth-child(2) { color: #40b883; }
.trail span:nth-child(4) { color: #168bff; }
.trail span:nth-child(5) { color: #6bb536; }
.trail span:nth-child(6) { color: #3977c1; }
.trail span:nth-child(7) { color: #e24138; }
.trail span:nth-child(8) { color: #a259ff; }
</style>
