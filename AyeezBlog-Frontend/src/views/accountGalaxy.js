// 同尺寸的默认封面和背景共用两种配色，离开账号页后允许回收画布。
const discsBySize = new Map()

export function getDiscSource(size) {
  const cached = discsBySize.get(size)?.deref()
  if (cached) return cached

  const discs = new Map()
  function paint(disc, progressive) {
    if (disc.done) return
    const until = performance.now() + 3
    do {
      const step = disc.drawing.next()
      disc.canvas = step.value
      disc.done = step.done
    } while (!disc.done && (!progressive || performance.now() < until))
    if (disc.done) {
      for (const ready of disc.waiting.splice(0)) ready(disc.canvas)
    } else requestAnimationFrame(() => paint(disc, true))
  }
  function getDisc(dark, progressive = false, onReady) {
    let disc = discs.get(dark)
    if (!disc) {
      disc = { drawing: drawDisc(size, dark), waiting: [] }
      discs.set(dark, disc)
      paint(disc, progressive)
    } else if (!progressive && !disc.done) {
      // 关闭动效时背景只绘制一次，须拿到完整画布。
      paint(disc, false)
    }
    if (onReady) {
      if (disc.done) onReady(disc.canvas)
      else disc.waiting.push(onReady)
    }
    return disc.canvas
  }
  if (typeof WeakRef === 'function') discsBySize.set(size, new WeakRef(getDisc))
  return getDisc
}

// 在离屏画布上绘制星尘、旋臂与星核，逐帧只旋转并投影整张星盘。
function* drawDisc(size, dark) {
  const disc = document.createElement('canvas')
  disc.width = disc.height = size
  const pen = disc.getContext('2d')
  const radius = size / 2
  pen.translate(radius, radius)
  // 白底用深金粒子正常叠色，避免加亮混合让密集的旋臂变白。
  pen.globalCompositeOperation = dark ? 'lighter' : 'source-over'
  const glow = pen.createRadialGradient(0, 0, 0, 0, 0, radius)
  const stops = dark
    ? [[0, '#fff6df'], [.065, '#ffbd6aed'], [.18, '#ff994650'], [.52, '#f59d4212'], [1, '#ff9f4600']]
    : [[0, '#ffeabc'], [.065, '#e99428ec'], [.18, '#df8b2480'], [.52, '#c47a2022'], [1, '#c47a2000']]
  for (const [at, color] of stops) {
    glow.addColorStop(at, color)
  }
  pen.fillStyle = glow
  pen.fillRect(-radius, -radius, size, size)
  const noise = () => Math.random() + Math.random() + Math.random() - 1.5
  const colors = dark ? ['#ffb154', '#ffdb9c', '#ffebc8'] : ['#844408', '#ac6012', '#df9022']
  for (let i = 0; i < size * 65; i++) {
    if (i && i % 2048 === 0) yield disc
    const r = Math.random() ** .98
    const a = (i % 3) * Math.PI * 2 / 3 - 5.3 * Math.log(1 + r * 8) + noise() * (i % 4 ? .26 : 1.8)
    const d = radius * (r + noise() * (.008 + r * .06))
    const x = Math.cos(a) * d, y = Math.sin(a) * d
    const bright = Math.random() ** 5
    const dot = .92 + bright * 2.6
    pen.globalAlpha = (dark ? .17 + bright * .75 : .38 + bright * .6) * Math.min(1, (1 - r) * 4)
    pen.fillStyle = colors[Math.floor(Math.random() * colors.length)]
    pen.fillRect(x, y, dot, dot)
    if (bright > .945) {
      pen.globalAlpha *= .13
      pen.beginPath()
      pen.arc(x, y, dot * 2.2, 0, 2 * Math.PI)
      pen.fill()
    }
  }
  const core = pen.createRadialGradient(0, 0, 0, 0, 0, radius * .18)
  pen.globalCompositeOperation = 'source-over'
  core.addColorStop(0, '#fffadc')
  core.addColorStop(.24, dark ? '#ffb651a6' : '#ffcf77f5')
  core.addColorStop(1, '#ff951800')
  pen.globalAlpha = 1
  pen.fillStyle = core
  pen.fillRect(-radius, -radius, size, size)
  return disc
}

