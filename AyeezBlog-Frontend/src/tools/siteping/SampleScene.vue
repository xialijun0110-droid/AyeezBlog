<script setup>
import { computed, ref, watchPostEffect } from 'vue'
import PingIcon from './PingIcon.vue'
import peakUrl from './siteping-peak.jpg'

const props = defineProps({
  site: { type: Number, required: true },
  changes: { type: Object, default: () => ({}) },
})
const coffee = computed(() => props.site === 1)
const name = computed(() => coffee.value ? '豆屿咖啡' : '山行志')
const route = computed(() => coffee.value ? '咖啡豆' : '探索路线')
const guide = computed(() => coffee.value ? '冲煮指南' : '徒步指南')
const canvas = ref(null)
const facts = [
  { id: 'distance', label: '徒步距离', value: '14.6', unit: 'km' },
  { id: 'ascent', label: '累计爬升', value: '880', unit: 'm' },
  { id: 'duration', label: '预计用时', value: '7', unit: 'h' },
]

// 标注始终按 data-el 定位，预览改名后仍指向同一个元素。
function target(id, label) {
  const edit = props.changes[id]
  const style = edit?.style
  return {
    type: 'button',
    class: id,
    'data-el': id,
    'aria-label': edit?.label ?? label,
    style: style?.borderRadius ? { ...style, overflow: 'hidden' } : style,
  }
}

// 固定咖啡豆位置和纸面颗粒，切换设备或对比修改前后时，商品图保持一致。
function paintCoffee(ctx) {
  let seed = 933
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function polygon(points, color) {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function dot(x, y, r, color) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  function gradient(from, to, colors) {
    const paint = ctx.createLinearGradient(0, from, 0, to)
    colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color))
    return paint
  }

  const { width, height } = ctx.canvas
  ctx.setTransform(width / 600, 0, 0, height / 700, 0, 0)
  rect(0, 0, 600, 700, gradient(0, 700, ['#f3e8d8', '#eee0c9', '#dcc6a9']))
  polygon([[0,280], [600,70], [600,0], [0,0]], '#fbf2df95')
  polygon([[0,490], [600,270], [600,350], [0,570]], '#ead2b150')
  ctx.save()
  ctx.translate(300, 604)
  ctx.scale(1, .14)
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 260)
  shadow.addColorStop(0, '#46280fde')
  shadow.addColorStop(1, '#31130000')
  dot(10, 0, 258, shadow)
  ctx.restore()

  ctx.save()
  ctx.translate(300, 350)
  ctx.rotate(-.075)
  ctx.translate(-300, -350)
  polygon([[152,107], [480,107], [465,268], [491,572], [439,610], [168,603], [119,575], [149,267]],
    gradient(100, 600, ['#572312', '#b9441d', '#be5724', '#80320e']))
  polygon([[152,107], [480,107], [444,150], [458,548], [439,610], [141,596], [165,545], [161,149]],
    gradient(117, 610, ['#d35725', '#f47e3b', '#ee7033', '#ce4917']))
  for (let i = 0; i < 8; i++) rect(155, 114 + i * 3, 317, 1.5, '#63200046')
  rect(181, 193, 247, 314, '#fff3dc')
  ctx.fillStyle = '#392419'
  ctx.font = 'bold 36px Georgia'
  ctx.textAlign = 'center'
  ctx.fillText('Mellow', 304, 248)
  ctx.font = '13px Arial'
  ctx.fillText('S I N G L E   O R I G I N', 304, 276)
  dot(318, 355, 44, '#e46831')
  polygon([[181,390], [236,334], [282,381], [335,354], [428,396], [428,443], [181,443]], '#a5aa8d')
  polygon([[181,387], [259,404], [351,374], [428,408], [428,443], [181,443]], '#436256')
  polygon([[181,430], [244,399], [335,426], [428,409], [428,443], [181,443]], '#233e34')
  ctx.fillStyle = '#473126'
  ctx.font = 'bold 18px Arial'
  ctx.fillText('YUNNAN   ·   200 g', 304, 481)
  ctx.restore()

  for (let i = 0; i < 16; i++) {
    const x = rand() < .5 ? 38 + rand() * 120 : 424 + rand() * 142
    ctx.save()
    ctx.translate(x, 499 + rand() * 160)
    ctx.rotate(rand() * 4)
    ctx.scale(1, .64)
    dot(2, 6, 18, '#3816023a')
    dot(0, 0, 17, gradient(-17, 17, ['#985534', '#542b1e', '#342015']))
    ctx.beginPath()
    ctx.moveTo(-15, 1)
    ctx.bezierCurveTo(-6, 7, 5, -7, 15, 1)
    ctx.strokeStyle = '#c68b5f'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }
  const pixels = ctx.getImageData(0, 0, width, height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (rand() - .5) * 15
    pixels.data[i] += noise
    pixels.data[i + 1] += noise
    pixels.data[i + 2] += noise
  }
  ctx.putImageData(pixels, 0, 0)
}

