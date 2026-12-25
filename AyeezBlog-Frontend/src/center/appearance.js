import { computed, ref } from 'vue'

const key = 'xia-appearance'

function readTheme() {
  try {
    const value = localStorage.getItem(key)
    return value === 'dark' || value === 'light' ? value : null
  } catch {
    return null
  }
}

export function createAppearance(settings) {
  const local = ref(readTheme())
  // 登录和刷新资料只补充账号偏好，不覆盖在这台设备上手动选择的主题。
  const theme = computed(() => local.value || settings.value.theme || 'system')

  function rememberTheme(value) {
    local.value = value === 'system' ? null : value
    try {
      if (local.value) localStorage.setItem(key, local.value)
      else localStorage.removeItem(key)
    } catch { /* 浏览器禁止存储时，本页仍可切换主题。 */ }
  }

  function syncTheme(event) {
    if (event.key === key || event.key === null) local.value = readTheme()
  }

  return { theme, rememberTheme, syncTheme }
}
