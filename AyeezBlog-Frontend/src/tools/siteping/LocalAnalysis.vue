<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { LocalError, connectLocal, requestLocal, taskError, taskForm } from './localConnection.js'
import PingIcon from './PingIcon.vue'
import MarkdownPreview from '../skills/MarkdownPreview.vue'
import { copyTask } from './task.js'

const props = defineProps({ text: { type: String, required: true }, image: Blob, shot: Boolean, expanded: Boolean })
const emit = defineEmits(['busy'])
const open = ref(props.expanded)
watch(() => props.expanded, expanded => { open.value = expanded })
const confirmed = ref(false)
const busy = ref(false)
const error = ref('')
const result = ref('')
const copyStatus = ref('')
let controller
let timer

const blocked = computed(() => taskError(props))

function toggle() {
  if (busy.value) return
  confirmed.value = false
  open.value = !open.value
}

watch([() => props.text, () => props.image, () => props.shot], () => {
  confirmed.value = false
  result.value = error.value = copyStatus.value = ''
}, { flush: 'sync' })

async function send() {
  if (!open.value || busy.value || !confirmed.value || blocked.value) return
  const body = taskForm(props)

  confirmed.value = false
  busy.value = true
  error.value = copyStatus.value = ''
  emit('busy', true)
  controller = new AbortController()
  timer = setTimeout(() => controller.abort(), 190_000)
  try {
    const pair = await connectLocal(controller.signal)
    if (!controller) return
    const data = await requestLocal(pair, 'analyze', body, controller.signal)
    if (typeof data?.result === 'string' && data.result.trim()) result.value = data.result
    else error.value = '没有收到有效的分析结果，请检查终端。'
  } catch (cause) {
    if (!controller) return
    if (cause instanceof LocalError) {
      error.value = cause.message
      return
    }
    error.value = controller.signal.aborted
      ? '等待分析超时。请先检查本机终端，避免重复发送。'
      : '未收到本机服务的有效响应，请检查本机前台与 Codex 登录状态。'
  } finally {
    clearTimeout(timer)
    controller = null
    busy.value = false
    emit('busy', false)
  }
}

onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
  controller = null
})

async function copy() {
  const text = result.value
  const copied = await copyTask(text)
  if (result.value === text) copyStatus.value = copied ? '已复制结果。' : '无法访问剪贴板，请手动选中结果复制。'
}
</script>

<template>
  <section id="sp-local" :aria-label="$t('本机 Codex 只读分析')">
    <button type="button" class="toggle" :aria-expanded="open" aria-controls="sp-local-panel"
      :disabled="busy" @click="toggle">
      <PingIcon name="lock" />{{ $t('本机 Codex 只读分析') }}
      <span class="sample">{{ $t('真实调用') }}</span><span class="grow"></span><PingIcon :name="open ? 'up' : 'down'" />
    </button>
    <div id="sp-local-panel" :hidden="!open" class="field">
      <template v-if="!result">
        <p v-if="blocked" class="warning" role="status">{{ $t(blocked) }}</p>
        <p>{{ $t(`发送将使用本机已登录的 Codex 账号并消耗额度。仅分析当前任务文字${image || shot ? '和标注图' : ''}，不会写入项目。`,
          `This uses the Codex account signed in on this device and consumes quota. Only the task text${image || shot ? ' and annotated image' : ''} will be analyzed. No project files will be changed.`) }}</p>
        <label class="consent">
          <input v-model="confirmed" type="checkbox" autocomplete="off" :disabled="busy || !!blocked">
          {{ $t(`我已确认${image || shot ? '任务文字和标注图' : '任务文字'}已脱敏，同意本次调用。`,
            `I have removed sensitive information from the task text${image || shot ? ' and annotated image' : ''} and agree to send this request.`) }}
        </label>
        <button type="button" class="primary submit" :disabled="busy || !confirmed || !!blocked" @click="send">
          <span v-if="busy" class="spin-disc"></span><PingIcon v-else name="send" />{{ busy ? $t('正在分析…') : $t('确认发送') }}
        </button>
        <p v-if="error" class="warning" role="alert">{{ $t(error) }}</p>
      </template>
      <template v-else>
        <div class="fieldhead">
          <b role="status">{{ $t('只读分析结果') }}</b>
          <button type="button" class="plain" @click="copy"><PingIcon name="copy" />{{ $t('复制结果') }}</button>
        </div>
        <p v-if="copyStatus" class="muted" role="status">{{ $t(copyStatus) }}</p>
        <MarkdownPreview class="analysis-result" tabindex="0" :source="result" />
      </template>
    </div>
  </section>
</template>

<style scoped>
#sp-local { border-top: 1px solid var(--line); margin-top: 6px; min-width: 0; }
#sp-local .toggle { width: 100%; flex-wrap: wrap; font-size: 13px; font-weight: 580; min-height: 44px; padding-block: 8px; }
#sp-local .toggle:hover { color: var(--focus); }
#sp-local .sample { color: var(--focus); background: var(--tint); }
#sp-local-panel { padding: 4px 0; gap: 12px; overflow-wrap: anywhere; }
#sp-local p { line-height: 1.65; }
#sp-local code { background: var(--ground); padding: 2px 4px; border-radius: 4px; color: var(--ink); }
#sp-local .consent { display: flex; align-items: flex-start; gap: 8px; }
#sp-local .consent input { width: 16px; height: 16px; flex: none; padding: 0; margin-top: 2px; accent-color: var(--spot); }
#sp-local .submit { align-self: flex-end; min-height: 42px; }
#sp-local .analysis-result {
  background: var(--ground); border-radius: 9px; overflow-wrap: anywhere;
  padding: 14px; font: inherit; line-height: 1.7; color: var(--ink); margin: 0; user-select: text;
}
#sp-local .analysis-result :deep(:is(h1,h2,h3,h4)) { font-size: 15px; margin-bottom: 8px; }
#sp-local .analysis-result :deep(:is(ul,ol)) { padding-left: 1.4em; margin: 4px 0 14px; }
#sp-local .analysis-result :deep(pre) { white-space: pre-wrap; }
</style>
