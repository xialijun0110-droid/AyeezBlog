<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { motionEnabled } from '@/utils/motion'
import PingIcon from './PingIcon.vue'
import { canSend, local } from './localConnection.js'
import { previewTarget } from './previewTarget.js'
import { cleanSource, copyTask, renderAnnotation } from './task.js'

const props = defineProps({ source: Object, items: Array, thumbnail: String })
const emit = defineEmits(['back', 'send'])
const text = defineModel({ type: String, required: true })
const preview = ref(null)
const back = ref(null)
const editor = ref(null)
const status = ref('')
const image = ref('')
const attachment = shallowRef(null)
const busy = ref(false)
const projectMode = ref(false)
const active = defineModel('active', { type: Boolean, default: false })
watch([busy, projectMode], () => { active.value = projectMode.value && busy.value }, { flush: 'sync' })
// 只在本机 Vite 开发页加载实连入口。生产包不包含连接组件。
const LocalAnalysis = import.meta.env.DEV && local ? defineAsyncComponent(() => import('./LocalAnalysis.vue')) : null
const ProjectEdit = shallowRef(null)
const projectEditor = ref(null)
const quick = computed(() => canSend(props.source))
const analyzeOnly = ref(false)
const automatic = ref(false)
let rendering
const imageError = ref(false)
const scopes = ['电脑端', '手机端', '全端']
let resize

function autoFit() {
  const field = editor.value
  if (!field) return
  field.style.height = 'auto'
  field.style.height = field.scrollHeight + 4 + 'px'
}
watch(text, () => {
  status.value = ''
  autoFit()
}, { flush: 'post' })

