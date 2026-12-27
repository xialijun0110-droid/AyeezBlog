<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { connectLocal, LocalError, requestLocal, sitePage } from './localConnection.js'
import { chooseFolder } from './chooseFolder.js'
import PingIcon from './PingIcon.vue'

const props = defineProps({ url: String, disabled: Boolean })
const emit = defineEmits(['busy'])
const expanded = ref(false)
const project = ref(null)
const error = ref('')
const pending = ref('')
const busy = computed(() => !!pending.value)
let controller
const page = computed(() => {
  try { return sitePage(props.url) } catch { return null }
})
const site = computed(() => page.value && new URL(page.value).origin)

function reset() {
  controller?.abort()
  project.value = null
  expanded.value = false
  error.value = ''
}
// 任务页也可能完成首次绑定，返回标注后按需重新查询。
watch([page, () => props.disabled], reset)
onBeforeUnmount(reset)

function cancelChoice() {
  controller?.abort()
  error.value = '已取消选择。'
}

async function manage(action) {
  if (busy.value || !page.value || props.disabled) return
  if (action === 'show' && expanded.value) return reset()
  expanded.value = true
  pending.value = 'connect'
  emit('busy', true)
  error.value = ''
  controller = new AbortController()
  const { signal } = controller
  try {
    const pair = await connectLocal(signal)
    if (signal.aborted) return
    pending.value = action
    const target = page.value
    if (action === 'choose') await chooseFolder(pair, 'bind', target, signal)
    const result = await requestLocal(pair, 'site', { page: target, action }, signal)
    if (!signal.aborted) project.value = result.project
  } catch (cause) {
    if (!signal.aborted) error.value = cause instanceof LocalError ? cause.message : '无法连接本机，请重试。'
  } finally {
    pending.value = ''
    controller = null
    emit('busy', false)
  }
}
</script>

<template>
  <div id="sp-binding" class="field">
    <div v-if="site" class="flex">
      <span class="grow mono" :title="site">{{ site }}</span>
      <button class="quiet" :disabled="busy || disabled" @click="manage('show')" :aria-expanded="expanded">
        {{ expanded ? $t('收起') : $t('项目绑定') }}<PingIcon :name="expanded ? 'up' : 'down'" />
      </button>
    </div>
    <div v-if="expanded" class="details">
      <div v-if="pending === 'choose'" class="flex">
        <span class="smnote" role="status">{{ $t('请选择项目目录，也可以粘贴完整路径。') }}</span>
        <button class="quiet" @click="cancelChoice">{{ $t('取消选择') }}</button>
      </div>
      <p v-else-if="busy" role="status">{{ $t('正在连接本机…') }}</p>
      <template v-else>
        <p v-if="project" class="mono" role="status">{{ $t('已绑定', 'Linked to') }} {{ project.root }}</p>
        <p v-else-if="!error">{{ $t('尚未绑定，首次发送时选择目录即可。') }}</p>
        <div class="flex">
          <button id="sp-bind" class="plain" :disabled="disabled" @click="manage('choose')">{{ project ? $t('更换目录') : $t('选择目录') }}</button>
          <button v-if="project" id="sp-unbind" class="quiet" :disabled="disabled" @click="manage('forget')">{{ $t('解除绑定') }}</button>
        </div>
        <p v-if="error" role="alert" class="warning">{{ $t(error) }}</p>
      </template>
    </div>
    <p v-if="page === null" class="warning">{{ $t('请核对截图上方的网址，或清空后仅为本次选择目录。') }}</p>
    <p v-else class="smnote">{{ site ? $t('首次选择目录，之后按站点匹配。') : $t('未填网址，本次单独选目录。') }}{{ $t('点击发送将使用 Codex 额度，发送文案、标注图及定位到的源码。写入前由你确认。') }}</p>
  </div>
</template>

<style scoped>
#sp-binding { gap: 5px; }
#sp-binding .quiet { flex-shrink: 0; padding: 4px; font-size: 12px; min-height: 30px; }
#sp-binding .grow { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#sp-binding .details { display: grid; gap: 8px; overflow-wrap: anywhere; padding: 9px; background: var(--ground); border-radius: 7px; }
</style>
