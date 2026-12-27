// 预览输入防抖为 140ms，给预览和关窗后的滚动恢复留出绘制时间。
const quietMs = 180
const maxIdleWait = 250
const minIdleMs = 4
const slowFrameMs = 1000 / 30

// 同一份模板目录只保留一个调度器。暂停时保留可见样张的顺序，不销毁组件。
export function createThumbnailQueue(host = window) {
  const pending = new Set()
  let paused = true
  let frame, idle, timer
  let quietUntil = 0
  let idleUntil = 0
  const now = () => host.performance.now()

  function stop() {
    if (frame !== undefined) host.cancelAnimationFrame(frame)
    if (idle !== undefined) host.cancelIdleCallback(idle)
    if (timer !== undefined) host.clearTimeout(timer)
    frame = idle = timer = undefined
    idleUntil = 0
  }

  function draw(deadline) {
    idle = undefined
    const [render] = pending
    if (!render || paused) return
    // 空闲回调可能只剩不足 1ms。沿用首次排队的截止时间，忙碌时也能逐张补齐。
    if (deadline && !deadline.didTimeout && deadline.timeRemaining() < minIdleMs && now() < idleUntil) {
      return schedule()
    }
    idleUntil = 0
    pending.delete(render)
    render()
    schedule()
  }

  function schedule() {
    if (paused || !pending.size || frame !== undefined || idle !== undefined || timer !== undefined) return
    const remaining = quietUntil - now()
    if (remaining > 0) {
      timer = host.setTimeout(() => {
        timer = undefined
        schedule()
      }, Math.ceil(remaining))
      return
    }
    const requestedAt = now()
    if (!idleUntil) idleUntil = requestedAt + maxIdleWait
    frame = host.requestAnimationFrame(() => {
      frame = undefined
      const start = now()
      // 刷新、恢复滚动条后若这一帧本身就迟到，先给交互一帧。沿用同一截止时间，避免一直空白。
      if (start - requestedAt > slowFrameMs && start < idleUntil) return schedule()
      if (!host.requestIdleCallback) return draw()
      idle = host.requestIdleCallback(draw, { timeout: Math.max(1, Math.ceil(idleUntil - start)) })
    })
  }

  // IntersectionObserver 可能在刷新结束或关窗之后才入队，空队列和暂停期间也要记住让步时间。
  function yieldToInput() {
    quietUntil = now() + quietMs
    stop()
    schedule()
  }

  return {
    enqueue(render) {
      pending.add(render)
      schedule()
      return () => {
        pending.delete(render)
        if (!pending.size) stop()
      }
    },
    pause() {
      paused = true
      stop()
    },
    resume() {
      paused = false
      schedule()
    },
    yieldToInput,
  }
}
