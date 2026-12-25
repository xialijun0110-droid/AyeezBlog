import { labs, newRun } from './engine.js'

function restoreRecord(lab, source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return
  const { value, phase } = source
  const [min, max, step] = lab.range
  if (!Number.isInteger(value) || value < min || value > max || (value - min) % step !== 0) return
  if (!['base', 'fault', 'fixed'].includes(phase)) return

  // 逐字段接收模拟器定义的状态，忽略快照中的扩展字段和历史展示文本。
  const record = newRun(lab, value)
  const total = record.time
  for (const key of Object.keys(record)) {
    if (!Object.hasOwn(source, key)) continue
    if (typeof record[key] === 'boolean' && typeof source[key] !== 'boolean') return
    record[key] = source[key]
  }
  const { time, playing, speed, watched, completed, diagnosed, hint, hintOpen, misses, attempt, pick, rejected } =
    record
  if (!Number.isFinite(time) || time < 0 || time > total || (playing && time === total)) return
  if (![0.5, 1, 2].includes(speed) || !Number.isSafeInteger(misses) || misses < 0) return
  if (attempt !== null && (typeof attempt !== 'string' || !/^[12]-[012]$/.test(attempt))) return

  // 首次到达终点才进入诊断或通过验证。再次拖动时间轴不能丢掉已通过的状态。
  if (phase === 'base' && watched) return
  if (phase !== 'base' && time === total && !watched) return
  if (phase === 'fixed' && !diagnosed) return
  if (completed !== (phase === 'fixed' && watched)) return
  if (phase !== 'fixed' && !watched && (diagnosed || hint || misses || attempt)) return

  const choosing = phase === 'fault' && watched
  if (hintOpen && (!choosing || diagnosed || !hint)) return
  if (pick !== null && (!choosing || !lab.order.includes(pick))) return
  if (
    rejected &&
    (pick === null || attempt !== (diagnosed ? '2-' : '1-') + pick || pick === (diagnosed ? 0 : lab.culprit))
  )
    return
  return record
}

export function restoreProgress(data) {
  const records = {}
  for (const lab of labs) {
    const record = restoreRecord(lab, data?.records?.[lab.id])
    if (record) records[lab.id] = record
  }
  const bookmarks = new Set()
  if (Array.isArray(data?.bookmarks)) {
    for (const id of data.bookmarks) {
      if (labs.some((lab) => lab.id === id)) bookmarks.add(id)
    }
  }
  return { records, bookmarks }
}
