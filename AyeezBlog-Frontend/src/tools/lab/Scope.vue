<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import ToolIcon from '../ToolIcon.vue'
const props = defineProps({
  lab: Object,
  run: Object,
  time: Number,
  frame: Object,
  phase: String,
  speed: Number,
  playing: Boolean
})
const emit = defineEmits(['seek', 'play', 'speed'])
const node = ref(null)
const canvas = ref(null)
const bad = computed(() => props.frame.metrics.some((m) => m.bad))
const ended = computed(() => props.time >= props.run.total)
const title = computed(() => (props.playing ? '暂停回放' : ended.value ? '重新播放' : '继续播放'))
const left = props.lab.id === 'vue' ? 61 : 30
const right = 16
let resize, theme

function point(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  emit('seek', ((e.clientX - rect.left - left) / (rect.width - left - right)) * props.run.total)
}

// 图中只绘制截至当前时刻的采样点，游标、日志和指标共用同一毫秒刻度。
function draw() {
  const { lab, run, phase, time: t } = props
  const el = canvas.value
  const width = el.clientWidth
  const dark = document.documentElement.classList.contains('dark')
  const vue = lab.id === 'vue'
  const lines = run.lines
  const top = 8,
    bottom = 91
  const max = vue ? 1 : lab.id === 'java' ? 12 : Math.max(60, Math.ceil((run.total - 100) / 100) * 50 - 50)
  if (width <= left + right) return
  const ctx = el.getContext('2d'),
    ratio = window.devicePixelRatio || 1
  if (!ctx) return
  el.width = width * ratio
  el.height = 118 * ratio
  ctx.scale(ratio, ratio)
  const plot = width - left - right
  const x = (time) => left + (time / run.total) * plot
  const y = (v) => bottom - ((bottom - top) * v) / max
  const green = dark ? '#72d7b5' : '#1d9274',
    red = dark ? '#ff947b' : '#d55538',
    blue = dark ? '#92b5fc' : '#537ad3'
  const ink = dark ? '#aaa9a6' : '#71716d',
    rule = dark ? '#393937' : '#e7e6e2'
  function line(x1, y1, x2, y2, col, weight = 1) {
    ctx.beginPath()
    ctx.strokeStyle = col
    ctx.lineWidth = weight
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  ctx.font = '11px -apple-system,BlinkMacSystemFont,sans-serif'
  ctx.fillStyle = ink
  ctx.textBaseline = 'middle'
  const ticks = width < 430 ? 3 : 5
  for (let i = 0; i <= ticks; i++) {
    const time = (i * run.total) / ticks,
      v = x(time)
    line(v, top, v, bottom, rule)
    ctx.textAlign = i === 0 ? 'left' : i === ticks ? 'right' : 'center'
    ctx.fillText(Math.round(time) + (i === ticks ? ' ms' : ''), v, 108)
  }
  if (vue) {
    ctx.textAlign = 'left'
    ;[
      [0, run.first, 26, '#1   v', phase === 'fault' ? red : blue],
      [80, 200, 66, '#2   vue', green]
    ].forEach(([a, b, base, label, col]) => {
      ctx.fillStyle = ink
      ctx.fillText(label, 0, base)
      const visible = x(Math.max(a, Math.min(b, t))) - x(a)
      ctx.fillStyle = col + '22'
      ctx.beginPath()
      ctx.roundRect(x(a), base - 9, x(b) - x(a), 18, 5)
      ctx.fill()
      if (visible > 0) {
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.roundRect(x(a), base - 9, visible, 18, 5)
        ctx.fill()
      }
      if (t >= b) {
        ctx.textAlign = 'left'
        const inside = width - x(b) < 64
        ctx.fillStyle = inside ? (dark ? '#151917' : '#fff') : ink
        ctx.fillText(b - a + ' ms', x(b) + (inside ? -47 : 7), base)
      }
    })
  } else {
    ctx.textAlign = 'right'
    const ticks = max % 4 === 0 ? 4 : 2
    for (let i = 0; i <= ticks; i++) {
      const v = (i * max) / ticks
      line(left, y(v), width - right, y(v), rule)
      ctx.fillStyle = ink
      ctx.fillText(v + '', left - 8, y(v))
    }
    const samples = lines.filter((r) => r.t <= t)
    const current = samples.at(-1)
    for (const [key, color] of [
      ['active', green],
      ['queued', red]
    ]) {
      const path = new Path2D()
      let last = 0
      path.moveTo(left, bottom)
      for (const row of samples) {
        path.lineTo(x(row.t), y(last))
        last = row[key]
        path.lineTo(x(row.t), y(last))
      }
      path.lineTo(x(t), y(current[key]))
      ctx.lineWidth = 2
      ctx.strokeStyle = color
      ctx.lineJoin = 'round'
      ctx.stroke(path)
      path.lineTo(x(t), bottom)
      path.closePath()
      ctx.fillStyle = color + '17'
      ctx.fill(path)
    }
  }
  ctx.setLineDash([3, 3])
  line(x(t), top - 1, x(t), bottom + 1, dark ? '#ffda51' : '#b98010', 1.5)
}

onMounted(() => {
  resize = new ResizeObserver(draw)
  resize.observe(canvas.value)
  theme = new MutationObserver(draw)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
watch([() => props.run, () => props.time], draw, { flush: 'post' })
onBeforeUnmount(() => {
  resize.disconnect()
  theme.disconnect()
})
</script>

<template>
  <div class="surface scope">
    <div class="row control-strip">
      <h2><ToolIcon n="activity" :s="19" />{{ $t('请求链路') }}</h2>
      <div class="actions controls">
        <button class="square" :aria-label="$t(title)" :title="$t(title)" @click="$emit('play')">
          <ToolIcon :n="playing ? 'player-pause' : ended ? 'rotate-clockwise' : 'player-play'" :s="17" />
        </button>
        <button class="speed" :title="$t('切换回放速度')" :aria-label="$t(`回放速度 ${speed} 倍`, `Playback speed ${speed}×`)" @click="$emit('speed')">
          {{ speed }}×
        </button>
      </div>
    </div>
    <section class="chain" :class="{ 'active-flow': playing }" :aria-label="$t('调用链路')">
      <div class="nodes">
        <template v-for="(label, i) in lab.names" :key="label">
          <span v-if="i > 0" class="flow"><ToolIcon n="arrow-right" :s="19" /></span>
          <button
            class="node"
            :class="{ hot: i === lab.focus && bad, recovered: i === lab.focus && phase === 'fixed' }"
            :aria-pressed="node === i"
            @click="node = node === i ? null : i"
          >
            <ToolIcon :n="lab.icons[i]" :s="23" /><strong :title="$t(label)">{{ label === '连接池' ? $t(label, 'Pool') : $t(label) }}</strong
            ><small>{{ frame.stats[i] }}</small>
          </button>
        </template>
      </div>
      <div v-if="node !== null" class="node-note"><ToolIcon n="info-circle" :s="15" />{{ $t(frame.detail[node]) }}</div>
    </section>
    <div class="graph">
      <div class="row">
        <strong>{{ $t(lab.chart) }}</strong
        ><small v-if="lab.id === 'vue'">{{ $t('横轴为发出后的时间') }}</small
        ><small v-else class="legend"><b>{{ $t('占用') }}</b><b>{{ $t('排队') }}</b></small>
      </div>
      <canvas ref="canvas" :aria-label="$t(lab.chart) + $t('，具体数字见请求明细')" role="img" @click="point" />
    </div>
    <div class="timecontrol">
      <input
        type="range"
        :aria-label="$t('回放时间')"
        min="0"
        :max="run.total"
        step="1"
        :value="time"
        @input="$emit('seek', +$event.target.value)"
      />
      <small>{{ lab.id === 'redis' ? Math.round(time * 10) / 10 : Math.floor(time) }} / {{ run.total }} ms</small>
    </div>
  </div>
</template>
