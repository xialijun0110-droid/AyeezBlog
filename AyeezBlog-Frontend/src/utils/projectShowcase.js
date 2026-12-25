import { isBuiltInTool, withToolProjects } from '../tools/projects.js'

const illustrations = { '/explore': 'paper', '/archive': 'nodes', '/albums/covers': 'gallery' }

export function projectGroups(cards) {
  const projects = []
  const tools = []
  // 按后台发布的顺序分组，不补卡、不置顶，也不修改共享配置。
  for (const item of cards) {
    // 作品页、首页和个人简历都不展示指向本站首页的博客卡片。
    if (item.path === '/') continue
    const kind = illustrations[item.path]
    if (kind) {
      tools.push({ ...item, kind })
    } else {
      projects.push(item)
    }
  }
  return { projects, tools }
}

function isResumeProject(item) {
  return ['/tools/resume', '/resume-intro'].includes(item.path.replace(/\/$/, ''))
}

export function isFeaturedTool(item) {
  return item.icon === 'resume' || isResumeProject(item) || isBuiltInTool(item)
}

export function featuredProjects(cards) {
  const { projects } = projectGroups(cards)
  // 只在精选列表中提前已发布的简历制作入口，保留后台配置和其他项目的相对顺序。
  const resumeIndex = projects.findIndex(isResumeProject)
  if (resumeIndex > 0) {
    const [resume] = projects.splice(resumeIndex, 1)
    projects.unshift(resume)
  }
  return withToolProjects(projects, 2)
}

export function hasProjectPage(item) {
  return Boolean(item.projectKey && (item.action || item.detail || item.onOpenSource || item.cover || item.techStack?.length))
}
