import { onBeforeUnmount, provide, shallowRef, watch } from 'vue'
import { toolStorageKey } from './storage.js'

export const guestTools = ['ai-skills', 'fault-lab']
export const guestMergeKey = Symbol('guestMerge')

// 登录页和直接打开工具页都可能先确认身份，同一账号共用一次选择。
export function useGuestMerge(member) {
  const prompt = shallowRef(null)
  let checked = 0
  function check(uid = 0) {
    if (uid === checked) return prompt.value?.waiting
    // 身份切换时，等待旧弹窗的页面必须丢弃原账号快照。
    prompt.value?.finish(true)
    checked = uid
    if (!uid) return
    try {
      if (!guestTools.some(tool => localStorage.getItem(toolStorageKey(tool)))) return
    } catch {
      // 浏览器禁用本地存储时不影响原有的账号使用。
      return
    }
    let resolve
    const waiting = new Promise(done => { resolve = done })
    function finish(reload) {
      if (prompt.value?.waiting === waiting) prompt.value = null
      resolve(reload)
    }
    prompt.value = { uid, waiting, finish }
    return waiting
  }
  const currentUid = () => member.value?.id
  provide(guestMergeKey, { check, currentUid })
  watch(currentUid, uid => check(uid), { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => prompt.value?.finish(false))
  return prompt
}
