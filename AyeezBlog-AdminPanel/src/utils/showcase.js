export const retrospectiveLimit = 4000

export const lists = {
  filters: { title: '筛选项', max: 12, blank: { label: '', topic: '' } },
  cards: { title: '项目卡片', max: 24, blank: { name: '', description: '', path: '', icon: 'rocket', visible: true, cover: '', techStack: [], onOpenSource: false } },
  columns: { title: '技术专栏', max: 24, blank: { name: '', slug: '', description: '', posts: [], visible: true } },
  libraries: { title: '开源项目', max: 36, blank: { name: '', repo: '', description: '', visible: true } },
}

export function moveRow(rows, index, offset) {
  const to = index + offset
  if (index < 0 || index >= rows.length || to < 0 || to >= rows.length) return
  const [row] = rows.splice(index, 1)
  rows.splice(to, 0, row)
}

export function isPublicLink(value) {
  if (!/^https:\/\/[^/\s\\]/.test(value) || /[\s\\]/.test(value)) return false
  try {
    const url = new URL(value)
    return !!url.hostname && !url.username && !url.password
  } catch {
    return false
  }
}

export function isLocalImage(value) {
  return /^\/api\/media\/images\/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
}

export function isCover(value) {
  return isLocalImage(value) || isPublicLink(value)
}

export function validateShowcase(form) {
  if (![form.writingTopic, form.journalTopic, form.projectTopic].every(t => t?.trim())) {
    return ['filters', '请为技术笔记、生活随笔和项目手记指定主题']
  }
  const seen = new Set(['全部', '推荐', '🔥 推荐'])
  for (const [i, item] of form.filters.entries()) {
    if (!item.label.trim() || !item.topic?.trim()) return ['filters', '请补全第 ' + (i+1) + ' 项的名称和主题']
    if (seen.has(item.label.trim())) return ['filters', '筛选名称重复，请修改第 ' + (i+1) + ' 项']
    seen.add(item.label.trim())
  }
  if (form.lifeBanner) {
    const { title, description, image } = form.lifeBanner
    if (!title?.trim() || title.trim().length > 24) return ['life', '请填写 1 至 24 字的横幅标题']
    if (description?.trim().length > 80) return ['life', '横幅说明最多 80 字']
    if (image && !isLocalImage(image)) return ['life', '请从文件中心选择公开图片']
  }
  if (!form.projectHeading.trim()) return ['cards', '请填写项目分组标题']
  for (const [i, item] of form.cards.entries()) {
    const cover = item.cover?.trim()
    if (cover && !isCover(cover)) {
      return ['cards', '第 ' + (i+1) + ' 张卡片请上传封面或填写 HTTPS 图片地址']
    }
    const tags = item.techStack || []
    if (tags.length > 8 || tags.some(tag => !tag.trim() || tag.trim().length > 24)) {
      return ['cards', '第 ' + (i+1) + ' 张卡片最多 8 个技术标签，每个 1 至 24 字']
    }
    if (item.tags?.length > 8 || item.tags?.some(tag => !tag.trim() || tag.trim().length > 24)) {
      return ['cards', '第 ' + (i+1) + ' 张卡片最多 8 个功能标签，每个 1 至 24 字']
    }
    if (item.detail?.retrospective?.trim().length > retrospectiveLimit) {
      return ['cards', '第 ' + (i+1) + ' 张卡片的项目复盘最多 ' + retrospectiveLimit + ' 字']
    }
    const path = item.path.trim()
    if (!item.name.trim() || (!/^\/(?!\/)[a-zA-Z0-9_/-]*$/.test(path) && !isPublicLink(path))) {
      return ['cards', '请检查第 ' + (i+1) + ' 张卡片的名称和地址，使用站内路径或 HTTPS 链接']
    }
  }
  const slugs = new Set()
  for (const [i, item] of (form.columns || []).entries()) {
    const slug = item.slug.trim()
    if (!item.name.trim() || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(slug) || slug === 'auto' || slugs.has(slug)) {
      return ['columns', '请检查第 ' + (i+1) + ' 个专栏的名称和唯一标识，auto 为保留标识']
    }
    if (!item.posts.length || item.posts.length > 100 || new Set(item.posts).size !== item.posts.length) {
      return ['columns', '请为第 ' + (i+1) + ' 个专栏选择 1 至 100 篇不同的文章']
    }
    slugs.add(slug)
  }
  const repos = new Set()
  for (const [i, item] of form.libraries.entries()) {
    const repo = item.repo.trim().toLowerCase()
    if (!item.name.trim() || !/^[a-z0-9-]{1,39}\/(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/.test(repo) || repos.has(repo)) {
      return ['libraries', '请检查第 ' + (i+1) + ' 项的名称、仓库格式或重复路径']
    }
    repos.add(repo)
  }
  if (!form.supportText.trim()) return ['support', '请填写支持页介绍']
  if (Boolean(form.supportLabel.trim()) !== Boolean(form.supportUrl.trim())) return ['support', '链接名称与地址需同时填写']
  if ((form.supportUrl.trim() && !isPublicLink(form.supportUrl.trim())) ||
      (form.supportImage.trim() && !/^\/api\/media\/images\/[a-f0-9-]{36}$/.test(form.supportImage.trim()) &&
       !isPublicLink(form.supportImage.trim()))) {
    return ['support', '请使用不含账号密码的 HTTPS 公开链接']
  }
  return null
}
