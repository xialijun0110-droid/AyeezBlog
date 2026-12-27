import { legacyTemplatePreview, resumeName } from '@/resume/navigation';
import resumeIcon from '@/assets/imgs/resume-logo.png';

// 首次只加载当前路由，直接访问内页时跳过首页作品和文章组件。
const Home = () => import('@/views/Home.vue');
const About = () => import('@/views/About.vue');
const Privacy = () => import('@/views/Privacy.vue');
const Archive = () => import('@/views/Archive.vue');
const Links = () => import('@/views/Links.vue');
const Comments = () => import('@/views/Comments.vue');
const Logs = () => import('@/views/Logs.vue');
const PostDetail = () => import('@/views/PostDetail.vue');
const Albums = () => import('@/views/Albums.vue');
const AlbumDetail = () => import('@/views/AlbumDetail.vue');
const Talks = () => import('@/views/Talks.vue');
const TalkDetail = () => import('@/views/TalkDetail.vue');
const NotFound = () => import('@/views/NotFound.vue');

export const routes = [
  { path: '/resume-intro', name: 'ResumeIntro', component: () => import('@/views/ResumeIntro.vue'),
    meta: { title: resumeName, favicon: resumeIcon, description: '选择简历模板，用表单或 Markdown 编辑，借助 AI 润色经历并导出 PDF。', allowAds: false } },
  ...[
    ['', 'ResumeHome', '简历制作'],
    ['/templates', 'ResumeTemplates', '模板广场'],
    ['/templates/:templateId', 'ResumeTemplatePreview', '简历模板预览'],
    ['/edit/:id', 'ResumeEdit', 'Markdown 编辑器'],
    ['/mine', 'ResumeMine', '我的简历'],
    ['/shared', 'ResumeShared', '简历预览'],
  ].map(([suffix,name,title]) => ({
    path: '/tools/resume'+suffix, name, component: () => import('@/resume/Resume.vue'),
    beforeEnter: name==='ResumeTemplates' ? legacyTemplatePreview : undefined,
    meta: { title, resumeTool:true, siteName:resumeName, favicon:resumeIcon, robots:'noindex, nofollow', allowAds:false }
  })),
  { path: '/u/:name', name: 'MemberPage', component: () => import('@/center/MemberPage.vue'),
    meta: {title: '个人主页', robots:'noindex, nofollow',allowAds:false} },
  { path: '/account', name: 'Account', component: () => import('@/views/Account.vue'),
    meta: { title: '账号与安全', robots: 'noindex, nofollow', allowAds: false } },
  ...Object.entries({ explore: '搜索与问答', resume: '个人简历' })
    .map(([name, title]) => ({ path: '/' + name, name, component: () => import('@/views/Studio.vue'), meta: { title } })),
  { path: '/journey', name: 'Journey', component: () => import('@/views/Journey.vue'),
    meta: { title: '毕业以后', description: '从毕业到现在的工作、技术实践、个人作品和生活记录。', allowAds: false } },
  { path: '/open-source', alias: '/themes', name: 'opensource', component: () => import('@/views/OpenSource.vue'), meta: { title: '我的开源' } },
  { path: '/open-source/picks', name: 'OpenSourcePicks', component: () => import('@/views/OpenSourcePicks.vue'),
    meta: { title: '开源推荐', description: '用西湖小景试试 Anime.js 的时间线与 Vue Bits 的交互动效，了解项目用法和源码。', allowAds: false } },
  { path: '/support-me', name: 'support', component: () => import('@/views/Support.vue'), meta: { title: '支持作者' } },
  { path: '/projects', name: 'projects', component: () => import('@/views/Projects.vue'), meta: { title: '项目展示' } },
  { path: '/projects/:key', name: 'ProjectDetail', component: () => import('@/views/ProjectDetail.vue'), meta: { title: '项目详情' } },
  { path: '/tools/ai-skills/:section?/:id?/:source?', name: 'AiSkills', component: () => import('@/tools/ToolWorkspace.vue'), props: { tool: 'ai-skills' },
    meta: { title: 'AI Skill 知识库', description: '按任务检索 AI 技能，查看示例并编辑、导出 SKILL.md。', projectTool: true, allowAds: false } },
  { path: '/tools/fault-lab/:section?/:id?', name: 'FaultLab', component: () => import('@/tools/ToolWorkspace.vue'), props: { tool: 'fault-lab' },
    meta: { title: '程序员故障实验室', description: '在浏览器中模拟 Vue、Java 和 Redis 故障，查看日志、诊断并验证修复。', projectTool: true, allowAds: false } },
  { path: '/tools/siteping', name: 'SitePing', component: () => import('@/tools/siteping/SitePing.vue'),
    meta: { title: 'SitePing 网页标注', description: '标注网页截图，生成修改任务，在浏览器内模拟审批与验收。', projectTool: true, allowAds: false } },
  { path: '/columns/:slug?', name: 'Columns', component: () => import('@/views/Columns.vue'), meta: { title: '技术专栏' } },
  { path: '/project', redirect: '/projects' },
  { path: '/works', redirect: '/projects' },
  { path: '/blog', redirect: '/archive' },
  {
    path: '/',
    name: 'Home',
    component: Home,
    meta: {
      title: '',
      description:
        '',
      allowAds: true
    }
  },
  {
    path: '/about',
    name: 'About',
    component: About,
    meta: {
      title: '关于我',
      description: '关于本站：技术栈、开源项目与联系方式介绍。',
      allowAds: false
    }
  },
  {
    path: '/privacy',
    name: 'Privacy',
    component: Privacy,
    meta: {
      title: '隐私政策',
      description: '本站 的博客隐私政策，说明访问统计、评论、Cookie 与第三方服务使用方式。',
      robots: 'noindex, follow',
      allowAds: false
    }
  },
  {
    path: '/archive',
    name: 'Archive',
    component: Archive,
    meta: {
      title: '文章归档',
      description: '按时间轴浏览本站 博客的全部技术文章与学习笔记。',
      allowAds: false
    }
  },
  {
    path: '/links',
    name: 'Links',
    component: Links,
    meta: {
      title: '友情链接',
      description: '本站 博客的友情链接集合。',
      robots: 'noindex, follow',
      allowAds: false
    }
  },
  {
    path: '/comments',
    name: 'Comments',
    component: Comments,
    meta: {
      title: '留言板',
      description: '本站 博客的全站评论与留言互动区。',
      robots: 'noindex, follow',
      allowAds: false
    }
  },
  {
    path: '/logs',
    name: 'Logs',
    component: Logs,
    meta: {
      title: '更新日志',
      description: '本站 博客的版本迭代与功能更新记录。',
      robots: 'noindex, follow',
      allowAds: false
    }
  },
  {
    path: '/life',
    component: () => import('@/views/Life.vue'),
    redirect: { name: 'Talks' },
    meta: { life: true, robots: 'noindex, follow', allowAds: false },
    // 保留说说、相册的原地址和路由守卫，详情页仍使用独立布局。
    children: [
      { path: '/talks', name: 'Talks', component: Talks,
        meta: { title: '生活', description: '本站 的日常随记与状态动态。' } },
      { path: '/albums', name: 'Albums', component: Albums,
        meta: { title: '相册', description: '本站 的摄影与生活相册。' } },
      { path: 'anime', name: 'LifeAnime', component: () => import('@/views/Anime.vue'),
        meta: { title: '追番' } },
    ]
  },
  {
    path: '/albums/:id',
    name: 'AlbumDetail',
    component: AlbumDetail,
    meta: {
      title: '相册详情',
      robots: 'noindex, follow',
      allowAds: false
    }
  },
  {
    path: '/talks/:id',
    name: 'TalkDetail',
    component: TalkDetail,
    props: true,
    meta: {
      title: '说说详情',
      robots: 'noindex, follow',
      allowAds: false
    }
  },
  {
    path: '/posts/:id',
    name: 'PostDetail',
    component: PostDetail,
    props: true, // 允许通过 props 接收路由参数
    meta: {
      title: '文章详情',
      // 文章页是否加载广告由 PostDetail.vue 在确认文章有效且非 editing 状态后决定
      allowAds: false
    }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: NotFound,
    meta: {
      title: '页面未找到',
      description: '请求的页面不存在。',
      robots: 'noindex, nofollow',
      allowAds: false
    }
  }
];

export function preloadComponent(load) {
  if (typeof load === 'function') {
    load().catch(error => console.warn('页面预加载失败，导航时将重试', error));
  }
}

// 精确匹配的页面可直接与 Vue、路由器并行下载。参数、别名和重定向交给路由器解析。
export const initialPage = routes.find(route => route.path === location.pathname && !route.path.includes(':'));
preloadComponent(initialPage?.component);
