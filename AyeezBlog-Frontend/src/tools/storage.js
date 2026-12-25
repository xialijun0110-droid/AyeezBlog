import { ref } from 'vue'

export const toolStorageKey = name => 'xia-' + name + '-v1'

// 两个工具分别保存，避免实验回放时反复序列化技能正文。
export function openToolStorage(name, restore) {
  const key = toolStorageKey(name)
  const warning = ref('')
  let previous
  let data
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) data = JSON.parse(raw)
    previous = raw
  } catch {
    warning.value = '无法读取浏览器中的记录，本页更改暂时无法保存。'
  }

  function save(snapshot) {
    // 读取失败时保留原始内容，不用初始空数据覆盖它。
    if (previous === undefined) return false
    try {
      if (localStorage.getItem(key) !== previous) {
        warning.value = '其他页面已修改记录。为避免覆盖，本页更改尚未保存。'
        return false
      }
      const raw = JSON.stringify(snapshot)
      if (raw !== previous) localStorage.setItem(key, raw)
      previous = raw
      warning.value = ''
      return true
    } catch {
      warning.value = '本页更改尚未保存，请检查浏览器的存储权限和剩余空间。'
      return false
    }
  }

  return { initial: restore(data), save, warning }
}
