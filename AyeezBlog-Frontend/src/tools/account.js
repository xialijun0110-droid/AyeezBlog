import { ref } from 'vue'
import { verifyCurrentSession } from '../../../AyeezBlog-AuthUI/sessionActivity.js'
import { openToolStorage } from './storage.js'

const headers = { 'Content-Type': 'application/json', 'X-Ayeez-Admin-Request': '1' }

async function request(tool, body) {
  const url = '/api/auth/center/tools/' + tool
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', cache: 'no-store', headers, body,
    // 离开页面时尽量送达最后一次进度，较大的技能文件不使用有大小限制的 keepalive。
    keepalive: !!body && (tool === 'fault-lab' || new Blob([body]).size < 60000)
  })
  if (!body && response.status === 404) {
    // 未启用账号模块或仍运行旧后端时，只有明确的访客才能打开原本地空间。
    const me = await fetch('/api/auth/me', { cache: 'no-store', headers })
    if (me.status === 401 || me.status === 404) return { uid: 0, version: 0, state: null }
    throw new Error('账号同步接口不可用，请检查后端版本。')
  }
  if (response.status === 401) verifyCurrentSession()
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(data?.message || '账号同步失败，请稍后重试。')
    error.status = response.status
    throw error
  }
  if (!Number.isSafeInteger(data?.uid) || data.uid < 0 || !Number.isSafeInteger(data.version) || data.version < 0) {
    throw new Error('账号同步响应异常，请重新加载。')
  }
  return data
}

function validState(tool, state) {
  if (tool === 'ai-skills') return Array.isArray(state?.favorites) && Array.isArray(state.own)
  return Array.isArray(state?.bookmarks) && state.records !== null
    && typeof state.records === 'object' && !Array.isArray(state.records)
}

export async function loadWorkspace(tool) {
  const snapshot = await request(tool)
  if ((snapshot.uid === 0 && snapshot.version !== 0)
      || (snapshot.version === 0 ? snapshot.state !== null : !validState(tool, snapshot.state))) {
    throw new Error('账号记录格式异常，已停止同步。')
  }
  if (snapshot.uid === 0) {
    const local = openToolStorage(tool, data => data)
    return { uid: 0, version: 0, ...local }
  }
  const { uid } = snapshot
  const warning = ref('')
  const saving = ref(false)
  let version = snapshot.version
  let pending
  let writing
  let closed = false
  let conflict = false

  // 每个账号、每个工具独立排队。回放期间只保留最新的待写快照，按服务端确认的版本串行提交。
  async function flush() {
    saving.value = true
    try {
      while (pending && !closed) {
        const payload = pending
        const result = await request(tool, JSON.stringify({ uid, version, state: payload }))
        if (result.uid !== uid || result.version !== version + 1) throw new Error('账号或数据版本不一致，请重新加载。')
        version = result.version
        if (pending === payload) pending = null
      }
      warning.value = ''
      return !closed
    } catch (error) {
      conflict = error.status === 409 || error.status === 401
      warning.value = conflict ? '账号或记录已变更，本页修改未覆盖其他设备的数据。请刷新后重试。'
        : error.status ? error.message : '连接失败，更改尚未同步到账号。'
      return false
    } finally {
      writing = null
      saving.value = false
    }
  }
  function retry() {
    if (closed || conflict || !pending) return false
    return writing ??= flush()
  }
  return {
    uid, initial: snapshot.state, warning, saving,
    get version() { return version },
    get canRetry() { return !!pending && !conflict && !closed },
    save(data) {
      if (closed || conflict) return false
      // 调用方传入 Vue 响应式数据，后续操作不应改变在途请求。
      pending = JSON.parse(JSON.stringify(data))
      return retry()
    },
    retry,
    close() { closed = true; pending = null }
  }
}
