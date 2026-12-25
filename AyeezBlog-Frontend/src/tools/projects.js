// 作品页、首页和个人简历共用的内置项目。
const projects = [
  {
    projectKey: 'ai-skills', kind: 'ai-skills', path: '/tools/ai-skills',
    name: 'AI Skill 知识库', action: '浏览技能',
    description: '按任务查找 AI 技能，查看输入输出示例，改成自己的模板后导出。',
    tags: ['技能检索', '示例预览', 'SKILL.md'],
    techStack: ['Vue 3', 'Vite', 'markdown-it', 'DOMPurify', 'fflate'],
    detail: {
      status: '本站项目',
      screenshots: [
        new URL('../assets/imgs/ai-skills-overview.jpg', import.meta.url).href,
        new URL('../assets/imgs/ai-skills-example.jpg', import.meta.url).href
      ],
      overview: '拿到一段 Java 代码，想请 AI 帮忙审查时，该给它哪些上下文？搜索「代码审查」，先看看示例里给了什么、得到了什么，再决定是否套用。\n\n你可以改写检查步骤，保存自己的版本，或者把已有的 SKILL.md 导入后继续编辑。登录后收藏和自建技能跟随账号同步，游客记录只保存在当前浏览器。',
      architecture: '检索会匹配关键词和常见说法。编辑器将同一份技能内容转换为 Markdown 预览和可下载的文件。检索、编辑和导出都在浏览器里完成，输入输出示例为预设内容，不会调用 AI 模型。',
      changes: '首版收录 15 个技能示例，支持分类搜索、收藏、从模板创建、导入和导出。'
    }
  },
  {
    projectKey: 'fault-lab', kind: 'fault-lab', path: '/tools/fault-lab',
    name: '程序员故障实验室', action: '开始实验',
    description: '复现请求乱序、连接池耗尽和缓存击穿。看日志定位原因，重放请求验证修复效果。',
    tags: ['Vue', 'Java', 'Redis', '故障回放'],
    techStack: ['Vue 3', 'Vite', 'JavaScript', 'Canvas'],
    detail: {
      status: '本站项目',
      screenshots: [
        new URL('../assets/imgs/fault-lab-diagnostic.jpg', import.meta.url).href,
        new URL('../assets/imgs/fault-lab-review.jpg', import.meta.url).href
      ],
      overview: 'SQL 只用了 20 毫秒，为什么后面的请求却拿不到连接？调慢远程服务，观察连接占用和排队曲线，再点日志回到第一次超时的时刻。\n\n选出你认为的原因，应用修复，再对照相同条件下的结果。复盘里可以直接比较两段代码和关键指标。',
      architecture: '每个实验在浏览器内生成一组模拟请求。正常、故障和修复三次回放共用请求序列。时间轴、链路、曲线和日志使用同一时钟，拖动进度时同步更新。模拟不连接真实数据库或缓存。',
      changes: '首版提供 Vue、Java、Redis 三个场景，支持参数调节、日志定位、倍速回放、诊断提示和修复复盘。'
    }
  }
]

export function toolProject(key) {
  return projects.find(item => item.projectKey === key)
}

function matchesTool(card, project) {
  return card.projectKey === project.projectKey || card.path.replace(/\/$/, '') === project.path
}

export function isBuiltInTool(card) {
  return projects.some(project => matchesTool(card, project))
}

export function withToolProjects(cards, limit = cards.length) {
  // 精选名额之外也保留后台已配置的工具，避免截断后又补入默认版本。
  const visible = cards.filter((card, index) => index < limit || isBuiltInTool(card))
  return visible.concat(projects.filter(project => !visible.some(card => matchesTool(card, project))))
}
