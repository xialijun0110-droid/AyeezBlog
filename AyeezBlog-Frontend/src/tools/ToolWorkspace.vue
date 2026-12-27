<script setup>
import { defineAsyncComponent, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { loadWorkspace } from './account.js'
import { guestMergeKey } from './useGuestMerge.js'

const props = defineProps({ tool: { type: String, required: true } })
const route = useRoute()
const session = inject(guestMergeKey, null)
const page = props.tool === 'ai-skills'
  ? defineAsyncComponent(() => import('./skills/Skills.vue'))
  : defineAsyncComponent(() => import('./lab/Lab.vue'))
const storage = shallowRef(null)
const error = ref('')
const revision = ref(0)
let requestId = 0

async function load() {
  const ticket = ++requestId
  error.value = ''
  try {
    const next = await loadWorkspace(props.tool)
    if (ticket !== requestId) return
    const old = storage.value
    if (old && old.uid !== next.uid) {
      old.close?.()
      storage.value = null
    }
    // 先等合并选择，避免实验深链接在恢复进度前自动写入一份空记录。
    if (session && old?.uid !== next.uid) {
      const reload = await session.check(next.uid)
      if (ticket !== requestId) return
      if (reload) return load()
    }
    if (old?.uid === next.uid) {
      if (old.saving?.value || next.version <= old.version) return
      // 其他设备更新时，保留本页尚未保存的表单，不用远端快照覆盖用户输入。
      if (old.warning.value || ['edit', 'create', 'template', 'import'].includes(route.params.section)
          || document.querySelector('dialog[open]')) {
        error.value = '其他设备已更新记录，请先保留本页内容再刷新。'
        return
      }
    }
    if (old?.uid === next.uid) old.close?.()
    storage.value = next
    revision.value++
  } catch (e) {
    if (ticket === requestId) error.value = e instanceof TypeError ? '暂时无法连接账号服务。' : e.message
  }
}

function check() {
  if (!document.hidden) load()
}
// 同一标签内切换账号时没有 focus 事件，立即销毁旧工作区并使在途请求失效。
if (session) watch(session.currentUid, uid => {
  if (storage.value?.uid === (uid || 0)) return
  storage.value?.close?.()
  storage.value = null
  load()
}, { flush: 'sync' })
onMounted(() => {
  load()
  window.addEventListener('focus', check)
  document.addEventListener('visibilitychange', check)
})
onBeforeUnmount(() => {
  requestId++
  window.removeEventListener('focus', check)
  document.removeEventListener('visibilitychange', check)
})
</script>

<template>
  <div v-if="error || !storage" class="page-width sync-status" :role="error ? 'alert' : 'status'">
    <template v-if="error">{{ $t(error) }} <button @click="load">{{ $t('重试') }}</button></template>
    <template v-else>{{ $t('正在读取保存记录…') }}</template>
  </div>
  <component v-if="storage" :is="page" :key="revision" :storage="storage" />
</template>

<style scoped>
.sync-status { padding-block:24px; color:var(--quiet); }
.sync-status button { text-decoration:underline; }
</style>
