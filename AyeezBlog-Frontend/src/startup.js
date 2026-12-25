import { loadSite } from './studio'
import { preloadHomeFeed, preloadPost } from './api'
import router, { preloadPage } from './router'
import { initialPage } from './router/routes'

// 入口和 main 共用同一个 ES 模块，提前开始读取，不等页头、页脚等组件下载完成。
export const siteReady = loadSite()
const target = router.resolve(location.pathname)
if (!initialPage) preloadPage(target)
if (target.name === 'Home' && !history.state?.homeFeed) preloadHomeFeed()
if (target.name === 'PostDetail') preloadPost(target.params.id)
