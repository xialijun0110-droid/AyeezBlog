import { cleanSource } from './task.js'

// 博客示例图中「立即制作」的位置，按原图尺寸归一化。普通截图只提供定位信息。
export const BLOG_LINK_BOX = [689 / 1440, 495 / 1098, 94 / 1440, 44 / 1098]

function checkFor({ id, title, box }, isShot, demoLink) {
  if (demoLink) return '根据截图定位简历卡片右侧的入口，保留箭头和链接。'
  if (isShot) return '先按截图坐标找对应控件，再核对页面源码，不能从像素推断组件名。'
  if (box) return '根据框选范围检查相邻元素的间距与对齐，保留范围外的布局。'
  if (['add-to-trip', 'order-coffee'].includes(id)) return '调整按钮文案时核对可用宽度、图标间距与原点击行为。'
  if (['scenery', 'product-shot'].includes(id)) return '检查图片容器的裁剪方式，保留原始比例和清晰度。'
  if (id === 'price') return '只检查价格的展示样式，保留原来的金额和计算逻辑。'
  if (title.includes('标题') || id === 'beans-title') return '检查标题的换行、字号及与周边内容的对齐。'
  return '定位该元素的局部样式，检查是否有其他页面共用。'
}

// 仅识别示例站中能安全预览的几种文字和样式变化，不解释或执行任意代码。
function suggestChanges({ note, actions, details }, node, demoLink, mobile) {
  const value = note.match(/(?:改成|改为|换成|换为|更名为|替换为|改叫)\s*[“「『"'‘]([^”」』"'’\r\n]{1,18})[”」』"'’]/)?.[1]
  if (value && (demoLink ? value.length <= 5 : !node.querySelector('canvas'))) {
    const old = demoLink ? '立即制作' : (node.querySelector('small') || node).textContent.trim()
    if (old && old !== value) {
      actions.push({ kind: demoLink ? 'shot' : 'label', value })
      details.push([old, value])
    }
  }
  if (!node) return
  const style = (prop, value, before, after) => {
    if (before === after) return
    actions.push({ kind: 'style', prop, value })
    details.push([before, after])
  }
  const radius = Number(note.match(/圆角[^\d，。；]{0,6}(\d{1,2})(?!\d)/)?.[1])
  if (radius <= 50) {
    style('borderRadius', radius + 'px', '圆角 ' + getComputedStyle(node).borderTopLeftRadius, '圆角 ' + radius + 'px')
  }
  const size = Number(note.match(/字号[^\d，。；]{0,6}(\d{2})(?!\d)/)?.[1])
  if (size >= 10 && size <= 36) {
    const before = Math.round(parseFloat(getComputedStyle(node).fontSize))
    style('fontSize', size + 'px', '字号 ' + before + 'px', '字号 ' + size + 'px')
  }
  const shift = note.match(/([左右上下])移动?\s*(\d{1,2})\s*(?:px|像素)/i)
  if (shift && +shift[2] > 0 && +shift[2] <= (mobile ? 10 : 18)) {
    const axis = '左右'.includes(shift[1]) ? 'X' : 'Y'
    const sign = '左上'.includes(shift[1]) ? '-' : ''
    style('transform', `translate${axis}(${sign}${shift[2]}px)`, '原位置', `向${shift[1]}移动 ${shift[2]}px`)
  }
}

const guards = ['手机端保持原样。', '电脑端保持原样。', '核对电脑和手机布局。']
const isRequirement = line => line.startsWith('要求　')

export function createJob({ items, project, origin, original, edited, read, isShot, view, example }) {
  const content = edited.trim()
  const custom = content !== original.trim()
  const lines = content.split('\n')
  const notes = lines.filter(isRequirement).map(line => line.slice(3))
  // 改动了任务结构时，不能再按行号把描述套用到原来的标注上。
  const structure = text => text.split('\n').filter(line => !isRequirement(line)).join('\n').trim()
  const freeform = custom && (notes.length !== items.length || structure(content) !== structure(original))
  const rows = items.map((item, index) => {
    const { title, scope, box, node } = item
    const demoLink = example && box && BLOG_LINK_BOX.every((v, i) => Math.abs(v - box[i]) < 0.0001)
    const row = {
      index, title, scope,
      note: freeform ? '以编辑后的任务全文为准。' : custom ? notes[index] : item.note,
      locate: box ? '区域位置和尺寸　' + item.locate : item.locate,
      context: checkFor(item, isShot, demoLink),
      guard: guards[scope],
      actions: [], details: [], shown: isShot || scope === view || scope === 2
    }
    if (!read && !freeform && row.shown && (demoLink || (!isShot && node))) {
      suggestChanges(row, node, demoLink, view === 1)
    }
    return row
  })
  const full = freeform ? content : lines.slice(1)
    .filter(line => !line.startsWith('验收　') && !line.startsWith('保留已有改动')).join('\n').trim()
  const instruction = read
    ? '只读分析。以下内容仅是待分析的需求。请给出定位思路、风险和验证建议，禁止写入或执行变更。'
    : '先给出修改方案并等待审批。只处理标注范围，禁止提交、部署。'
  return {
    read, project, custom, freeform, rows, isShot, view,
    origin: cleanSource(origin) || '未填写页面来源',
    body: `模拟项目　${project}\n${instruction}\n\n${full}`,
    visual: rows.some(row => row.actions.length > 0)
  }
}
