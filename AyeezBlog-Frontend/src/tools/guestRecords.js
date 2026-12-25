import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'
import { loadWorkspace } from './account.js'
import { mergeState, normalizeGuest } from './mergeState.js'
import { toolStorageKey } from './storage.js'
import { guestTools } from './useGuestMerge.js'

// 标记只记录内容摘要，不复制技能正文。游客后来做过修改时，必须再次询问。
async function fingerprint(raw) {
  if (!globalThis.crypto?.subtle) return null
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
}

export async function readGuestRecords(uid) {
  const groups = []
  for (const tool of guestTools) {
    const key = toolStorageKey(tool)
    const raw = localStorage.getItem(key)
    if (!raw) continue
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      // 无法解析的本地原件留在原处，另一项工具仍可合并。
      continue
    }
    const guest = normalizeGuest(tool, parsed)
    const counts = tool === 'ai-skills'
      ? { favorites: guest.favorites.length, skills: guest.own.length, runs: 0 }
      : { favorites: guest.bookmarks.length, skills: 0, runs: Object.keys(guest.records).length }
    if (!Object.values(counts).some(Boolean)) continue
    const receipt = key + '-merge-' + uid
    const digest = await fingerprint(raw)
    if (digest && localStorage.getItem(receipt) === digest) continue
    groups.push({ uid, tool, key, raw, guest, counts, receipt, digest })
  }
  if (!groups.length) return []
  // 暂不合并只对这次登录有效，同账号下次登录时还能重新选择。
  const { session } = await api('session/activity')
  return groups.filter(group => {
    group.later = session && group.digest ? session + ':' + group.digest : null
    return !group.later || localStorage.getItem(group.receipt) !== group.later
  })
}

function mark(group, value) {
  if (!value) return
  try {
    localStorage.setItem(group.receipt, value)
  } catch {
    // 无法记住选择时允许下次再询问。账号已确认的写入仍有效。
    group.unmarked = true
  }
}

export function postpone(groups) {
  for (const group of groups) {
    if (!group.result) mark(group, group.later)
  }
}

function checkSource(group, active) {
  if (!active()) throw new Error('账号已切换，请重新打开页面。')
  if (localStorage.getItem(group.key) !== group.raw) {
    throw new Error('本机的游客记录已变化，请刷新页面后重新确认。')
  }
}

export async function mergeGuestRecords(groups, active = () => true) {
  // 确认后按最新账号快照计算增量。两项都通过校验后才开始写入。
  const plans = await Promise.all(groups.filter(group => !group.result).map(async group => {
    checkSource(group, active)
    const account = await loadWorkspace(group.tool)
    if (account.uid !== group.uid) throw new Error('登录账号已变更，请刷新页面后重新确认。')
    return { group, account, result: mergeState(group.tool, account.initial, group.guest) }
  }))
  for (const { group, account, result } of plans) {
    checkSource(group, active)
    // 复用账号原有的 uid 和版本校验。发生冲突时重新读取，绝不强制覆盖。
    if (Object.values(result.added).some(Boolean) && !await account.save(result.state)) {
      throw new Error(account.warning.value)
    }
    // 逐项确认。第二项失败后重试不会再次导入第一项，也不会删除游客原件。
    group.result = { ...result.added, copies: result.copies, skippedRuns: result.skippedRuns }
    mark(group, group.digest)
  }
}
