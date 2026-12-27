import { onBeforeUnmount, ref } from 'vue'

// 首页入口跟随主导航的折叠断点。
export function useCompactNav() {
  return useMediaQuery('(max-width: 780px)')
}

export function useMediaQuery(query) {
  const media = matchMedia(query)
  const matches = ref(media.matches)
  function sync() { matches.value = media.matches }
  media.addEventListener('change', sync)
  onBeforeUnmount(() => media.removeEventListener('change', sync))
  return matches
}
