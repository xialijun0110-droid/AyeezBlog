const scopeText = ['仅改电脑端，保持手机端原样', '仅改手机端，保持电脑端原样', '电脑和手机端都修改']

// 打开网页和匹配项目时使用同一套地址规则，端口由 URL 规范化。
export function websiteAddress(address) {
  const raw = address.trim()
  const local = /^(?:localhost|127(?:\.\d+){3}|\[::1\]|10(?:\.\d+){3}|192\.168(?:\.\d+){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d+){2})(?:[:/?#]|$)/i.test(raw)
  if (!raw || /[\s\\]/.test(raw) || /^[/?#]/.test(raw)) throw Error()
  const input = /^https?:\/\//i.test(raw) ? raw : (local ? 'http://' : 'https://') + raw
  const url = new URL(input)
  if (url.username || url.password || (!local && !/^https?:\/\//i.test(raw) && !url.hostname.includes('.'))) throw Error()
  return url
}

// 来源也可以是项目相对路径。只清理主机前的账号信息，保留路径里的 @。
export function cleanSource(value) {
  const path = (value || '').split(/[?#]/, 1)[0].trim()
  return path.replace(/^([a-z][\w+.-]*:[\\/]+|[\\/]{2,})?[^\\/]+@/i, '$1')
}

function exportSize({ width, height }) {
  const scale = Math.min(1, 3000 / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function composeTask(source, view, items) {
  const text = ['先核对项目和标注，给出方案，等我确认后再做最小修改。', '']
  if (source.shot) {
    const size = exportSize(source)
    text.push('来源　' + (cleanSource(source.url) || '请对照随附截图定位页面，无法唯一定位时先询问我。'),
      `原图　${source.width} × ${source.height} px。按左上角为原点记录坐标，截图不含 DOM 信息。`)
    if (size.width !== source.width || size.height !== source.height) {
      text.push(`标注图已缩至 ${size.width} × ${size.height} px。下文坐标和尺寸以原图为准，对照标注图时请按宽、高比例分别换算。`)
    }
  } else {
    text.push(`项目　${source.name}（示例）`, `页面　https://${cleanSource(source.url)}`,
      `预览　${view ? '手机端' : '电脑端'}。示例域名和选择器只用于说明位置，请核实实际路由与组件。`)
  }
  text.push('')
  items.forEach((item, index) => {
    text.push(`#${index + 1}  ${item.title}`)
    if (item.box) {
      const [x, y, w, h] = item.box.map((v, i) => source.shot
        ? Math.round(v * (i % 2 ? source.height : source.width)) + ' px'
        : +(v * 100).toFixed(1) + '%')
      text.push(`定位　${source.shot ? '原图' : '预览内容区'}左起 ${x}，顶部 ${y}，宽 ${w}，高 ${h}`)
      if (!source.shot && item.nearby?.length) text.push('区域内可见内容　' + item.nearby.join('、'))
    } else {
      text.push('定位　' + item.locate)
    }
    text.push('要求　' + item.note.trim(), '范围　' + scopeText[item.scope], '')
  })
  text.push('验收　逐条核对标注，检查其他设备与原有交互，列出已验证和未验证项。',
    '保留已有改动，不做无关重构。不启动服务、不提交、不部署。')
  return text.join('\n')
}

export async function copyTask(text) {
  if (!text.trim()) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 非安全上下文或用户拒绝剪贴板权限时，预览页会选中文本供手动复制。
    return false
  }
}

// 优先靠近标注框右上角。发生重叠时，在已有编号四周找最近的空位，不改动原框。
export function placePin([x, y, w], width, height, placed, radius, offset = 0) {
  const margin = radius + 3
  const gap = Math.ceil(2 * margin)
  const px = Math.max(margin, Math.min(width - margin - offset, (x + w) * width))
  const py = Math.max(margin + offset, Math.min(height - margin, y * height))
  const xs = [px], ys = [py]
  for (const p of placed) {
    xs.push(p.px - gap, p.px + gap)
    ys.push(p.py - gap, p.py + gap)
  }
  let best = { px, py }, distance = Infinity
  for (const left of xs) for (const top of ys) {
    if (left < margin || left > width - margin - offset || top < margin + offset || top > height - margin) continue
    const d = (left - px) ** 2 + (top - py) ** 2
    if (d >= distance || placed.some(p => Math.abs(left - p.px) < gap - 1 && Math.abs(top - p.py) < gap - 1)) continue
    best = { px:left, py:top }
    if (!d) return best
    distance = d
  }
  return best
}

export function renderAnnotation(source, items, color) {
  const { width, height } = exportSize(source)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const radius = Math.max(12, Math.min(width, height) * 0.028)
  ctx.drawImage(source.img, 0, 0, width, height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${Math.floor(radius * 1.23)}px Arial`
  const pins = []
  for (const item of items) {
    const [x, y, w, h] = item.box.map((v, i) => v * (i % 2 ? height : width))
    pins.push(placePin(item.box, width, height, pins, radius))
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = radius * 0.27
    ctx.strokeRect(x, y, w, h)
    ctx.strokeStyle = color
    ctx.lineWidth = radius * 0.16
    ctx.strokeRect(x, y, w, h)
  }
  // 先画完所有边框，防止后一个框的边线遮住前一个编号。
  pins.forEach(({ px, py }, index) => {
    ctx.fillStyle = color
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = radius * 0.11
    ctx.beginPath()
    ctx.arc(px, py, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.fillText(String(index + 1), px, py + 1)
  })
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
}
