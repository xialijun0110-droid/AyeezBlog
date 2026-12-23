import { computed, ref, watch, watchEffect } from 'vue'

const encoder = new TextEncoder()

// 密码按 UTF-8 字节校验。拦截超长粘贴，避免浏览器按 maxlength 静默截断密码。
export function usePasswordLimit(input, value, limit) {
  const rejected = ref(false)
  const warning = computed(() => {
    const max = limit()
    if (!max || (!rejected.value && encoder.encode(value.value).length <= max)) return ''
    return '密码不能超过 ' + max + ' 字节'
  })
  watch(value, () => { rejected.value = false })
  watchEffect(() => {
    if (limit()) input.value?.setCustomValidity(warning.value)
  })
  function beforeInput(event) {
    const max = limit()
    if (!max || event.isComposing || !event.cancelable || !event.data) return
    const field = event.target
    const next = field.value.slice(0, field.selectionStart) + event.data + field.value.slice(field.selectionEnd)
    if (encoder.encode(next).length > max) {
      event.preventDefault()
      rejected.value = true
    } else {
      rejected.value = false
    }
  }
  return { warning, beforeInput }
}
