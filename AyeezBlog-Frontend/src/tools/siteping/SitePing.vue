<script setup>
import { t } from '../../i18n/index.js'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import WorkbenchHeader from './WorkbenchHeader.vue'
import WebPreview from './WebPreview.vue'
import AnnotationStage from './AnnotationStage.vue'
import Inspector from './Inspector.vue'
import TaskPreview from './TaskPreview.vue'
import Simulation from './Simulation.vue'
import { composeTask, copyTask } from './task'
import { canSend, local } from './localConnection'
import { localPreviewURL } from './previewTarget.js'
import { BLOG_LINK_BOX, createJob } from './simulation'
import blogExample from './blog-example.jpg'
import './siteping.css'

const root = ref(null)
const header = ref(null)
const stage = ref(null)
const inspector = ref(null)
const preview = ref(null)
const sources = reactive([
  { name: '山行志', url: 'shanxing.example/routes/yubeng', logo: 'mount', project: 'TrailWeb' },
  { name: '豆屿咖啡', url: 'mellow.example/products/yunnan', logo: 'cafe', project: 'ShopWeb' },
])
const site = ref(0)
const view = ref(0)
const source = computed(() => sources[site.value])
const key = computed(() => site.value + '-' + view.value)
const tool = ref('pick')
const hideMarks = ref(false)
const collapsed = ref(false)
const hasTray = ref(false)
const editing = ref(false)
const hover = ref(-1)
const warning = ref('')
const warningText = computed(() => typeof warning.value === 'function' ? warning.value() : t(warning.value))
const message = ref('')
const job = shallowRef(null)
const task = shallowRef(null)
const reviewing = ref(false)
const thumbnail = ref('')
let uid = 0
let loadSerial = 0
let messageTimer
let previousSite = 0

function notify(text) {
  clearTimeout(messageTimer)
  message.value = text
  if (text)
    messageTimer = setTimeout(() => {
      message.value = ''
    }, 3400)
}

// 一张图、一种预览尺寸一份草稿。截图、路径和标注均不写入账号或浏览器存储。
function initialDraft() {
  const list = []
  if (site.value === 0 && view.value === 0) {
    list.push(
      {
        uid: ++uid,
        id: 'hero-title',
        title: '路线标题',
        locate: 'button.hero-title',
        scope: 2,
        note: '标题改成「雨崩冰湖一日徒步」，让人一眼能看出行程时长。',
      },
      {
        uid: ++uid,
        id: 'add-to-trip',
        title: '加入行程',
        locate: 'button.add-to-trip',
        scope: 0,
        note: '把「加入行程」改成「加入我的行程」，圆角调到 12px，保留原来的点击逻辑。',
      }
    )
  } else if (source.value.example) {
    list.push({
      uid: ++uid,
      box: BLOG_LINK_BOX,
      title: '截图区域',
      locate: '689 · 495 · 94 · 44 px',
      scope: 0,
      note: '把简历卡片上的「立即制作」改成「开始制作」，保留箭头图标和原有跳转。',
    })
  }
  return reactive({ list, active: list.length - 1, removed: null, original: '', edited: '' })
}
const drafts = new Map()
function currentDraft() {
  if (!drafts.has(key.value)) drafts.set(key.value, initialDraft())
  return drafts.get(key.value)
}
const draft = ref(currentDraft())
const current = computed(() => draft.value.list[draft.value.active])
function switchSource(index, device = 0) {
  if (reviewing.value) return
  header.value?.dismiss()
  if (site.value === index && view.value === device) return
  if (!source.value.live) previousSite = site.value
  loadSerial++
  site.value = index
  view.value = device
  draft.value = currentDraft()
  task.value = null
  thumbnail.value = ''
  tool.value = source.value.shot ? 'box' : 'pick'
  hideMarks.value = collapsed.value = editing.value = false
  hover.value = -1
  warning.value = ''
  notify('')
}

function openWebsite(url) {
  let index = sources.findIndex(item => item.live && item.url === url)
  if (index === -1) {
    index = sources.push({ name: new URL(url).host, url, logo: 'globe', live: true }) - 1
  }
  switchSource(index)
}