export function createAccountGalaxy() {
  const size = innerWidth < 800 ? 1024 : 1664
  const getDisc = getDiscSource(size)
  const halo = document.createElement('canvas')
  halo.width = halo.height = 22
  const pen = halo.getContext('2d')
  const light = pen.createRadialGradient(11, 11, 0, 11, 11, 11)
  light.addColorStop(0, '#ffb049')
  light.addColorStop(1, '#ffb04900')
  pen.fillStyle = light
  pen.fillRect(0, 0, 22, 22)
  // 近景粒子独立绕行，保留偏移速度，使鼠标经过后仍能沿轨道滑行。
  const count = innerWidth < 860 ? 1250 : 3000
  const stars = Array.from({ length: count }, (_, i) => {
    const r = .07 + Math.random() * .94
    const orbit = i % 3 === 0
    const band = i % 3 === 1
    return {
      u: Math.random(), v: band ? (Math.random() + Math.random() - 1) * .18 : Math.random(),
      orbit, band, r, phase: Math.random() * Math.PI * 2, power: Math.random() ** 5,
      dx: 0, dy: 0, vx: 0, vy: 0,
    }
  })
  let last = 0, active = count, prewarmed = false
  return (ctx, { width, height, x, y, angle, dark, pointer, reduced, quality, quiet }) => {
    const time = angle / .000045 / 1000
    const dt = Math.min(.06, time - last)
    last = time
    const compact = width < 860
    const cx = width * (compact ? .24 : .18) + x
    const cy = height * (compact ? .92 : .74) + y
    const radius = Math.min(width * (compact ? 1.3 : .52), height * 1.15)
    const tilt = -.41 + x * .001 + .018 * Math.sin(time * .54)
    const depth = .35 + y * .0015
    const spin = angle * 2.35
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(tilt)
    ctx.scale(1, depth)
    ctx.rotate(spin)
    ctx.drawImage(getDisc(dark, !reduced), -radius, -radius, radius * 2, radius * 2)
    ctx.restore()
    // 首屏与表单输入优先。浏览器没有空闲时间时，等实际切换主题再分帧绘制。
    if (!prewarmed && time > 1 && !quiet && !reduced) {
      prewarmed = true
      window.requestIdleCallback?.(deadline => {
        if (deadline.timeRemaining() >= 4 && ctx.canvas.isConnected && !document.hidden &&
            !document.activeElement?.closest('.auth-panel')) getDisc(!dark, true)
      })
    }

    const cos = Math.cos(tilt), sin = Math.sin(tilt)
    const drag = Math.exp(-6.8 * dt)
    ctx.save()
    ctx.fillStyle = dark ? '#ffe1ac' : '#b47727'
    // 按帧耗时逐步调节近景数量，避免批量显隐。
    const target = Math.round((quiet ? 700 : Math.min(compact ? 1250 : count, count)) * quality)
    active += Math.max(quiet ? -100 : -12, Math.min(12, target - active))
    for (let i = 0; i < active; i++) {
      const star = stars[i]
      const { u, v, power, phase, r } = star
      let px, py
      if (star.orbit) {
        const a = phase + spin + time * .13 / (r + .28)
        const sx = Math.cos(a) * radius * r, sy = Math.sin(a) * radius * r * depth
        px = cx + sx * cos - sy * sin
        py = cy + sx * sin + sy * cos
      } else {
        // 远景缓慢漂移，星带沿对角线向外流动。
        const drift = star.band ? 11 : 2
        px = (u * (width + 60) + time * drift * (.5 + power)) % (width + 60) - 30 + x * power
        py = (star.band ? cy - (px - cx) * .3 : 0) + v * height + y * power + 5 * Math.sin(phase + time * .6)
      }
      if (reduced) {
        star.dx = star.dy = star.vx = star.vy = 0
      } else if ((pointer.active && Math.abs(pointer.x - px) < 220 && Math.abs(pointer.y - py) < 220)
        || Math.abs(star.dx) + Math.abs(star.dy) + Math.abs(star.vx) + Math.abs(star.vy) > .1) {
        const dx = pointer.x - px - star.dx, dy = pointer.y - py - star.dy
        const falloff = pointer.active ? Math.max(0, 1 - (dx * dx + dy * dy) / (180 * 180)) : 0
        // 弱引力叠加切向速度，不放大、不染亮指针附近的星点。
        const force = falloff * falloff * (16 + 24 * power)
        star.vx = (star.vx + ((dx * .35 - dy) * force - star.dx * 29) * dt) * drag
        star.vy = (star.vy + ((dy * .35 + dx) * force - star.dy * 29) * dt) * drag
        star.dx += star.vx * dt
        star.dy += star.vy * dt
        px += star.dx
        py += star.dy
      }
      if (px < 0 || py < 0 || px > width || py > height) continue
      const size = .65 + power * 1.6
      ctx.globalAlpha = (.26 + power * .54 + .19 * Math.sin(time * (1.5 + r * 2) + phase))
      ctx.fillRect(px, py, size, size)
      if (power > .8 && dark) {
        ctx.globalAlpha *= .24
        ctx.drawImage(halo, px - 7, py - 7, 16, 16)
      }
    }
    ctx.restore()
    if (!reduced) {
      for (let i = 0; i < (quiet ? 1 : compact ? 3 : 5); i++) drawMeteor(ctx, width, height, time, i, dark, halo)
    }
  }
}

// 错开轨迹和周期，偶尔两三颗流星同时掠过。
function drawMeteor(ctx, width, height, time, lane, dark, halo) {
  const cycle = time / (3.6 + lane * .47) + lane * .24
  const t = (cycle % 1) * (3.1 + lane * .32)
  if (t >= 1) return
  const index = Math.floor(cycle) + lane * 3
  const start = .29 + ((index * .376) % .71)
  const distance = Math.min(660, width * .62) * (.68 + (index * .19) % .43)
  const slope = .36 + (index * .13) % .38
  const length = distance * (.22 + (index * .11) % .24)
  ctx.save()
  ctx.translate(width * start - distance * t, height * (.03 + index % 5 * .104) + distance * t * slope)
  ctx.rotate(-Math.atan(slope))
  ctx.globalAlpha = Math.sin(t * Math.PI) * (.65 + .35 * (index % 2))
  const tail = ctx.createLinearGradient(0, 0, length, 0)
  tail.addColorStop(0, dark ? '#fff9e2' : '#a7640d')
  tail.addColorStop(.18, dark ? '#ffcf85cf' : '#bd7926ab')
  tail.addColorStop(1, '#ffab4200')
  ctx.fillStyle = tail
  ctx.beginPath()
  ctx.moveTo(0, -1.3)
  ctx.lineTo(length, 0)
  ctx.lineTo(0, 1.3)
  ctx.fill()
  ctx.drawImage(halo, -14, -14, 28, 28)
  ctx.beginPath()
  ctx.arc(0, 0, 2.3, 0, 2 * Math.PI)
  ctx.fill()
  ctx.restore()
}
