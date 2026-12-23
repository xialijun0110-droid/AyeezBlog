import { createRouter, createWebHistory } from 'vue-router'
import { checkAdminSession } from '@/api/index'
import Login from '@/views/Login.vue'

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
  { path: '/showcase', name: 'Showcase', component: () => import('@/views/Showcase.vue'), meta: { requiresAuth: true } },
  { path: '/files', name: 'Files', component: () => import('@/views/Files.vue'), meta: { requiresAuth: true } },
  { path: '/studio', name: 'Studio', component: () => import('@/views/Studio.vue'), meta: { requiresAuth: true } },
  { path: '/login', name: 'Login', component: Login, meta: { requiresAuth: false } },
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
  { path: '/edit-talk/:id', name: 'EditTalk', component: AddTalk, meta: { requiresAuth: true } }
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: routers
})

router.beforeEach(async to => {
  if (!to.meta.requiresAuth) return
  try {
    await checkAdminSession()
  } catch {
    return { name: 'Login' }
  }
})

export default router
