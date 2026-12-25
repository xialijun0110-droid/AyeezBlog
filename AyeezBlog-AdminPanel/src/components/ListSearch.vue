<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const keyword = defineModel({ type: String, required: true })
const props = defineProps({
  search: { type: Function, required: true },
  placeholder: { type: String, required: true },
  label: String,
  maxlength: Number,
  filter: [String, Number],
  busy: Boolean,
  pageOnly: Boolean,
  buttonText: { type: String, default: '搜索' },
})
defineEmits(['clear'])

const pending = ref(false)
let revision = 0
let message
function dismiss() {
  revision++
  message?.close()
  message = undefined
}
watch([keyword, () => props.filter], dismiss)
onBeforeUnmount(dismiss)

// 只有主动提交才提示。页面负责取数和错误处理，失败或过期的请求不返回数量。
async function submit() {
  if (pending.value || props.busy) return
  dismiss()
  const current = revision
  pending.value = true
  try {
    const count = await props.search()
    if (current !== revision || !Number.isSafeInteger(count) || count < 0) return
    const summary = props.pageOnly ? `本页 ${count} 个账号` : `找到 ${count} 条结果`
    message = ElMessage({
      customClass: 'list-search-message',
      message: count ? '搜索成功，' + summary : '没有匹配的结果',
      type: count ? 'success' : 'info',
      duration: 2500,
    })
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <form class="list-search" role="search" @submit.prevent="submit">
    <el-input v-model="keyword" class="toolbar-input" clearable :prefix-icon="Search"
      :placeholder="placeholder" :aria-label="label || placeholder" :maxlength="maxlength"
      enterkeyhint="search" @clear="$emit('clear')" />
    <slot />
    <el-button type="primary" native-type="submit" :loading="pending" :disabled="busy"
      :aria-label="buttonText" :aria-busy="pending">
      {{ pending ? '' : buttonText }}
    </el-button>
  </form>
</template>

<style scoped>
.list-search {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 100%;
  min-width: 0;
}
.list-search .toolbar-input { width: 300px; min-width: 0; }
.list-search .el-button { flex: none; min-width: 64px; }
.list-search :slotted(.el-select) { flex: none; }
@media (max-width: 768px) {
  .list-search { width: 100%; flex-wrap: wrap; gap: 8px; }
  .list-search .toolbar-input { flex: 1; }
  .list-search:has(.el-select) .toolbar-input { flex-basis: 100%; }
  .list-search :slotted(.el-select) { flex: 1; min-width: 0; }
}
</style>
