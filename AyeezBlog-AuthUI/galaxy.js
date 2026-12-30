// 一次生成各旋臂的极坐标，逐帧只旋转、投影。远处星点更稀，近处略有视差。
function spiral(count) {
  const points = new Float32Array(count * 4)
  const noise = () => Math.random() + Math.random() + Math.random() - 1.5
  for (let i = 0; i < count; i++) {
    const r = Math.random() ** 1.45
    const spread = .005 + .12 * r
    const angle = i % 3 * 2 * Math.PI / 3 - r * 5.7 + noise() * .21
    const j = i * 4
    points[j] = r * Math.cos(angle) + noise() * spread
    points[j + 1] = r * Math.sin(angle) + noise() * spread
    points[j + 2] = noise() * (.012 + r * .1)
    points[j + 3] = .55 + Math.random() ** 3 * 1.35
  }
  return points
}

export function mountGalaxy(canvas, createScene, inCenter = () => false) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const stars = createScene ? [] : Array.from({ length: 95 }, () => [Math.random(), Math.random(), Math.random()])
  const scene = createScene?.()
  const pointer = { active: false, x: 0, y: 0 }
  const layers = scene ? [] : [spiral(8000), spiral(5400), spiral(3200)]
  const root = document.documentElement
  let width, height, frame, last, dark, burst, still, density, pendingMove
  let quality = 1, sampleStart = 0, samples = 0
  let x = 0, y = 0, tx = 0, ty = 0, angle = 0
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    const dpi = Math.min(scene ? 1.5 : 2, devicePixelRatio, (scene ? 1920 : 2400) / Math.max(w, h))
    if (width === w && height === h && density === dpi) return
    width = w
    height = h
    density = dpi
    canvas.width = width * dpi
    canvas.height = height * dpi
    ctx.scale(dpi, dpi)
    redraw()
  }
  function follow(event) {
    if (still || document.hidden || (scene && event.pointerType === 'touch')) return
    // 同一帧内只处理最后一次移动，避免高频指针事件反复触发布局测量。
    pendingMove = event
  }
  function updatePointer(event) {
    if (scene) {
      if (event.target?.closest?.('.auth-panel, .member-space')) return reset()
      const bounds = canvas.getBoundingClientRect()
      pointer.x = event.clientX - bounds.left
      pointer.y = event.clientY - bounds.top
      pointer.active = pointer.y > 0 && pointer.y < height
      if (!pointer.active) return reset()
    }
    tx = (event.clientX / innerWidth - .5) * 42
    ty = (event.clientY / innerHeight - .5) * 22
  }
  function reset() {
    pendingMove = null
    pointer.active = false
    tx = ty = 0
  }
  function paint(time, quiet) {
    ctx.clearRect(0, 0, width, height)
    if (scene) {
      scene(ctx, { width, height, x, y, angle, dark, pointer, reduced: still, quality, quiet })
      return
    }
    const mobile = width < 620
    const radius = Math.min(width * (mobile ? .81 : .62), height * 1.3)
    const cx = width / 2 + x
    const cy = height - Math.min(height * .1, mobile ? 84 : 96) + y
    const progress = burst ? Math.min(1, (time - burst) / 620) : 0
    const scale = progress < .3 ? 1 - progress * 1.6 : .52 + 5 * (progress - .3) ** 2
    ctx.fillStyle = dark ? '#fff2bd' : '#aa7621'
    for (const [u, v, t] of stars) {
      const px = u * width + x * t * 2, py = v * height + y * t * 2
      ctx.globalAlpha = .32 + t * .25 + .19 * Math.sin(angle * 33 + u * 60)
      const size = t > .94 ? 7 : 1.7
      ctx.fillRect(px - size / 2, py, size, 1)
      ctx.fillRect(px, py - size / 2, 1, size)
    }
    ctx.globalAlpha = 1 - progress ** 3
    const colors = dark ? ['#ffedcd90', '#fff9edc9', '#ffcf54d8'] : ['#62544370', '#82755eaa', '#e3980ad4']
    layers.forEach((points, layer) => {
      const a = angle * (1 + layer * .09) + progress * 1.1
      const cos = Math.cos(a), sin = Math.sin(a)
      ctx.fillStyle = colors[layer]
      for (let i = 0; i < points.length; i += mobile ? 8 : 4) {
        const u = points[i], v = points[i + 1]
        const px = cx + (cos * u - sin * v) * radius * scale
        const py = cy + ((sin * u + cos * v) * (.35 + y * .002) + points[i + 2]) * radius * scale
        if (py > height || px > width || px < 0) continue
        const size = points[i + 3] * (mobile ? .9 : 1.08)
        ctx.fillRect(px, py, size, size)
      }
    })
    // 压扁星核的光晕，使其与盘面的投影一致。
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, .6)
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.min(126, radius * .2))
    glow.addColorStop(0, '#ffffeb')
    glow.addColorStop(.17, '#ffd261bd')
    glow.addColorStop(.5, '#ffc44d37')
    glow.addColorStop(1, '#ffc44d00')
    ctx.fillStyle = glow
    ctx.fillRect(-128, -128, 256, 256)
    ctx.restore()
    ctx.globalAlpha = 1
  }
  function animate(time) {
    const elapsed = time - last
    // 输入时把绘制预算让给表单。直接读焦点，切换到动态码表单或移除输入框后自动恢复。
    if (burst && time - burst >= 620) burst = 0
    const editing = !burst && document.activeElement?.matches('.auth-panel input, .auth-panel textarea')
    const quiet = editing || inCenter()
    const intervalMs = editing ? 48 : scene ? (quiet ? 32 : 0) : (burst ? 14 : 32)
    if (elapsed >= intervalMs) {
      if (editing) reset()
      else if (pendingMove) {
        updatePointer(pendingMove)
        pendingMove = null
      }
      const dt = Math.max(0, Math.min(elapsed, 60))
      const ease = scene ? 1 - Math.exp(-dt / 210) : .13
      angle += dt * .000045 * (quiet ? .35 : 1)
      x += (tx - x) * ease
      y += (ty - y) * ease
      if (quiet || burst) {
        // 主动降帧期间不计入性能采样，避免离开表单后误判设备性能。
        samples = 0
        sampleStart = time
      } else if (scene && ++samples === 60) {
        const interval = (time - sampleStart) / samples
        if (interval > 21) quality = Math.max(.55, quality - .15)
        else if (interval < 18) quality = Math.min(1, quality + .05)
        samples = 0
        sampleStart = time
      }
      paint(time, quiet)
      last = time
    }
    frame = requestAnimationFrame(animate)
  }
  function motionReduced() {
    return reduced.matches || ['off', 'reduced'].includes(root.dataset.motion)
  }
  function redraw() {
    cancelAnimationFrame(frame)
    if (document.hidden) {
      pendingMove = null
      return
    }
    still = motionReduced()
    if (still) {
      reset()
      x = y = 0
    }
    dark = root.classList.contains('dark')
    samples = 0
    sampleStart = last = performance.now()
    paint(last, inCenter())
    if (!still) frame = requestAnimationFrame(animate)
  }
  const resizeObserver = new ResizeObserver(resize)
  const themeObserver = new MutationObserver(() => {
    // Lenis 也会更新根节点的 class，滚动状态变化不应重绘背景或重置帧耗时采样。
    if (dark !== root.classList.contains('dark') || still !== motionReduced()) redraw()
  })
  resizeObserver.observe(canvas)
  themeObserver.observe(root, { attributes: true, attributeFilter: ['class', 'data-motion'] })
  document.addEventListener('visibilitychange', redraw)
  window.addEventListener('pointermove', follow, { passive: true })
  document.addEventListener('pointerleave', reset)
  window.addEventListener('pointerup', reset)
  reduced.addEventListener('change', redraw)
  resize()
  return {
    celebrate() {
      if (document.hidden || still) return
      if (scene) canvas.animate([{ opacity: 1 }, { opacity: .55 }], { duration: 620, easing: 'ease-in-out' })
      else burst = performance.now()
    },
    destroy() {
      cancelAnimationFrame(frame)
      themeObserver.disconnect()
      resizeObserver.disconnect()
      reduced.removeEventListener('change', redraw)
      document.removeEventListener('visibilitychange', redraw)
      window.removeEventListener('pointermove', follow)
      document.removeEventListener('pointerleave', reset)
      window.removeEventListener('pointerup', reset)
    },
  }
}
