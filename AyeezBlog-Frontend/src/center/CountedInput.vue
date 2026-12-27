<script setup lang="ts">
import { ref } from 'vue'
import { usePasswordLimit } from '../../../AyeezBlog-AuthUI/passwordLimit'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  label: { type: String, required: true },
  limit: { type: Number, required: true },
  byteLimit: Boolean,
})
const value = defineModel({ type: String, required: true })
const input = ref<HTMLInputElement | null>(null)
const { warning, beforeInput } = usePasswordLimit(input, value, () => props.byteLimit ? props.limit : 0)
</script>

<template>
  <label class="counted">
    <span>
      {{ label }}
      <small v-if="warning" class="over" role="alert">{{ warning }}</small>
      <small v-else-if="!byteLimit">{{ value.length }} / {{ limit }}</small>
    </span>
    <input ref="input" v-bind="$attrs" v-model="value" :maxlength="limit" @beforeinput="beforeInput" />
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
