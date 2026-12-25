import { skills } from './examples.js'
import { contentOf, parseSkill } from './workshop.js'

export const base = '/tools/ai-skills'
export const categories = ['开发编程', '办公效率', '内容创作', '数据分析', '设计创意']
export const mineTabs = ['我的收藏', '我创建的', '最近查看']
export const sorts = ['推荐排序', '收藏优先', '按名称排序']
const pageSize = 9
const aliases = {
  'java-review': '审代码 找bug 审查Java代码 审查代码 检查Java代码 代码检查 修复问题 review',
  'weekly-report': '写周报 总结工作 工作汇报',
  'excel-analysis': '表格分析 数据汇总 分析表格',
  'tech-writing': '写博客 写文章',
  'meeting-notes': '整理会议 写纪要',
  'resume-polish': '优化简历 简历优化 写简历',
  'sql-tuning': '慢sql 优化sql 查询优化 数据库 mysql',
  'ui-review': '检查页面 UI设计 设计验收'
}

export function matches(skill, query) {
  if (!query.trim()) return true
  const { id, name, cat, desc, tags } = skill
  const alias = Object.hasOwn(aliases, id) ? aliases[id] : ''
  const text = [name, id, cat, desc, ...tags, alias, skill.github?.author, skill.github?.repo].join('').toLowerCase().replace(/\s/g, '')
  return query.trim().toLowerCase().replace(/^(请)?(帮我|给我|我想要|我想|我要)/, '')
    .replace(/一下|一份|一篇|一个|[。，！？?]/g, '').trim().split(/\s+/).every(token => text.includes(token))
}

export function createLibrary() {
  return {
    favorites: [], own: [], recent: [],
    query: '', mineTab: mineTabs[0], category: '全部',
    sort: sorts[0], list: false, pages: {}
  }
}

export function restoreLibrary(data) {
  const ids = new Set(skills.map(skill => skill.id))
  const own = []
  const textList = list => Array.isArray(list) && list.length > 0
    && list.every(value => typeof value === 'string' && value.trim())

  // 只恢复已保存的私有技能字段。逐条复用导入校验，坏记录不影响其他技能。
  for (const item of Array.isArray(data?.own) ? data.own : []) {
    if (item?.private !== true) continue
    const { id, name, cat, desc, body, tags, history } = item
    if (ids.has(id) || !categories.includes(cat) || ![id, name, desc, body].every(value => typeof value === 'string')) continue
    if (!name.trim() || name.length > 64 || !textList(history) || !textList(tags) || new Set(tags).size !== tags.length) continue
    try {
      parseSkill(contentOf({ id, desc, body }))
    } catch {
      continue
    }
    ids.add(id)
    own.push({ id, name, cat, desc, body, private: true, tags: [...tags], history: [...history] })
  }

  const favorites = Array.isArray(data?.favorites) ? data.favorites.filter(id => ids.has(id)) : []
  return { favorites: [...new Set(favorites)], own }
}

export function results(library, personal) {
  const { own, favorites, recent, category, mineTab, sort } = library
  let source = skills
  if (personal) {
    const all = [...own, ...skills]
    source = mineTab === mineTabs[1] ? own : (mineTab === mineTabs[2] ? recent : favorites)
      .map(id => all.find(skill => skill.id === id)).filter(Boolean)
  }
  const found = source.filter(skill => (personal || category === '全部' || category === skill.cat)
    && matches(skill, library.query))
  if (sort === sorts[1]) found.sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)))
  if (sort === sorts[2]) found.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  return found
}

// 搜索和排序使用完整结果。取消收藏或删除末页最后一项时，回到仍有内容的最后一页。
export function skillPage(found, requested = 1) {
  const count = Math.max(1, Math.ceil(found.length / pageSize))
  const page = Math.min(count, Math.max(1, requested))
  const start = (page - 1) * pageSize
  const first = Math.max(1, Math.min(page - 2, count - 4))
  const numbers = Array.from({ length: Math.min(5, count) }, (_, i) => first + i)
  return { page, count, numbers, items: found.slice(start, start + pageSize) }
}

export function saveSkill(library, fields, old) {
  const data = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]))
  if (!data.name) throw new Error('请填写技能名称。')
  parseSkill(contentOf(data))
  if (old && !library.own.includes(old)) throw new Error('找不到需要编辑的私有技能。')
  if ([...library.own, ...skills].some(s => s.id === data.id && s !== old)) {
    throw new Error('这个英文标识已经使用，请换一个。')
  }
  const history = [new Date().toLocaleString('zh-CN'), ...(old?.history || [])]
  const record = { ...data, private: true, tags: [data.cat, '私有'], history }
  library.own = [record, ...library.own.filter(s => s !== old)]
  if (old) {
    // 修改英文标识时一并迁移收藏与访问记录。
    for (const key of ['favorites', 'recent']) {
      library[key] = library[key].map(id => id === old.id ? data.id : id)
    }
  }
}

export function removeSkill(library, skill) {
  if (!library.own.includes(skill)) return
  library.own = library.own.filter(s => s !== skill)
  library.favorites = library.favorites.filter(id => id !== skill.id)
  library.recent = library.recent.filter(id => id !== skill.id)
}
