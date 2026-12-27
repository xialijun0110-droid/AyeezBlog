import { ref } from 'vue'
import { ElMessageBox } from 'element-plus'

/**
 * @param {import('vue').Ref<unknown>} draft
 * @param {{ blocked: (isOpen: boolean) => boolean, message: string }} options
 */
export function useDraftEditor(draft, { blocked, message }) {
  const open = ref(false)
  let snapshot

  // 页面先按各自规则复制或初始化草稿。只在打开和尝试离开时比较，避免逐字序列化长正文。
  function begin() {
    snapshot = JSON.stringify(draft.value)
    open.value = true
  }

  async function canLeave() {
    if (blocked(open.value)) return false
    if (!open.value || snapshot === JSON.stringify(draft.value)) return true
    return ElMessageBox.confirm(message, '放弃编辑？', {
      confirmButtonText: '放弃修改', cancelButtonText: '继续编辑'
    }).then(() => true, () => false)
  }

  async function close() {
    if (await canLeave()) open.value = false
  }

  return { open, begin, canLeave, close }
}
