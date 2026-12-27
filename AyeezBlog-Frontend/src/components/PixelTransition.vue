<script setup>
// 基于 Vue Bits 的 PixelTransition 精简适配，原作者 David Haz，授权声明见 public/motion-licenses.txt。
import { onBeforeUnmount, ref, watch } from 'vue'
import { motionEnabled } from '@/utils/motion'

// 仅保留像素波纹。外层相册链接和演示按钮各自负责焦点、键盘及触摸交互。
const props = defineProps({ active: Boolean })
const canvas = ref(null)
const shown = ref(props.active)
const columns = 22
const duration = 440
let frame, last, progress = props.active ? 1 : 0
let cells, context

function draw(now) {
  const step = motionEnabled() ? Math.max(0, Math.min(1, (now - last) / duration)) : 1
  last = now
  progress = props.active ? Math.min(1, progress + step) : Math.max(0, progress - step)
  shown.value = progress >= .5
  const { width, height } = canvas.value
  context.clearRect(0, 0, width, height)
  // 首帧时间戳可能略早于触发事件，只有抵达当前目标才停止。
  if (progress === Number(props.active)) {
    frame = null
    return
  }
  const covering = progress < .5
  const local = covering ? progress * 2 : progress * 2 - 1
  for (const cell of cells) {
    if ((local >= cell.delay) !== covering) continue
    context.fillStyle = cell.color
    context.fillRect(cell.x, cell.y, 1, 1)
  }
  frame = requestAnimationFrame(draw)
}

// 同一段进度可直接反向播放，快速移入、移出不会排队或跳回旧图。
watch(() => props.active, active => {
  if (frame != null) return
  const el = canvas.value
  context = el?.getContext('2d')
  if (!motionEnabled() || !el?.clientWidth || !context) {
    progress = active ? 1 : 0
    shown.value = active
    return
  }
  const rows = Math.max(1, Math.round(columns * el.clientHeight / el.clientWidth))
  el.width = columns
  el.height = rows
  const tones = ['#639587', '#9dc9ae', '#f0dcab', '#e6b464']
  cells = Array.from({ length: columns * rows }, (_, i) => {
    const x = i % columns, y = Math.floor(i / columns)
    const radius = Math.hypot(x + .5 - columns / 2, y + .5 - rows / 2)
    const delay = radius / Math.hypot(columns / 2, rows / 2) * .7 + Math.random() * .3
    return { x, y, delay, color: tones[Math.floor(Math.random() * tones.length)] }
  })
  last = performance.now()
  frame = requestAnimationFrame(draw)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <span class="pixel-swap">
    <slot :second="shown" />
    <canvas ref="canvas" aria-hidden="true" />
  </span>
</template>

<style scoped>
.pixel-swap, canvas { display:block; position:absolute; inset:0; width:100%; height:100%; border-radius:inherit; }
.pixel-swap { overflow:hidden; }
canvas { pointer-events:none; image-rendering:pixelated; }
</style>
