import { skills } from './examples.js'
import { zipSync, strToU8 } from 'fflate'

export function bodyOf(skill) {
  if (typeof skill.body === 'string') return skill.body
  const steps = (skill.steps || []).map((step, i) => (i + 1) + '. ' + step).join('\n')
  return [
    steps && '## 执行步骤\n\n' + steps,
    skill.input && '## 输入示例\n\n' + skill.input,
    skill.output && '## 输出示例\n\n' + skill.output
  ].filter(Boolean).join('\n\n')
}

export function contentOf(skill) {
  return [
    '---',
    'name: ' + JSON.stringify(skill.github?.slug ?? skill.id ?? ''),
    'description: ' + JSON.stringify(skill.desc ?? ''),
    '---', '', bodyOf(skill)
  ].join('\n')
}

// 只识别编辑器支持的两项文本字段，不解释其他 YAML 标签、锚点或嵌套配置。
function scalar(raw) {
  const value = raw.trim()
  if (value.startsWith('"')) {
    const quoted = value.match(/^"(?:[^"\\]|\\.)*"/)
    try {
      if (quoted && /^\s*(?:#.*)?$/.test(value.slice(quoted[0].length))) return JSON.parse(quoted[0])
    } catch { /* 统一显示下方的格式提示。 */ }
    throw new Error('请检查双引号与转义字符。')
  }
  if (value.startsWith("'")) {
    const quoted = value.match(/^'((?:''|[^'])*)'\s*(?:#.*)?$/)
    if (!quoted) throw new Error('请检查单引号是否成对。')
    return quoted[1].replace(/''/g, "'")
  }
  return value.replace(/(?:^|\s+)#.*$/, '').trim()
}

export function validate(id, desc, body) {
  if (!id) throw new Error('缺少技能标识 name。')
  if (id.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error('name 最长 64 个字符，请使用小写字母、数字和单个连字符，如 weekly-report。')
  }
  if (!desc?.trim()) throw new Error('缺少技能描述 description。')
  if (Array.from(desc).length > 1024) throw new Error('description 最长 1024 个字符。')
  if (!body.trim()) throw new Error('请在文件头下方补充技能正文。')
}

export const importLimit = 150000

export function parseSkill(text) {
  if (text?.length > importLimit || strToU8(text ?? '').length > importLimit) {
    throw new Error('请选择不超过 150 KB 的 Markdown 文件。')
  }
  const lines = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const end = lines.findIndex((line, i) => i > 0 && /^---\s*$/.test(line))
  if (lines[0].trim() !== '---' || end < 1) {
    throw new Error('请导入以两行 --- 包裹文件头的 SKILL.md 文件。')
  }
  const fields = {}
  for (let i = 1; i < end; i++) {
    const match = lines[i].match(/^(name|description)\s*:\s*(.*)$/)
    if (!match) continue
    const [, key, raw] = match
    if (key in fields) throw new Error('文件头中重复声明了 ' + key + '。')
    if (/^[>|][+-]?\s*(?:#.*)?$/.test(raw)) {
      const block = []
      while (i + 1 < end && /^(?:\s|$)/.test(lines[i + 1])) block.push(lines[++i])
      const indent = block.find(line => line.trim())?.match(/^\s*/)[0].length ?? 0
      const literal = block.map(line => line.slice(indent)).join('\n').trim()
      fields[key] = raw[0] === '>' ? literal.replace(/([^\n])\n(?=\S)/g, '$1 ') : literal
    } else {
      fields[key] = scalar(raw)
    }
  }
  const { name: id, description: desc } = fields
  const body = lines.slice(end + 1).join('\n').replace(/^\n/, '')
  validate(id, desc, body)
  return { id, name: id, desc, body, cat: '办公效率' }
}

export function nextId(id, existing) {
  const base = id.slice(0, 64).replace(/-$/, '')
  if (!existing.includes(base)) return base
  for (let n = 2; ; n++) {
    const suffix = '-' + n
    const name = base.slice(0, 64 - suffix.length).replace(/-$/, '') + suffix
    if (!existing.includes(name)) return name
  }
}

const templates = [
  [/周报|周总结|工作总结|weekly report/i, 'weekly-report'],
  [/会议|纪要|例会|meeting notes/i, 'meeting-notes'],
  [/简历|求职/, 'resume-polish'],
  [/excel|表格|数据清洗/i, 'excel-analysis'],
  [/sql|慢查询/i, 'sql-tuning'],
  [/代码|java|code review/i, 'java-review'],
  [/技术文章|技术博客/, 'tech-writing'],
  [/走查|设计稿/, 'ui-review'],
  [/配色|色板/, 'color-palette'],
  [/转化率|漏斗/, 'funnel-check'],
  [/图表|可视化/, 'chart-choice'],
  [/接口测试|测试用例/, 'api-tests'],
  [/更新日志|版本说明/, 'release-notes'],
  [/文案|错误提示/, 'microcopy'],
  [/分镜|短视频/, 'story-outline']
]

export function draftOf(prompt) {
  const request = String(prompt ?? '').trim()
  const templateId = templates.find(([pattern]) => pattern.test(request))?.[1]
  const match = skills.find(skill => skill.id === templateId)
  const goal = '## 任务要求\n\n' + (request || '根据用户提供的材料整理一份可直接使用的结果。')
  if (match) {
    const { id, name, desc, cat } = match
    return { id: 'my-' + id, name, desc, cat, body: goal + '\n\n' + bodyOf(match) }
  }
  const summary = request.replace(/\s+/g, ' ').replace(/^(?:请)?(?:帮我|给我|为我)/, '')
  const name = Array.from(summary.split(/[，。！？]/)[0]).slice(0, 12).join('') || '自定义技能'
  const desc = Array.from(summary).slice(0, 100).join('') || '根据任务要求提取关键信息，整理可直接使用的结果。'
  const body = [
    goal,
    '## 执行步骤',
    '1. 提取任务目标、面向的读者和输出格式，缺少关键材料时先向用户确认。\n2. 根据用户提供的材料完成任务，保留原有数字、名称和时间。\n3. 对照任务要求逐项复查，标出暂时无法确认的内容。',
    '## 输出要求',
    '优先使用用户指定的格式。没有指定时先给出结果，再列出必要依据和待确认项。'
  ].join('\n\n')
  return { id: 'custom-skill', name, desc, body, cat: '办公效率' }
}

export function skillFile(skill, format = 'md') {
  const { github } = skill
  const id = github?.slug ?? skill.id
  validate(id, skill.desc, bodyOf(skill))
  const text = contentOf(skill)
  if (strToU8(text).length > importLimit) throw new Error('技能文件需在 150 KB 以内。')
  const archive = format === 'zip'
  let bytes = text
  if (archive) {
    const files = { [id + '/SKILL.md']: strToU8(github?.markdown ?? text) }
    if (github) {
      files[id + '/LICENSE.txt'] = strToU8(github.licenseText)
      files[id + '/SOURCE.txt'] = strToU8(github.attribution)
    }
    bytes = zipSync(files)
  }
  const blob = new Blob([bytes], { type: archive ? 'application/zip' : 'text/markdown;charset=utf-8' })
  return { blob, name: archive ? id + '.zip' : 'SKILL.md' }
}

export function downloadSkill(skill, format) {
  const { blob, name } = skillFile(skill, format)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
