import { randomBytes } from 'node:crypto'
import { buildChanges } from './siteping-files.mjs'

const lifetime = 10 * 60 * 1000

// 对浏览器只返回固定提示，不转发 CLI 日志、环境信息或命令行内容。
export class AnalysisError extends Error {}

function parsePlan(result) {
  let plan
  try {
    plan = JSON.parse(result)
  } catch {
    // 格式错误和字段不完整沿用同一条提示。
  }
  if (
    typeof plan?.summary !== 'string' ||
    !plan.summary.trim() ||
    !Array.isArray(plan.checks) ||
    !plan.checks.every(check => typeof check === 'string') ||
    !Array.isArray(plan.edits)
  ) throw new AnalysisError('Codex 没有返回有效方案，未写入文件。')
  return plan
}

// 每个本机连接只处理一份方案。等待确认期间仅保留本机快照，网页不能替换目录和写入内容。
export class ReviewSession {
  #state = { name: 'ready' }
  #timer
  #onExpire
  #onClose

  constructor(onExpire, onClose) {
    this.#onExpire = onExpire
    this.#onClose = onClose
  }

  get state() {
    return this.#state.name
  }

  start() {
    if (this.state !== 'ready' && this.state !== 'review') return
    clearTimeout(this.#timer)
    this.#timer = setTimeout(this.#onExpire, lifetime)
  }

  // 定位和生成由每次请求自己的超时控制，待确认的十分钟从生成成功重新计算。
  beginPlan() {
    if (this.state !== 'ready') throw new AnalysisError('操作超时或已取消。')
    clearTimeout(this.#timer)
    this.#state = { name: 'planning' }
  }

  review(result, project, originals, preview) {
    // 读取快照和生成方案都可能晚于断开连接，已关闭的会话不能重新进入确认阶段。
    if (this.state !== 'planning') throw new AnalysisError('操作超时或已取消。')
    const { summary, checks, edits } = parsePlan(result)
    if (!edits.length) {
      this.close()
      return { summary, checks, files: [] }
    }
    const changes = buildChanges(originals, edits)
    const approval = randomBytes(24).toString('hex')
    const expiresAt = Date.now() + lifetime
    this.#state = { name: 'review', project, originals, changes, approval, expiresAt, preview }
    this.start()
    return { approval, expiresAt, summary, checks, files: changes.map(({ path, edits }) => ({ path, edits })) }
  }

  consume(data) {
    const plan = this.#state
    if (plan.name !== 'review' || data?.approval !== plan.approval ||
        Object.keys(data).length !== 1 || Date.now() >= plan.expiresAt) return null
    // 在任何异步校验或实际写入之前消费编号，失败也不能重用。
    this.close()
    return plan
  }

  close() {
    if (this.state === 'closed') return
    this.#state = { name: 'closed' }
    clearTimeout(this.#timer)
    this.#onClose()
  }
}
