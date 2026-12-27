<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import PingIcon from './PingIcon.vue'
import SampleScene from './SampleScene.vue'
import { canSend } from './localConnection.js'
import { localPreviewURL } from './previewTarget.js'
import { placePin } from './task.js'

const props = defineProps({
  source: Object,
  site: Number,
  view: Number,
  tool: String,
  list: Array,
  active: Number,
  hover: Number,
  hideMarks: Boolean,
  job: Object,
})
const emit = defineEmits(['view', 'url', 'preview-url', 'add', 'edit', 'hover'])
const stage = ref(null)
const pins = shallowRef([])
const drawing = shallowRef(null)
const corner = ref(null)
const comparing = ref(false)
const after = ref(false)
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const percent = (n) => n * 100 + '%'
function position([x, y, width, height]) {
  return { left: percent(x), top: percent(y), width: percent(width), height: percent(height) }
}

const changes = computed(() => {
  const result = {}
  if (!after.value || !props.job) return result
  for (const row of props.job.rows) {
    const item = props.list[row.index]
    for (const action of row.actions) {
      if (action.kind === 'shot') {
        result.patch = { box: item.box, text: action.value }
        continue
      }
      const edit = (result[item.id] ??= { style: {} })
      if (action.kind === 'style') edit.style[action.prop] = action.value
      else if (action.kind === 'label') edit.label = action.value
    }
  }
  return result
})
function showResult() {
  comparing.value = Boolean(props.job?.visual)
  after.value = comparing.value
}
watch(
  () => props.job,
  () => {
    comparing.value = after.value = false
    cancel()
  }
)

// 元素标注随布局重新测量，截图框选则一直按原图比例投影。
function elements() {
  const rect = stage.value.getBoundingClientRect()
  const map = new Map()
  for (const node of stage.value.querySelectorAll('[data-el]')) {
    const area = node.getBoundingClientRect()
    const box =
      area.width && rect.width && rect.height
        ? [
            (area.left - rect.left) / rect.width,
            (area.top - rect.top) / rect.height,
            area.width / rect.width,
            area.height / rect.height,
          ]
        : null
    map.set(node.dataset.el, { node, box })
  }
  return map
}
function collect() {
  const nodes = elements()
  return props.list.map((item) => {
    if (item.id) return { ...item, node: nodes.get(item.id)?.node }
    const [x, y, w, h] = item.box
    const nearby = []
    for (const { box, node } of nodes.values()) {
      if (box && box[0] + box[2] > x && box[0] < x + w && box[1] + box[3] > y && box[1] < y + h) {
        nearby.push(node.getAttribute('aria-label'))
      }
    }
    return { ...item, nearby }
  })
}
function measure() {
  const width = stage.value?.clientWidth,
    height = stage.value?.clientHeight
  if (!width || !height) return
  const nodes = elements()
  const placed = []
  props.list.forEach((item, i) => {
    let box = item.box
    if (!box) {
      const bounds = nodes.get(item.id)?.box
      if (!bounds) return
      const [x, y, w, h] = bounds
      const left = Math.max(0, x - 4 / width),
        top = Math.max(0, y - 4 / height)
      box = [left, top, Math.min(1, x + w + 4 / width) - left, Math.min(1, y + h + 4 / height) - top]
    }
    const [x, y] = box
    // 25px 水滴图标的尖角在左下方，右侧和上方各多留 6px。
    const { px, py } = placePin(box, width, height, placed, 13, 6)
    placed.push({
      i,
      uid: item.uid,
      area: position(box),
      px,
      py,
      pin: { left: px - x * width + 'px', top: py - y * height + 'px' },
    })
  })
  pins.value = placed
}
watch([() => props.list.map((item) => item.uid), changes, () => props.view], measure, { flush: 'post' })
let observer
onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(stage.value)
  measure()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancel()
})

function pick(event) {
  const el = event.target.closest('[data-el]')
  if (el && !props.job && (props.tool === 'pick' || event.detail === 0)) {
    emit('add', { id: el.dataset.el, title: el.getAttribute('aria-label'), locate: 'button.' + el.dataset.el })
  }
}

// 同一套指针逻辑支持拖动和依次点击两个对角，避免只能在电脑上框选。
let drag, frame
function point(event, rect) {
  return [
    clamp((event.clientX - rect.left) / rect.width, 0, 1),
    clamp((event.clientY - rect.top) / rect.height, 0, 1),
  ]
}
function boxFor(event) {
  const [x, y] = point(event, drag.rect),
    [a, b] = drag.start
  return [Math.min(x, a), Math.min(y, b), Math.abs(x - a), Math.abs(y - b)]
}
function start(event) {
  if (props.job || props.tool !== 'box' || drag || event.button !== 0 || event.target.closest('.sppin')) return
  event.preventDefault()
  const rect = stage.value.getBoundingClientRect()
  drag = { rect, id: event.pointerId, start: corner.value || point(event, rect) }
  stage.value.setPointerCapture(event.pointerId)
}
function move(event) {
  if (drag?.id !== event.pointerId) return
  drag.box = boxFor(event)
  if (!frame)
    frame = requestAnimationFrame(() => {
      drawing.value = drag?.box
      frame = null
    })
}
function cancel() {
  cancelAnimationFrame(frame)
  frame = drag = drawing.value = corner.value = null
}
function finish(event) {
  if (drag?.id !== event.pointerId) return
  const box = boxFor(event),
    { rect, start } = drag
  const first = !corner.value
  cancel()
  if (box[2] * rect.width < 7 || box[3] * rect.height < 7) {
    if (first) corner.value = start
    return
  }
  const { shot, width, height } = props.source
  const locate = shot
    ? box.map((v, i) => Math.round(v * (i % 2 ? height : width))).join(' · ') + ' px'
    : box.map((v) => +(v * 100).toFixed(1) + '%').join(' · ')
  emit('add', { box, title: shot ? '截图区域' : '框选区域', locate })
}
watch(() => props.tool, cancel)
function thumbnail() {
  const canvas = stage.value.querySelector('canvas')
  if (!canvas) return ''
  const small = document.createElement('canvas')
  small.width = 440
  small.height = Math.round((440 * canvas.height) / canvas.width)
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height)
  return small.toDataURL('image/jpeg', 0.85)
}
defineExpose({ collect, thumbnail, cancel, showResult })
</script>

