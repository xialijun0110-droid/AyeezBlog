import { useAuthTranslate } from './useAuthTranslate'
import { computed, ref, watch, watchEffect, type Ref } from 'vue'

const encoder = new TextEncoder()

// 密码按 UTF-8 字节校验。拦截超长粘贴，避免浏览器按 maxlength 静默截断密码。
export function usePasswordLimit(input: Ref<HTMLInputElement | null>, value: Ref<string>, limit: () => number | undefined) {
  const t = useAuthTranslate()
  const rejected = ref(false)
  const warning = computed(() => {
    const max = limit()
    if (!max || (!rejected.value && encoder.encode(value.value).length <= max)) return ''
    return t('密码不能超过 {max} 字节').replace('{max}', String(max))
  })
  watch(value, () => { rejected.value = false })
  watchEffect(() => {
    if (limit()) input.value?.setCustomValidity(warning.value)
  })
  function beforeInput(event: InputEvent) {
    const max = limit()
    if (!max || event.isComposing || !event.cancelable || !event.data) return
    const field = event.target as HTMLInputElement
    const next = field.value.slice(0, field.selectionStart ?? 0) + event.data + field.value.slice(field.selectionEnd ?? 0)
    if (encoder.encode(next).length > max) {
      event.preventDefault()
      rejected.value = true
    } else {
      rejected.value = false
    }
  }
  return { warning, beforeInput }
}
