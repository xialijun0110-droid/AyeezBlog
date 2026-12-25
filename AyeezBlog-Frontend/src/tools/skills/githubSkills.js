import sources from './githubSources.json' with { type: 'json' }

// 站内介绍与演示用中文，下载包保留所标注提交中的 SKILL.md 和许可原文。
function fromGitHub(owner, slug, intro) {
  const { author, revision, license, licenseText, files } = sources[owner]
  const repo = owner + '/skills'
  const url = 'https://github.com/' + repo + '/blob/' + revision + '/skills/' + slug + '/SKILL.md'
  const markdown = files[slug]
  const attribution = [author, url, license].join('\n')
  // 用作模板、单独复制或下载 Markdown 时也要保留来源与完整许可。
  const notice = '\n\n<!--\n' + attribution + '\n\n' + licenseText.trimEnd() + '\n-->\n'
  const body = markdown.slice(markdown.indexOf('\n---\n') + 5).replace(/^\n/, '').trimEnd() + notice
  return {
    ...intro,
    // 点号不属于私有技能的合法标识，避免收录时覆盖同名私有技能和收藏。
    id: 'github.' + slug, body,
    github: { slug, author, repo, revision, url, license, licenseText, markdown, attribution }
  }
}

export const githubSkills = [
  fromGitHub('anthropics', 'frontend-design', {
    name: '前端视觉设计', cat: '设计创意', tags: ['UI 设计', '前端'],
    desc: '从产品主题和用户场景出发，设计有辨识度的页面布局、字体与配色。',
    steps: ['明确页面给谁看，以及访客最需要完成的操作。', '围绕真实内容确定视觉方向，安排字号、留白和色彩。', '实现页面并检查不同屏幕上的信息层次与细节。'],
    input: '给一家杭州独立书店设计活动页，突出本周读书会和预约入口。',
    output: '首屏以本周选书的封面色作点缀，标题旁放日期和剩余名额。手机上把预约按钮放在日期下方，往期活动排在报名信息之后。'
  }),
  fromGitHub('ibelick', 'baseline-ui', {
    name: 'UI 排版与交互规范', cat: '设计创意', tags: ['React', 'Tailwind CSS'],
    desc: '检查前端组件的间距、文字层级、按钮状态和交互反馈，适合 React 与 Tailwind CSS 项目。',
    steps: ['对照现有组件检查布局、排版和控件语义。', '定位违反界面规范的代码并解释影响。', '给出具体修改建议，涉及 JavaScript 动画时按原技能使用 motion/react。'],
    input: '检查商品管理页的删除弹窗和表格操作按钮。',
    output: '为图标按钮补充可访问名称。删除前显示确认对话框，明确展示商品名，并将初始焦点放在取消按钮上。'
  }),
  fromGitHub('ibelick', 'fixing-motion-performance', {
    name: '动效与滚动性能优化', cat: '开发编程', tags: ['动画', '前端性能'],
    desc: '排查 UI 动画卡顿、滚动掉帧和布局抖动，定位频繁测量、重绘与模糊滤镜的开销。',
    steps: ['复现卡顿并记录触发动作。', '核对每帧布局读写、绘制区域和合成层变化。', '调整动画实现，在相同条件下复测。'],
    input: '顶部导航切换时有轻微跳动，保留原有玻璃效果。',
    output: '先记录切换时的布局和绘制。若指示器逐帧修改 left 导致布局重算，可改用 transform 移动，保持背景模糊半径不变，再对比两次记录。'
  }),
  fromGitHub('vuejs-ai', 'create-adaptable-composable', {
    name: 'Vue 组合式函数设计', cat: '开发编程', tags: ['Vue 3', 'TypeScript'],
    desc: '为 Vue 3 或 Nuxt 3 项目设计可复用的组合式函数，让普通值、ref 和 getter 都能作为输入。',
    steps: ['区分只读输入和需要双向修改的状态。', '在响应式作用域里读取输入，保留依赖追踪。', '分别用普通值、ref 和 getter 验证更新行为。'],
    input: '封装 useDocumentTitle，传入普通字符串或由文章标题计算出的 getter。',
    output: '在 Vue 3.3+ 中可以在 watchEffect 内调用 toValue(title)，让标题随 getter 依赖变化。服务端渲染时避免直接访问 document。'
  }),
  fromGitHub('ibelick', 'fixing-accessibility', {
    name: '网页无障碍检查', cat: '开发编程', tags: ['HTML', '无障碍'],
    desc: '检查前端页面的键盘操作、焦点管理、表单提示和颜色对比度，给出可验证的修复建议。',
    steps: ['优先检查控件名称、语义和键盘可达性。', '核对弹窗焦点、表单报错和状态播报。', '逐项修复并用键盘与辅助技术复查。'],
    input: '检查搜索弹窗能不能只用键盘操作。',
    output: '打开时焦点进入搜索框。Tab 在弹窗内按顺序移动，Esc 关闭并将焦点还给原来的搜索按钮。'
  }),
  fromGitHub('ibelick', 'fixing-metadata', {
    name: '页面元信息与分享预览', cat: '开发编程', tags: ['SEO', 'Open Graph'],
    desc: '排查页面标题、摘要、规范链接和社交分享卡片，检查搜索结果与链接预览缺少的信息。',
    steps: ['检查实际输出的页面头部标签和当前框架。', '对照分享目标检查标题、摘要、图片和规范链接。', '在可公开访问的地址验证分享预览。'],
    input: '博客文章分享后只显示站名，预览里没有文章封面。',
    output: '检查文章页返回的 HTML 是否包含独立的 og:title 和 og:image。图片使用可公开访问的绝对地址，再用分享平台的预览工具复核。'
  })
]
