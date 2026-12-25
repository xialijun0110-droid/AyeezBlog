import {
  House,
  Setting,
  Monitor,
  Document,
  Folder,
  PriceTag,
  Link,
  Picture,
  ChatDotRound,
  Operation,
  VideoPlay,
  Grid,
  Notebook,
  Tickets,
} from '@element-plus/icons-vue'

export const groups = [
  {
    title: '工作台',
    items: [
      ['/', '首页', House],
      ['/identity', '认证与权限', Setting],
      ['/studio', '站点配置中心', Setting],
      ['/files', '文件管理中心', Folder],
      ['/showcase', '前台内容', Monitor],
    ],
  },
  {
    title: '文章与内容',
    items: [
      ['/article', '文章管理', Document],
      ['/resume-templates', '简历模板', Tickets],
      ['/category', '分类管理', Folder],
      ['/tag', '标签管理', PriceTag],
      ['/links', '友链管理', Link],
      ['/albums', '相册管理', Picture],
      ['/talk', '说说管理', ChatDotRound],
    ],
  },
  {
    title: '更多',
    items: [
      ['/talk-sidebar', '说说侧边栏', Operation],
      ['/about-anime', '追番列表', VideoPlay],
      ['/about-anime/cards', '追番卡片视图', Grid],
      ['/logs', '日志管理', Notebook],
    ],
  },
]
export const headings = Object.fromEntries(
  groups.flatMap((group) => group.items.map(([path, name]) => [path, name]))
)
