import { onScopeDispose, ref } from 'vue'

// 快速重开时取消上次的解锁，避免同一帧隐藏表单、恢复滚动条和补画缩略图。
const unlockDelay = 80
const enterDuration = 180
const exitDuration = 120
const frameAllowance = 1000 / 60
const lockClass = 'resume-editor-open'

function blockInput(event) {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * 让 Element Plus 在退场开始时归还焦点，Vue 在淡出结束后隐藏表单。
 * @param {() => void} beforeLeave
 */
export function useResumeDialog(beforeLeave, host = window) {
  const unlocking = ref(false)
  const doc = host.document
  const root = doc.documentElement
  let guard, finishTimer, unlockTimer, motion, opener
  let locked = false

  function lock() {
    if (locked) return
    // 桌面浮动滚动条不占宽度，由全屏遮罩截住滚动，不切换根节点 overflow 触发整页重排。
    if (host.CSS?.supports('overscroll-behavior-y', 'contain') &&
        host.matchMedia('(hover: hover) and (pointer: fine)').matches &&
        host.innerWidth === root.clientWidth) return
    root.classList.add(lockClass)
    locked = true
  }

  function unlock() {
    if (!locked) return
    root.classList.remove(lockClass)
    locked = false
    unlocking.value = false
  }

  function stopMotion() {
    host.clearTimeout(finishTimer)
    guard?.abort()
    guard = undefined
    if (motion) {
      motion.onfinish = motion.oncancel = null
      motion.cancel()
      motion = undefined
    }
  }

  function animate(el, entering, done) {
    if (!el.animate || host.matchMedia('(prefers-reduced-motion: reduce)').matches) return done()
    let remaining = exitDuration
    if (motion) {
      // 入场未结束时沿当前位置折返，首帧前则直接关窗，避免从全亮开始倒放。
      const elapsed = Math.min(enterDuration, motion.currentTime)
      if (!elapsed) return done()
      motion.reverse()
      if (motion.updatePlaybackRate) {
        motion.updatePlaybackRate(-enterDuration / exitDuration)
        remaining = elapsed * exitDuration / enterDuration
      } else remaining = elapsed
    } else {
      // 遮罩与表单共用一个动画图层。
      motion = el.animate({ opacity: entering ? [0, 1] : [1, 0] }, {
        duration: entering ? enterDuration : exitDuration,
        easing: entering ? 'cubic-bezier(.2, .75, .25, 1)' : 'ease-in',
        fill: 'both',
      })
    }

    const current = motion
    const finish = () => {
      if (motion !== current || current.onfinish !== finish) return
      current.onfinish = current.oncancel = null
      if (entering) stopMotion()
      else host.clearTimeout(finishTimer)
      done()
    }
    current.oncancel = current.onfinish = finish
    // 主线程繁忙时完成事件可能迟到。退场一开始就安排兜底，正常完成后无需再排队。
    if (!entering) finishTimer = host.setTimeout(finish, Math.ceil(remaining + frameAllowance))
  }

  /** @type {import('vue').TransitionProps} */
  const editorTransition = {
    name: 'resume-editor',
    css: false,
    // 在 v-show 显示表单之前判断滚动条宽度，避免为这次读取强制排版整个弹窗。
    onBeforeEnter() {
      opener = doc.activeElement
      host.clearTimeout(unlockTimer)
      unlocking.value = false
      lock()
    },
    onEnter(el, done) {
      animate(el, true, done)
    },
    onLeave(el, done) {
      beforeLeave()
      // 关闭已经确认，淡出期间不再接受表单操作。
      guard = new AbortController()
      for (const name of ['keydown', 'click', 'mousedown', 'pointerdown', 'beforeinput']) {
        el.addEventListener(name, blockInput, { capture: true, signal: guard.signal })
      }
      animate(el, false, done)
    },
    onAfterLeave(el) {
      stopMotion()
      // 正常由组件归还焦点。仅在焦点仍滞留于隐藏的表单里时补一次，不打断新焦点。
      if (opener?.isConnected && opener !== doc.body && el.contains(doc.activeElement)) {
        opener.focus({ preventScroll: true })
      }
      opener = undefined
      if (!locked) return
      unlocking.value = true
      unlockTimer = host.setTimeout(unlock, unlockDelay)
    },
    onLeaveCancelled: stopMotion,
  }

  onScopeDispose(() => {
    stopMotion()
    host.clearTimeout(unlockTimer)
    unlock()
  })
  return { editorTransition, unlocking }
}