onMounted(async () => {
  back.value.focus({ preventScroll: true })
  if (motionEnabled()) {
    preview.value.animate?.([{ opacity: 0.3, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 195, easing: 'ease-out' })
  }
  autoFit()
  let width = editor.value.clientWidth
  resize = new ResizeObserver(() => {
    if (!editor.value || editor.value.clientWidth === width) return
    width = editor.value.clientWidth
    autoFit()
  })
  resize.observe(editor.value)
  if (!props.source.shot) return
  rendering = makeImage()
})
async function makeImage() {
  try {
    const color = getComputedStyle(preview.value).getPropertyValue('--pin').trim()
    const blob = await renderAnnotation(props.source, props.items, color)
    if (!preview.value) return
    if (blob) {
      attachment.value = blob
      image.value = URL.createObjectURL(blob)
    } else imageError.value = true
  } catch {
    imageError.value = true
  }
}
onBeforeUnmount(() => {
  active.value = false
  resize?.disconnect()
  if (image.value) URL.revokeObjectURL(image.value)
})

function valid() {
  if (text.value.trim()) return true
  status.value = '请先填写任务内容。'
  editor.value.focus()
  return false
}
function selectText() {
  if (!editor.value || !valid()) return
  editor.value.focus({ preventScroll: true })
  editor.value.select()
  status.value = '已选中全文，请按 ⌘C 或 Ctrl+C，手机上可长按复制。'
}
async function openProject(direct = false) {
  if (!import.meta.env.DEV || !local || busy.value || !valid() || (direct && !quick.value)) return
  if (props.source.previewUrl && !previewTarget(props.source, props.items)) {
    status.value = '未发送，请返回标注核对本地预览地址。'
    return
  }
  automatic.value = direct
  projectMode.value = busy.value = true
  try {
    const module = await import('./ProjectEdit.vue')
    await rendering
    if (!preview.value) return
    if (direct && !attachment.value) throw Error()
    ProjectEdit.value = module.default
    await nextTick()
    busy.value = false
    if (direct) projectEditor.value?.sendAuto()
  } catch {
    busy.value = projectMode.value = false
    status.value = '未发送，请检查标注图或重新加载本机页面。'
  }
}
function openAnalysis() {
  analyzeOnly.value = true
}
defineExpose({ selectText, openProject, openAnalysis })

async function copy() {
  if (!valid()) return
  const content = text.value
  const copied = await copyTask(content)
  if (content !== text.value) return
  if (!copied) return selectText()
  status.value = '已复制任务文本。' + (props.source.shot ? '请另附标注图。' : '')
}
</script>

<template>
  <section id="sp-task" ref="preview" class="task" :aria-label="$t('Codex 任务预览')">
    <div class="taskbar">
      <div class="flex">
        <button id="sp-back" ref="back" class="quiet" :disabled="active" @click="emit('back')"><PingIcon name="back" />{{ $t('返回标注') }}</button>
        <span class="division"></span><h3 class="section-title">{{ $t('Codex 任务预览') }}</h3>
      </div>
      <button id="sp-copy" class="plain" @click="copy"><PingIcon name="copy" />{{ $t('复制任务') }}</button>
    </div>
    <div class="taskbody">
      <div class="taskmeta">
        <div v-if="!source.shot" id="sp-mini" class="taskthumb">
          <img v-if="thumbnail" :src="thumbnail" alt="">
          <div v-for="(item, index) in items" :key="index" class="flex">
            <span class="bubble">{{ index + 1 }}</span><b class="grow">{{ $t(item.title) }}</b>
            <span class="muted">{{ $t(scopes[item.scope]) }}</span>
          </div>
        </div>
        <div class="flex">
          <b id="sp-title" class="grow tasklink">{{ source.name }}</b>
          <div id="sp-count" class="sample">{{ items.length }} {{ $t('条标注', items.length === 1 ? 'annotation' : 'annotations') }}</div>
        </div>
        <div id="sp-origin" class="mono muted tasklink">{{ cleanSource(source.url) || $t('未填来源') }}</div>
        <div v-if="source.shot" id="sp-proof">
          <template v-if="image">
            <img id="sp-card" :src="image" :alt="$t('带编号标注的网页截图')">
            <a :href="image" :download="$t('SitePing-标注.png', 'SitePing-annotations.png')"><PingIcon name="down" />{{ $t('下载标注图') }}</a>
            <p class="smnote">{{ $t('粘贴任务时请一起附上标注图。') }}</p>
          </template>
          <p v-else-if="imageError" class="smnote" role="alert">{{ $t('生成标注图失败。请返回标注，截取较小的区域后重试。') }}</p>
          <p v-else class="smnote" role="status">{{ $t('正在生成标注图…') }}</p>
        </div>
        <div class="line"></div>
        <div v-if="!projectMode && !quick" id="sp-project-info" class="flex">
          <span><PingIcon name="folder" /></span>
          <strong id="sp-taskrepo">{{ source.project ? $t('模拟项目 · ') + $t(source.project) : $t('未选择模拟项目') }}</strong>
        </div>
        <p v-if="quick" class="smnote">{{ $t('按截图来源匹配本机项目。发送将使用 Codex 额度，提交任务、标注图和相关源码。确认方案后才会写入。') }}</p>
        <p v-else-if="projectMode" class="smnote">{{ $t('本机修改只使用下方选定的项目。请核对任务文字，去掉无关的模拟项目信息。') }}</p>
        <p v-else class="smnote">{{ local ? $t('模拟发送只演示审批流程。连接本机 Codex 后，可只读分析或修改本地项目。') : $t('仅在这里模拟审批和验收。复制按钮只复制文字。') }}</p>
        <p id="sp-status" role="status">{{ $t(status) }}</p>
      </div>
      <div class="field">
        <label class="field">
          <span class="fieldhead">{{ $t('任务内容') }} <span class="muted">{{ busy ? $t('已锁定') : $t('可直接编辑') }}</span></span>
          <textarea id="sp-text" ref="editor" v-model="text" :readonly="busy" class="tasktext" :aria-label="$t('任务内容')" spellcheck="false"></textarea>
        </label>
        <div v-if="quick && !projectMode" class="foot-actions">
          <button id="sp-open-edit" class="plain" :disabled="busy" @click="openProject()"><PingIcon name="folder" />{{ $t('手动选源码') }}</button>
          <button id="sp-preview-send" class="primary" :disabled="busy || !attachment" @click="openProject(true)"><PingIcon name="terminal" />{{ $t('发送给 Codex') }}</button>
        </div>
        <div v-else-if="!projectMode" class="foot-actions">
          <button id="sp-preview-analyze" class="plain" :disabled="busy" @click="valid() && emit('send', true)"><PingIcon name="scan" />{{ $t('只分析') }}</button>
          <button id="sp-preview-send" class="primary" :disabled="busy" @click="valid() && emit('send', false)"><PingIcon name="terminal" />{{ LocalAnalysis ? $t('模拟发送') : $t('发送给 Codex') }}</button>
          <button v-if="local" id="sp-open-edit" class="solid" :disabled="busy" @click="openProject()"><PingIcon name="folder" />{{ $t('修改本地项目') }}</button>
        </div>
        <LocalAnalysis v-if="LocalAnalysis && !projectMode" :expanded="analyzeOnly" :text="text" :image="attachment" :shot="!!source.shot" @busy="busy = $event" />
      </div>
    </div>
    <ProjectEdit v-if="ProjectEdit && projectMode" ref="projectEditor" :automatic="automatic" :url="source.url" :text="text" :image="attachment" :shot="!!source.shot"
      :before="source.shot && !source.example ? source.src : ''" :preview="previewTarget(source, items)"
      @busy="busy = $event" @exit="projectMode = false" />
  </section>
</template>

<style scoped>
#sp-card { max-height: 48vh; object-fit: contain; }
.taskthumb { background: var(--ground); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.taskthumb img { width: 100%; display: block; max-height: 145px; object-fit: cover; }
.taskthumb .flex { padding: 11px 12px; font-size: 13px; }
#sp-proof a { display: inline-flex; gap: 4px; align-items: center; min-height: 36px; color: var(--focus); font-size: 13px; }
</style>
