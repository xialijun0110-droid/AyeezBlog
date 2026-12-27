import { createRouter, createWebHistory, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { shallowRef } from 'vue'
import { scrollBehavior } from '@/utils/navigation'
import { checkAdminSession } from '@/api/index'

const Article = () => import('@/views/Article.vue')
const Category = () => import('@/views/Category.vue')
const Tag = () => import('@/views/Tag.vue')
const Links = () => import('@/views/Links.vue')
const AboutAnime = () => import('@/views/AboutAnime.vue')
const AboutAnimeCards = () => import('@/views/AboutAnimeCards.vue')
const Logs = () => import('@/views/Logs.vue')
const LogsView = () => import('@/views/LogsView.vue')
const Albums = () => import('@/views/Albums.vue')
const Talk = () => import('@/views/Talk.vue')
const AddTalk = () => import('@/views/AddTalk.vue')
const TalkSidebar = () => import('@/views/TalkSidebar.vue')

const routers = [
  { path: '/identity', name: 'Identity', component: () => import('@/views/Identity.vue'), meta: { requiresAuth: true } },
  { path: '/resume-templates', name: 'ResumeTemplates', component: () => import('@/views/ResumeTemplates.vue'), meta: { requiresAuth: true } },
  { path: '/showcase', name: 'Showcase', component: () => import('@/views/Showcase.vue'), meta: { requiresAuth: true } },
  { path: '/files', name: 'Files', component: () => import('@/views/Files.vue'), meta: { requiresAuth: true } },
  { path: '/studio', name: 'Studio', component: () => import('@/views/Studio.vue'), meta: { requiresAuth: true } },
  { path: '/login', name: 'Login', component: () => import('@/views/Login.vue'), meta: { requiresAuth: false } },
  { path: '/', name: 'Home', component: () => import('@/views/Home.vue'), meta: { requiresAuth: true } },
  { path: '/article', name: 'Article', component: Article, meta: { requiresAuth: true } },
  { path: '/category', name: 'Category', component: Category, meta: { requiresAuth: true } },
  { path: '/tag', name: 'Tag', component: Tag, meta: { requiresAuth: true } },
  { path: '/links', name: 'Links', component: Links, meta: { requiresAuth: true } },
  { path: '/albums', name: 'Albums', component: Albums, meta: { requiresAuth: true } },
  { path: '/talk', name: 'Talk', component: Talk, meta: { requiresAuth: true } },
  { path: '/talk-sidebar', name: 'TalkSidebar', component: TalkSidebar, meta: { requiresAuth: true } },
  { path: '/about-anime/cards', name: 'AboutAnimeCards', component: AboutAnimeCards, meta: { requiresAuth: true } },
  { path: '/about-anime', name: 'AboutAnime', component: AboutAnime, meta: { requiresAuth: true } },
  { path: '/logs', name: 'Logs', component: Logs, meta: { requiresAuth: true } },
  { path: '/logs/content', name: 'LogsView', component: LogsView, meta: { requiresAuth: true } },
  { path: '/add-article', name: 'AddArticle', component: () => import('@/views/AddArticle.vue'), meta: { requiresAuth: true } },
  { path: '/edit-article/:id', name: 'EditArticle', component: () => import('@/views/AddArticle.vue'), meta: { requiresAuth: true } },
  { path: '/add-talk', name: 'AddTalk', component: AddTalk, meta: { requiresAuth: true } },
  { path: '/edit-talk/:id', name: 'EditTalk', component: AddTalk, meta: { requiresAuth: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: routers,
  scrollBehavior
})

// 在会话检查期间并行下载页面代码。所有页面仍然在鉴权成功后才挂载并读取数据。
export const pendingRoute = shallowRef(null)
export const navigationError = shallowRef('')
export function preloadPage(target) {
  const load = target.matched.at(-1)?.components?.default
  if (typeof load === 'function') {
    load().catch(error => console.warn('后台页面预加载失败，进入时将重试', error))
  }
}

// 只忽略被后续导航取代的异步错误，保留离开守卫等其他阶段的错误提示。
const superseded = new WeakSet()
function replacePending(target) {
  if (pendingRoute.value) superseded.add(pendingRoute.value)
  pendingRoute.value = target
}

router.beforeEach(async to => {
  navigationError.value = ''
  replacePending(to.meta.requiresAuth ? to : null)
  if (!to.meta.requiresAuth) return
  preloadPage(to)
  try {
    await checkAdminSession()
  } catch (error) {
    if (pendingRoute.value !== to) return false
    if ([401, 403].includes(error.response?.status)) return { name: 'Login', replace: true }
    // 网络波动时不清掉正在使用的页面，也不进入未经验证的目标页。
    navigationError.value = '暂时无法验证登录状态，请稍后重试'
    return false
  }
})

router.afterEach((to, from, failure) => {
  // 重新点击当前页会取消上一次导航，但不会进入 beforeEach。
  if (isNavigationFailure(failure, NavigationFailureType.duplicated)) replacePending(null)
  else if (pendingRoute.value === to) pendingRoute.value = null
})
router.onError((error, to) => {
  console.error('后台页面打开失败', error)
  if (superseded.has(to)) return
  if (pendingRoute.value === to) pendingRoute.value = null
  navigationError.value = '无法打开页面，请重试或刷新'
})

export default router
