import { onBeforeUnmount, ref } from 'vue'

// 首页入口和返回按钮跟随主导航的折叠断点。
export function useCompactNav() {
  const media = matchMedia('(max-width: 780px)')
  const compact = ref(media.matches)
  function sync() { compact.value = media.matches }
  media.addEventListener('change', sync)
  onBeforeUnmount(() => media.removeEventListener('change', sync))
  return compact
}
