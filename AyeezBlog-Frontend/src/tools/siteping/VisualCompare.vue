<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import PingIcon from './PingIcon.vue'
import { useTabCapture } from './tabCapture'

const props = defineProps({
  before: String, applied: Boolean, preview: Object, comparison: Object, processing: Boolean
})
const panel = ref(null)
const names = { before: '修改前', after: '修改后' }
const modes = { both: '并排', ...names }
const shots = reactive({ before: '', after: '' })
// 自动对比只展示同一次预览产生的完整图片对，不把原始标注截图混作基准。
const pair = computed(() => {
  const result = props.comparison
  return props.applied && result?.before && result.after && !result.warning ? result : null
})
const images = computed(() => ({
  before: shots.before || pair.value?.before || props.before,
  after: shots.after || pair.value?.after
}))
const ready = computed(() => !!(props.applied && images.value.before && images.value.after))
const replaced = computed(() => !!(pair.value && (shots.before || shots.after)))
const mode = ref('both')
const zoom = ref(false)
const visibleNames = computed(() => props.applied ? names : { before: names.before })
const sides = computed(() => mode.value === 'both' ? Object.keys(visibleNames.value) : [mode.value])
const busy = ref('')
const disabled = computed(() => !!busy.value || props.processing)
const error = ref('')
const { canCapture, capture, cancel } = useTabCapture()
let revision = 0

function select(next) {
  mode.value = next
  zoom.value = false
}

function toggleZoom(side) {
  zoom.value = !zoom.value
  mode.value = zoom.value || ready.value ? side : 'both'
}

// 原始截图由父组件持有。只释放在本组件中创建的地址。
function replace(side, src = '') {
  if (shots[side]) URL.revokeObjectURL(shots[side])
  shots[side] = src
}

function clear(all = true) {
  revision++
  cancel()
  busy.value = error.value = ''
  select('both')
  if (all) replace('before')
  replace('after')
}

watch(() => props.before, () => clear())
watch([() => props.applied, () => props.processing, () => props.comparison], () => clear(!!pair.value))
watch(pair, result => {
  if (result) panel.value?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })
onBeforeUnmount(() => clear())

async function load(side, file) {
  if (disabled.value || (side === 'after' && !props.applied)) return
  const ticket = ++revision
  busy.value = side
  error.value = ''
  let url
  try {
    if (file && (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024)) {
      throw new Error('请选择 15 MB 以内的 PNG、JPG 或 WebP 图片。')
    }
    const blob = file || await capture()
    if (ticket !== revision) return
    if (!blob) throw new Error('未获取到画面，请导入截图。')
    const image = new Image()
    image.src = url = URL.createObjectURL(blob)
    await image.decode()
    if (ticket !== revision) return
    if (image.naturalWidth * image.naturalHeight > 36000000) throw new Error('图片分辨率过大，请截取需要比较的区域。')
    replace(side, url)
    url = null
    select('both')
  } catch (e) {
    if (ticket !== revision) return
    error.value = e.name === 'Error' ? e.message : '无法读取画面，请重新选择或导入截图。'
  } finally {
    if (url) URL.revokeObjectURL(url)
    if (ticket === revision) busy.value = ''
  }
}

function pick(side, input) {
  const file = input.files[0]
  input.value = ''
  if (file) load(side, file)
}
</script>