async function importShot(file, example = false) {
  if (reviewing.value || job.value || (!file && !example)) return
  const serial = ++loadSerial
  const web = !example && source.value.live ? source.value : null
  if (example) {
    const index = sources.findIndex((s) => s.example)
    if (index >= 0) return switchSource(index)
  } else if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    return notify('请选择 15 MB 以内的 PNG、JPG 或 WebP 图片。')
  }
  const img = new Image()
  const src = example ? blogExample : URL.createObjectURL(file)
  let accepted = false
  try {
    img.src = src
    await img.decode()
    if (serial !== loadSerial) return
    const { naturalWidth: width, naturalHeight: height } = img
    if (!width || !height || width * height > 36000000 || Math.max(width / height, height / width) > 16) {
      return notify('图片过长或分辨率过大，请截取需要修改的部分。')
    }
    const number = sources.length - 1
    sources.push({
      get name() {
        if (example) return t('博客作品页')
        return web ? web.name + t(' 截图', ' screenshot') : t('网页截图 ', 'Screenshot ') + number
      },
      // 仅本机预览保留路由参数。站点匹配和发送给模型的任务仍去掉查询串和片段。
      url: example ? '/projects' : web ? (local && localPreviewURL(web.url)) || web.url.split(/[?#]/)[0] : '',
      previewUrl: '',
      project: example ? 'AyeezBlog' : '',
      logo: 'image',
      shot: true,
      example,
      src,
      img,
      width,
      height,
    })
    accepted = true
    switchSource(sources.length - 1)
  } catch {
    if (serial === loadSerial) notify('图片解析失败，请换一张截图重试。')
  } finally {
    if (!example && !accepted) URL.revokeObjectURL(src)
  }
}
function paste(event) {
  const file = event.clipboardData?.files[0]
  if (!file || job.value || reviewing.value || event.target.closest?.('input,textarea,[contenteditable]')) return
  if (event.target !== document.body && !root.value.contains(event.target)) return
  event.preventDefault()
  importShot(file)
}
function drop(event) {
  if (!event.dataTransfer.files.length) return
  event.preventDefault()
  if (!reviewing.value) importShot(event.dataTransfer.files[0])
}
function choose(i, edit = false) {
  if (!draft.value.list[i]) return
  warning.value = ''
  collapsed.value = hideMarks.value = false
  draft.value.active = i
  editing.value = edit || !current.value.note.trim()
  if (editing.value) inspector.value?.focusNote()
}
function add(mark) {
  const d = draft.value
  const match = mark.id ? d.list.findIndex((item) => item.id === mark.id) : -1
  if (match >= 0) return choose(match, true)
  const { shot, width, height } = source.value
  const scope = shot ? Number(height > width * 1.3) : view.value
  const index = current.value && !current.value.note.trim() ? d.active : d.list.length
  if (index >= 8) return notify('最多添加 8 条标注。')
  d.list[index] = { uid: ++uid, ...mark, note: '', scope }
  d.removed = null
  choose(index, true)
}
function finish() {
  if (!current.value?.note.trim()) {
    warning.value = '请先填写修改要求，或删除这条标注。'
    inspector.value.focusNote()
    return
  }
  editing.value = false
  warning.value = ''
}
function remove() {
  const d = draft.value
  d.removed = { i: d.active, item: d.list.splice(d.active, 1)[0] }
  d.active = Math.min(d.active, d.list.length - 1)
  editing.value = false
  warning.value = ''
  hover.value = -1
}
function undo() {
  const d = draft.value
  if (!d.removed) return
  const { i, item } = d.removed
  d.list.splice(i, 0, item)
  d.removed = null
  choose(i)
}

// 预览打开时画布会隐藏，提前记录框内元素，避免拿到零尺寸的 DOM。
function prepare() {
  const d = draft.value
  if (!current.value || job.value) return
  const missing = d.list.findIndex((item) => !item.note.trim())
  if (missing !== -1) {
    choose(missing, true)
    warning.value = () => t(`请先填写第 ${missing + 1} 条标注的修改要求。`, `Describe the change for annotation ${missing + 1} first.`)
    return
  }
  stage.value.cancel()
  const items = stage.value.collect()
  const original = composeTask(source.value, view.value, items)
  if (original !== d.original) d.original = d.edited = original
  warning.value = ''
  return items
}
function openPreview(items = prepare()) {
  if (!items) return
  thumbnail.value = stage.value.thumbnail()
  task.value = items
  nextTick(() => root.value?.scrollIntoView({ block: 'start' }))
}
// 真正发送只能来自一次明确点击，打开预览和恢复草稿都不触发。
async function sendDirect() {
  if (task.value || job.value || !canSend(source.value)) return
  const items = prepare()
  if (!items) return
  loadSerial++
  openPreview(items)
  await nextTick()
  preview.value?.openProject(true)
}
function back() {
  task.value = null
  thumbnail.value = ''
  nextTick(() => root.value?.querySelector('#sp-create')?.focus({ preventScroll: true }))
}
async function quickCopy() {
  const items = prepare()
  if (!items) return
  const d = draft.value
  const copied = await copyTask(d.edited)
  if (!root.value || draft.value !== d || job.value) return
  if (copied) return notify('已复制任务文本。' + (source.value.shot ? '请在任务预览中另存标注图。' : ''))
  openPreview(items)
  await nextTick()
  preview.value?.selectText()
}
async function send(read = false) {
  const items = task.value || prepare()
  if (!items || job.value) return
  if (canSend(source.value)) {
    openPreview(items)
    await nextTick()
    preview.value?.openAnalysis()
    return
  }
  if (!source.value.project) {
    if (task.value) back()
    warning.value = '请先选择目标项目，再开始演示。'
    inspector.value.focusProject()
    return
  }
  if (!draft.value.edited.trim()) {
    openPreview(items)
    await nextTick()
    preview.value?.selectText()
    return
  }
  loadSerial++
  const { project, url, shot, example } = source.value
  const { original, edited } = draft.value
  job.value = createJob({
    items,
    project,
    origin: url,
    original,
    edited,
    read,
    isShot: !!shot,
    view: view.value,
    example,
  })
  task.value = null
  thumbnail.value = ''
  hideMarks.value = collapsed.value = editing.value = false
  hover.value = -1
  notify('')
  await nextTick()
  root.value?.querySelector('#sp-review')?.scrollIntoView({ block: 'nearest' })
}
function shortcut(e) {
  if (e.isComposing || job.value) return
  if (e.key === 'Escape') {
    stage.value?.cancel()
    header.value.dismiss()
    return
  }
  if (source.value.live) return
  if (
    hasTray.value ||
    task.value ||
    e.target.closest('textarea,input,select') ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.repeat
  )
    return
  const k = e.key.toLowerCase()
  if (k === 'v' && !source.value.shot) tool.value = 'pick'
  if (k === 'r') tool.value = 'box'
  if (k === 'h') hideMarks.value = !hideMarks.value
}
let observer
onMounted(() => {
  document.addEventListener('paste', paste)
  observer = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width <= 690) collapsed.value = false
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => {
  loadSerial++
  clearTimeout(messageTimer)
  document.removeEventListener('paste', paste)
  observer?.disconnect()
  for (const item of sources) if (item.shot && !item.example) URL.revokeObjectURL(item.src)
})
</script>

<template>
  <div class="page-width siteping-page" data-no-trail>
    <RouterLink class="siteping-back" to="/projects"><ToolIcon n="chevron-left" :s="16" />{{ $t('返回作品页') }}</RouterLink>
    <section id="sp-workbench" ref="root" :aria-label="$t('SitePing 网页标注工作台')"
      :class="{locked:job,'task-open':task,'focus-mode':collapsed}"
      @keydown="shortcut" @dragover="($event.dataTransfer.types.includes('Files') && $event.preventDefault())" @drop="drop">
      <WorkbenchHeader ref="header" :sources="sources" :site="site" :tool="tool" :hide-marks="hideMarks"
        :collapsed="collapsed" :locked="!!job || reviewing" @site="switchSource" @tool="tool=$event" @toggle="collapsed=!collapsed"
        @web="openWebsite" @hide="hideMarks=!hideMarks" @import="importShot" @tray="hasTray=$event" />
      <Transition name="sp-fade"><div v-if="message" id="sp-message" class="banner" role="status">{{ $t(message) }}</div></Transition>
      <WebPreview v-if="source.live" :key="site" :url="source.url" :inert="hasTray" @capture="importShot" @back="switchSource(previousSite)" />
      <div v-else id="sp-edit" class="parts" :hidden="!!task" :inert="hasTray">
        <AnnotationStage :key="key" ref="stage" :source="source" :site="site" :view="view" :tool="tool" :list="draft.list"
          :active="draft.active" :hover="hover" :hide-marks="hideMarks" :job="job"
          @view="switchSource(site,$event)" @url="source.url=$event.trim(); source.previewUrl=''" @preview-url="source.previewUrl=$event"
          @add="add" @edit="choose($event,true)" @hover="hover=$event" />
        <Inspector v-if="!job" ref="inspector" :source="source" :list="draft.list" :active="draft.active" :previewing="!!task"
          :hover="hover" :editing="editing" :can-undo="!!draft.removed" :warning="warningText"
          @choose="choose" @edit="choose($event,true)" @hover="hover=$event" @note="current.note=$event;warning=''"
          @scope="current.scope=$event" @finish="finish" @cancel="editing=false;warning=''" @remove="remove" @undo="undo"
          @project="source.project=$event;warning=''" @preview="openPreview()" @copy="quickCopy" @direct="sendDirect" @send="send" />
        <Simulation v-else :job="job" @exit="job=null" @result="stage.showResult()" />
      </div>
      <TaskPreview v-if="task" ref="preview" v-model="draft.edited" v-model:active="reviewing" :inert="hasTray" :source="source" :items="task"
        :thumbnail="thumbnail" @back="back" @send="send" />
    </section>
  </div>
</template>
