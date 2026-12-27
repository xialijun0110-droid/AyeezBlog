import { createRouter, createWebHistory } from 'vue-router';
import { resolveScrollBehaviorWithLenis } from '@/plugins/smoothScroll';
import { updatePageSeo } from '@/utils/seo';
import { ensureAdsenseLoaded } from '@/utils/adsense';
import { routes, preloadComponent } from './routes';

const isSkillCatalog = route => route.name === 'AiSkills' && ['discover', 'mine'].includes(route.params.section || 'discover');

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (!savedPosition && !_to.hash && (_to.path === _from.path || (isSkillCatalog(_to) && isSkillCatalog(_from)))) return false;
    return resolveScrollBehaviorWithLenis(savedPosition);
  }
});

// 只预取页面模块，数据仍由组件挂载时读取。加载过的组件会被路由替换为对象。
export function preloadPage(target) {
  for (const record of target.matched) preloadComponent(record.components?.default);
}

const favicon = document.head.querySelector('link[rel="icon"]');
const defaultIcon = favicon?.getAttribute('href');

router.afterEach((to, from, failure) => {
  if (!failure && favicon && to.meta.favicon !== from.meta.favicon) {
    favicon.href = to.meta.favicon || defaultIcon;
  }

  updatePageSeo({
    localize: true,
    title: to.meta?.title,
    siteName: to.meta?.siteName,
    description: to.meta?.description,
    canonicalPath: to.path,
    robots: to.meta?.robots
  });

  if (to.meta?.allowAds) {
    ensureAdsenseLoaded();
  }
});

export default router;
