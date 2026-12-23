<script setup>
import { computed, ref, watchEffect } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  label: { type: String, required: true },
  limit: { type: Number, required: true },
  byteLimit: Boolean,
})
const value = defineModel({ type: String, required: true })
const input = ref(null)
// 密码上限按 UTF-8 字节计算，不能截断多字节字符后提交。
const bytes = computed(() => props.byteLimit ? new TextEncoder().encode(value.value).length : 0)
const over = computed(() => bytes.value > props.limit)
watchEffect(() => input.value?.setCustomValidity(over.value ? '密码不能超过 ' + props.limit + ' 字节' : ''))
</script>

<template>
  <label class="counted">
    <span>
      {{ label }}
      <small v-if="byteLimit" :class="{ over }">{{ value.length }} 字符 · {{ bytes }} / {{ limit }} 字节</small>
      <small v-else>{{ value.length }} / {{ limit }}</small>
    </span>
    <input ref="input" v-bind="$attrs" v-model="value" :maxlength="limit" />
  </label>
</template>

<style scoped>
.counted { min-width: 0; }
.counted > span {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 8px;
}
.counted small { font-weight: 400; font-variant-numeric: tabular-nums; white-space: nowrap; }
.counted small.over { color: var(--danger); }
.mc .row .counted, .mc .actions .counted { flex: 1 1 180px; margin: 0; }
.mc .workspace .settings-group .counted input:not([hidden]):not([type=checkbox]):not([type=range]) {
  max-width: none;
  margin: 6px 0 0;
}
</style>