<template>
  <section id="sp-visual-compare" ref="panel" :aria-label="$t('页面效果对比')" @dragover.stop.prevent @drop.stop.prevent>
    <div class="compare-head">
      <strong>{{ $t('页面效果对比') }}</strong>
      <div v-if="ready" class="group" role="group" :aria-label="$t('对比方式')"
        :style="{ '--n': 3, '--shift': Object.keys(modes).indexOf(mode) * 100 + '%' }">
        <button v-for="(label, key) in modes" :key="key" type="button" :aria-pressed="key === mode"
          @click="select(key)">{{ $t(label) }}</button>
      </div>
    </div>
    <p v-if="processing && preview" class="muted" role="status">{{ $t('正在截取写入前后的本地预览…') }}</p>
    <p v-else-if="replaced" class="muted">
      {{ $t('已手动换图。') }}<button type="button" class="quiet" :disabled="disabled" @click="clear()">{{ $t('恢复自动对比') }}</button>
    </p>
    <p v-else-if="pair" class="muted" role="status">
      {{ $t('已自动刷新并截图。') }}<template v-if="pair.unchanged">{{ $t('两张截图相同，请核对预览地址和构建状态。') }}</template>
      <template v-else>{{ $t('点击图片可放大查看。') }}</template>
    </p>
    <p v-else-if="applied && comparison?.warning && !ready" class="warning" role="alert">
      {{ $t('代码已写入，无需重复写入。') }}{{ $t(comparison.warning) }}
    </p>
    <p v-else-if="!applied && preview" class="muted">
      {{ $t(`确认后将自动截取修改前后的${preview.mobile ? '手机' : '电脑'}画面（${preview.width} × ${preview.height}）。 独立本地预览不会使用浏览器的登录状态。`,
        `After approval, before and after screenshots will be captured automatically on ${preview.mobile ? 'mobile' : 'desktop'} (${preview.width} × ${preview.height}). The local preview uses a separate session without your login.`) }}
    </p>
    <p v-else-if="!ready" class="muted">{{ applied ? $t('请刷新目标页面，保持相同窗口尺寸和滚动位置，再添加修改后截图。') :
      $t('可先留一张修改前截图。截取标签页只取一帧，对比图仅在本页查看。') }}</p>
    <div class="sources">
      <div v-for="(label, side) in visibleNames" :key="side" class="source-row"
        @drop.stop.prevent="$event.dataTransfer.files[0] && load(side, $event.dataTransfer.files[0])">
        <b>{{ $t(label) }}</b>
        <span v-if="busy === side" class="muted" role="status">{{ $t('正在读取…') }}</span>
        <label class="plain pick">
          <PingIcon name="image" />{{ images[side] ? $t('换图') : $t('选图') }}
          <input :id="'sp-visual-' + side" type="file" accept="image/png,image/jpeg,image/webp" :disabled="disabled"
            :aria-label="$t(`选择${label}截图`, `Select screenshot · ${$t(label)}`)" @change="pick(side, $event.target)">
        </label>
        <button v-if="canCapture" type="button" class="quiet" :disabled="disabled"
          :aria-label="$t(`截取${label}标签页`, `Capture tab · ${$t(label)}`)" @click="load(side)"><PingIcon name="pc" />{{ $t('截取标签页') }}</button>
      </div>
    </div>
    <p v-if="error" class="warning" role="alert">{{ $t(error) }}</p>
    <div v-if="images.before || images.after" class="frames" data-lenis-prevent
      :class="{ paired: sides.length === 2, zoom }">
      <figure v-for="side in sides" :key="side">
        <figcaption>{{ $t(names[side]) }}</figcaption>
        <button v-if="images[side]" type="button" :aria-label="(zoom ? $t('适应宽度') : $t('查看原图')) + $t('，', ', ') + $t(names[side])"
          @click="toggleZoom(side)">
          <img :src="images[side]" :alt="$t(`${names[side]}截图`, `${$t(names[side])} screenshot`)" draggable="false"
            :style="pair && preview && !shots[side] ? { aspectRatio: 'auto ' + preview.width + ' / ' + preview.height } : null">
        </button>
        <span v-else class="placeholder muted">{{ $t('待添加截图') }}</span>
      </figure>
    </div>
  </section>
</template>

<style scoped>
#sp-visual-compare { display: grid; grid-template-columns: minmax(0,1fr); gap: 10px; padding-top: 14px; border-top: 1px solid var(--line); scroll-margin-top: 100px; }
.compare-head, .sources, .source-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.compare-head { justify-content: space-between; font-size: 14px; }
.compare-head .group { max-width: 100%; }
@container sp (max-width: 360px) {
  #sp-visual-compare .compare-head .group button { padding-inline: 3px; white-space: normal; text-align: center; }
}
.sources { gap: 4px 18px; }
.source-row { flex: 1 1 250px; }
.source-row b { font-weight: 500; margin-right: auto; }
#sp-visual-compare .pick, #sp-visual-compare .quiet { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; padding: 5px 8px; min-height: 32px; }
.pick { position: relative; overflow: hidden; }
.pick:focus-within { outline: 2px solid var(--focus); }
.pick input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.frames { display: grid; grid-template-columns: 1fr; gap: 1px; border: 1px solid var(--line); border-radius: 8px; background: var(--line); max-height: 52dvh; overflow: auto; }
.frames.paired { grid-template-columns: repeat(2,minmax(0,1fr)); }
figure { background: var(--ground); margin: 0; min-width: 0; }
figcaption { position: sticky; top: 0; background: var(--ground); text-align: center; color: var(--soft); font-size: 12px; padding: 5px; }
#sp-visual-compare .frames button { display: block; cursor: zoom-in; width: 100%; }
.frames img { display: block; width: 100%; height: auto; }
#sp-visual-compare .zoom button { cursor: zoom-out; width: max-content; }
.zoom img { max-width: none; width: auto; }
.placeholder { display: grid; place-items: center; min-height: 80px; }
@media (pointer:coarse) {
  #sp-visual-compare .pick, #sp-visual-compare .quiet { min-height: 44px; }
}
</style>
