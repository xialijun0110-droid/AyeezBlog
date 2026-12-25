import { restoreProgress } from './lab/progress.js'
import { skills } from './skills/examples.js'
import { restoreLibrary } from './skills/library.js'
import { contentOf, importLimit } from './skills/workshop.js'

const builtIns = skills.map(skill => skill.id)
const encoder = new TextEncoder()
const maxBytes = 4 * 1024 * 1024

export function normalizeGuest(tool, raw) {
  if (tool === 'fault-lab') {
    const { records, bookmarks } = restoreProgress(raw)
    return { records, bookmarks: [...bookmarks] }
  }
  if (tool !== 'ai-skills') throw new Error('未知的作品工具。')
  const restored = restoreLibrary(raw)
  // 账号接口对私有标签和版本时间的要求比本地读取更严格。
  const own = restored.own.filter(({ cat, tags, history }) =>
    tags.length === 2 && tags[0] === cat && tags[1] === '私有' && history.every(date => date.length <= 64))
  const allowed = new Set([...builtIns, ...own.map(skill => skill.id)])
  return { own, favorites: restored.favorites.filter(id => allowed.has(id)) }
}

// 只去重本次追加的收藏，不重排或重写账号中的原始记录。
function appendIds(saved, incoming) {
  const seen = new Set(saved)
  return [...saved, ...new Set(incoming.filter(id => !seen.has(id)))]
}

function sameContent(a, b) {
  return a.name === b.name && a.cat === b.cat && a.desc === b.desc && a.body === b.body
}

function guestCopy(skill, accountById, reserved) {
  const name = skill.name + '（游客副本）'
  const copy = { ...skill, name: name.length <= 64 ? name : skill.name }
  // 英文标识每字符一字节。接近 150 KB 时缩短标识，不裁剪正文。
  const file = contentOf({ ...skill, id: '' })
  const limit = Math.min(64, importLimit - encoder.encode(file).length)
  for (let n = 0; ; n++) {
    const suffix = n === 0 ? '-guest' : '-guest-' + (n + 1)
    const id = limit > suffix.length
      ? skill.id.slice(0, limit - suffix.length).replace(/-$/, '') + suffix
      : n.toString(36)
    if (id.length > limit) throw new Error('技能文件已接近 150 KB，无法为游客副本分配新标识。')
    if (reserved.has(id)) continue
    const existing = accountById.get(id)
    if (!existing || sameContent(existing, copy)) return { ...copy, id }
  }
}

function mergeSkills(account, guest) {
  const own = [...account.own]
  const byId = new Map(own.map(skill => [skill?.id, skill]))
  // 先预留所有游客技能的原标识，避免先生成的副本占用后面技能的标识。
  const reserved = new Set([...builtIns, ...guest.own.map(skill => skill.id)])
  const remap = new Map()
  let copies = 0
  for (const skill of guest.own) {
    const existing = byId.get(skill.id)
    if (!existing) {
      own.push(skill)
    } else if (!sameContent(existing, skill)) {
      const copy = guestCopy(skill, byId, reserved)
      reserved.add(copy.id)
      remap.set(skill.id, copy.id)
      // 再次提交相同数据时复用已导入的副本，仍按副本标识合并收藏。
      if (!byId.has(copy.id)) {
        own.push(copy)
        copies++
      }
    }
  }
  const favorites = appendIds(account.favorites, guest.favorites.map(id => remap.get(id) ?? id))
  return { state: { ...account, own, favorites }, copies }
}

export function mergeState(tool, account, guest) {
  const added = { favorites: 0, skills: 0, runs: 0 }
  let state
  let copies = 0
  let skippedRuns = 0
  if (tool === 'ai-skills') {
    const saved = account ?? { own: [], favorites: [] }
    const merged = mergeSkills(saved, guest)
    state = merged.state
    copies = merged.copies
    added.skills = state.own.length - saved.own.length
    added.favorites = state.favorites.length - saved.favorites.length
  } else if (tool === 'fault-lab') {
    const saved = account ?? { records: {}, bookmarks: [] }
    const records = { ...saved.records }
    for (const [id, run] of Object.entries(guest.records)) {
      if (Object.hasOwn(records, id)) {
        skippedRuns++
      } else {
        records[id] = run
        added.runs++
      }
    }
    const bookmarks = appendIds(saved.bookmarks, guest.bookmarks)
    state = { ...saved, records, bookmarks }
    added.favorites = bookmarks.length - saved.bookmarks.length
  } else {
    throw new Error('未知的作品工具。')
  }
  if (encoder.encode(JSON.stringify(state)).length > maxBytes) {
    throw new Error('合并后超过单个工具的 4 MiB 保存上限，请先减少内容。')
  }
  return { state, added, copies, skippedRuns }
}