watchPostEffect(onCleanup => {
  const el = canvas.value
  const ctx = el?.getContext('2d', { willReadFrequently: coffee.value })
  if (!ctx) return
  if (coffee.value) return paintCoffee(ctx)
  const peak = new Image()
  peak.onload = () => ctx.drawImage(peak, 0, 0, el.width, el.height)
  peak.src = peakUrl
  onCleanup(() => { peak.onload = null })
})
</script>

<template>
  <div id="sp-scene">
    <div class="site-nav">
      <button v-bind="target('site-logo', name)">
        <PingIcon v-if="coffee" name="cafe" />
        <svg v-else viewBox="0 0 44 34" fill="none" aria-hidden="true">
          <path d="M1 29 16 3l6 10 4-6 17 22H31L17 12 8 29Z" fill="#165643" />
          <path d="m12 29 6-11 9 11Z" fill="#338069" />
          <circle cx="34" cy="6" r="4" fill="#e4ad49" />
        </svg>
        <span>{{ changes['site-logo']?.label ?? name }}</span>
      </button>
      <button v-bind="target('route-nav', route)" class="site-mid site-active">{{ changes['route-nav']?.label ?? route }}</button>
      <button v-bind="target('guide-nav', guide)" class="site-mid">{{ changes['guide-nav']?.label ?? guide }}</button>
      <button v-bind="target('about-nav', '关于我们')" class="site-mid">{{ changes['about-nav']?.label ?? '关于我们' }}</button>
      <button v-bind="target('favorite', coffee ? '购物袋' : '我的收藏')">
        <PingIcon :name="coffee ? 'bag' : 'save'" />{{ changes.favorite?.label }}
      </button>
      <button v-bind="target('mobile-open', '菜单')"><PingIcon name="menu" />{{ changes['mobile-open']?.label }}</button>
    </div>
    <div v-if="coffee" class="coffee">
      <button v-bind="target('product-shot', '咖啡豆主图')">
        <canvas ref="canvas" width="720" height="840" aria-hidden="true"></canvas>
      </button>
      <div class="beans">
        <button v-bind="target('region', '产地标签')">{{ changes.region?.label ?? '云南 · 保山' }}</button>
        <button v-bind="target('beans-title', '商品名称')">
          <template v-if="changes['beans-title']?.label">{{ changes['beans-title'].label }}</template>
          <template v-else>云雾庄园<br>日晒咖啡豆</template>
        </button>
        <button v-bind="target('desc', '商品描述')">
          <template v-if="changes.desc?.label">{{ changes.desc.label }}</template>
          <template v-else>柑橘 · 坚果 · 巧克力<br>中度烘焙，200 g / 袋</template>
        </button>
        <button v-bind="target('price', '商品价格')">{{ changes.price?.label ?? '¥ 86.00' }}</button>
        <button v-bind="target('order-coffee', '加入购物袋')">
          <PingIcon name="bag" />{{ changes['order-coffee']?.label ?? '加入购物袋' }}
        </button>
      </div>
    </div>
    <template v-else>
      <div class="hero">
        <button v-bind="target('scenery', '路线封面图')">
          <canvas ref="canvas" width="1942" height="809" aria-hidden="true"></canvas>
        </button>
        <div class="hero-text">
          <button v-bind="target('place', '目的地')"><PingIcon name="map" />{{ changes.place?.label ?? '云南 · 迪庆' }}</button>
          <button v-bind="target('hero-title', '路线标题')">{{ changes['hero-title']?.label ?? '雨崩 · 冰湖徒步线' }}</button>
        </div>
      </div>
      <div class="facts">
        <button v-for="fact in facts" :key="fact.id" v-bind="target(fact.id, fact.label)" class="fact">
          <small>{{ changes[fact.id]?.label ?? fact.label }}</small><strong>{{ fact.value }}<em>{{ fact.unit }}</em></strong>
        </button>
        <button v-bind="target('add-to-trip', '加入行程')">
          <PingIcon name="plus" />{{ changes['add-to-trip']?.label ?? '加入行程' }}
        </button>
      </div>
    </template>
  </div>
</template>
