import { loadSite } from './studio'
import { preloadHomeFeed, preloadPost } from './api'
import router, { preloadPage } from './router'
import { initialPage } from './router/routes'

// 入口和 main 共用同一个 ES 模块，提前开始读取，不等页头、页脚等组件下载完成。
const siteReady = loadSite()
// 账号页可直接检查会话。站点信息随后更新导航和品牌，离开账号页仍须等配置就绪。
const removeStartupGuard = router.beforeEach(to => {
  if (to.name !== 'Account') return siteReady
})
siteReady.then(removeStartupGuard)
const target = router.resolve(location.pathname)
if (!initialPage) preloadPage(target)
if (target.name === 'Home' && !history.state?.homeFeed) preloadHomeFeed()
if (target.name === 'PostDetail') preloadPost(target.params.id)