<template>
  <section class="desk" :aria-label="$t('网站标注区')">
    <div class="tools edit-only">
      <div class="addr"><PingIcon name="globe" /><span id="sp-path" :title="source.shot ? '' : source.url">{{ source.shot ? $t('本地截图') : source.url }}</span></div>
      <span v-if="source.shot" class="muted mono">{{ source.width }} × {{ source.height }} px</span>
      <div v-else id="sp-devs" class="group devices" :style="{ '--shift': percent(view) }">
        <button v-for="(label,i) in ['电脑预览','手机预览']" :key="label" :id="i?'sp-phone':'sp-pc'" :aria-label="$t(label)" :title="$t(label)" :aria-pressed="view===i" @click="emit('view',i)"><PingIcon :name="i?'phone':'pc'" /></button>
      </div>
    </div>
    <div v-if="job" id="sp-compare">
      <strong>{{ comparing ? $t('效果对比') : $t('标注位置') }}</strong>
      <div v-if="comparing" id="sp-versions" class="group" :style="{ '--shift': after?'100%':'0%' }">
        <button :aria-pressed="!after" @click="after=false">{{ $t('修改前') }}</button>
        <button :aria-pressed="after" @click="after=true">{{ $t('修改后') }}</button>
      </div>
      <span v-else class="muted">{{ source.shot ? $t('截图标注') : view ? $t('手机端') : $t('电脑端') }}</span>
    </div>
    <label v-if="source.shot" id="sp-source" class="field">
      <span v-if="canSend(source)" class="fieldhead">{{ $t('网站地址') }} <span class="muted">{{ $t('用于匹配本机项目') }}</span></span>
      <span v-else class="fieldhead">{{ $t('页面地址或项目路径') }} <span class="muted">{{ $t('可选，仅作记录') }}</span></span>
      <input id="sp-url" :value="source.url" :readonly="!!job" maxlength="4096" autocomplete="off" :placeholder="$t('例如 shop.example.com/cart')" @input="emit('url',$event.target.value)">
    </label>
    <label v-if="canSend(source) && !job && source.url && !localPreviewURL(source.url)" class="field" style="padding-bottom: 15px">
      <span class="fieldhead">{{ $t('本地预览地址') }} <span class="muted">{{ $t('可选，写入后自动刷新对比') }}</span></span>
      <input id="sp-preview-url" :value="source.previewUrl" maxlength="4096" autocomplete="off" :placeholder="$t('例如 localhost:5173/cart')"
        @input="emit('preview-url', $event.target.value.trim())">
      <span v-if="source.previewUrl && !localPreviewURL(source.previewUrl)" class="warning">{{ $t('请填写本机 localhost 或回环地址。') }}</span>
    </label>
    <div class="screenarea" :class="{ 'result-on': after }">
      <div class="browser" :class="{narrow:view, screenshot:source.shot}" :style="source.shot ? { maxWidth:clamp(540*source.width/source.height,160,900)+'px' } : {}">
        <div id="sp-stage" ref="stage" class="stage" :inert="!!job" :data-tool="tool" @click="pick"
          @pointerdown="start" @pointermove="move" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="drag && cancel()">
          <div v-if="source.shot" id="sp-scene">
            <img :src="source.src" :width="source.width" :height="source.height" :alt="$t('待标注的网页截图')" @load="measure">
            <span v-if="changes.patch" class="shot-edit" :style="position(changes.patch.box)">{{ changes.patch.text }} ↗</span>
          </div>
          <SampleScene v-else :site="site" :changes="changes" />
          <div class="marks" :class="{invisible:hideMarks}" :inert="hideMarks">
            <div v-for="p of pins" :key="p.uid" class="area" :style="p.area"
              :class="{selected:p.i===active,peek:hover===p.i,'box-area':list[p.i]?.box}">
              <button class="sppin" :style="p.pin" :aria-label="$t('编辑标注 ')+(p.i+1)" :aria-pressed="p.i===active"
                @click.stop="cancel();emit('edit',p.i)" @pointerenter="emit('hover',p.i)" @pointerleave="emit('hover',-1)">{{ p.i+1 }}</button>
            </div>
          </div>
          <div v-if="drawing" class="draw" :style="position(drawing)"></div>
          <div v-if="corner" class="corner" :style="{left:percent(corner[0]),top:percent(corner[1])}"></div>
        </div>
      </div>
    </div>
    <div class="underlay" role="status">
      <span v-if="!job && tool==='box'">{{ corner ? $t('再点一下对角完成标注，按 Esc 取消') : $t('拖动框选，或依次点选矩形的两个对角') }}</span>
    </div>
  </section>
</template>
