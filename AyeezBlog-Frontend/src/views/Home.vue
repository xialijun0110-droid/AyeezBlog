<script>
// 每次打开站点只在首次进入首页时播放。切换路由回来时，正文直接处于结束位置。
let firstVisit = true
</script>

<script setup>
import { t } from '@/i18n/index.js'
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import ProjectCards from '@/components/ProjectCards.vue'
import PostFeed from '@/components/PostFeed.vue'
import Icon from '@/components/ReadingIcon.vue'
import AuthorNow from '@/components/AuthorNow.vue'
import WestLakeDesk from '@/components/WestLakeDesk.vue'
import { site, sectionEnabled } from '@/studio'
import { shortBio, publicContact } from '@/utils/authorProfile'
import { featuredProjects } from '@/utils/projectShowcase'
import { decodeLocalCard, mediaCardUrl, names } from '@/utils/publications'
import { categories } from '@/utils/journey'
import { motionEnabled } from '@/utils/motion'
import { portfolioEntry } from '@/utils/portfolio'
import { useRecentJourney } from '@/useRecentJourney'
import { useCompactNav } from '@/useCompactNav'

const PortfolioWall = defineAsyncComponent(() => import('@/components/PortfolioWall.vue'))
// 默认展开，历史记录明确标记为收起时才保持收起。
const wallEntry = portfolioEntry()
const showWall = ref(wallEntry.saved?.open !== false)
function toggleWall(event) {
  if (showWall.value === event.target.open) return
  showWall.value = event.target.open
  // 主动收起清除旧轮次，再展开从第一组开始。首次访问也记住收起操作。
  wallEntry.save({ open: showWall.value })
}
const entering = ref(firstVisit && !document.hidden && !window.scrollY && motionEnabled())
firstVisit = false
const compact = useCompactNav()
const enabled = key => site.menu.includes(key)
// 兼容旧版站点响应。后台主动清空图片或说明时，保留空值。
const lifeBanner = computed(() => site.showcase.lifeBanner ?? {
  title: t('代码之外'), description: t('在代码之外，也在认真生活。'),
  image: '/api/media/images/89e6333f-82bf-4cc9-bc75-8b37d3975f53',
})
const lifeCover = computed(() => mediaCardUrl(lifeBanner.value.image))
const lifeLinks = computed(() => [
  { menu: 'talks', to: '/talks', label: '生活随笔' },
  { menu: 'albums', to: '/albums', label: '摄影相册' },
  { menu: 'about', to: '/life/anime', label: '追番' },
].filter(link => enabled(link.menu)))
const works = computed(() => featuredProjects(site.showcase.cards))
const introduction = computed(() => shortBio(site.bio))
const contact = computed(() => publicContact(site.profile))
const { entries, journeyFailed, loadJourney } = useRecentJourney()
onMounted(loadJourney)
</script>

<template>
  <div class="home page-width">
    <section class="intro">
      <div class="copy" :class="{ entering }" @focusin="entering = false">
        <h1><span class="greeting">{{ $t('你好，我是') }}</span> <span class="name">{{ site.name === 'XIA' ? site.name : site.displayOwner || site.displayName }}<svg viewBox="0 0 144 15" preserveAspectRatio="none" aria-hidden="true">
          <path d="M5 10Q62 -3 138 5Q147 8 138 10Q77 8 8 15Q-2 16 5 10Z" />
        </svg></span></h1>
        <p v-if="site.offline" role="alert">{{ $t('站点信息加载失败，请稍后重试。') }}</p>
        <p v-else-if="introduction">{{ introduction }}</p>
        <nav :aria-label="$t('认识我')" @animationend.self="entering = false" @animationcancel.self="entering = false">
          <template v-if="enabled('about')">
            <router-link v-if="compact" class="start" to="/resume"><Icon name="file" /> {{ $t('个人简历') }}</router-link>
            <router-link v-if="compact" to="/journey">{{ $t('我的经历', 'Journey') }} <Icon name="right" /></router-link>
            <router-link v-else class="start" to="/about"><Icon name="profile" /> {{ $t('关于我') }} <Icon name="right" /></router-link>
            <a v-if="contact" class="email" :href="contact.href">{{ compact ? $t('联系我', 'Email') : $t('联系我') }}</a>
          </template>
          <a v-if="compact && site.github" class="github" aria-label="GitHub" title="GitHub" :href="'https://github.com/' + site.github" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 32 32" width="18" height="18" fill="currentColor" aria-hidden="true"><use href="#tech-2" /></svg>
            <span>GitHub</span>
          </a>
        </nav>
      </div>
      <WestLakeDesk class="desk-art" />
    </section>

    <AuthorNow v-if="enabled('about')" compact />
    <section v-if="enabled('projects') && works.length" class="part picks">
      <header>
        <h2>{{ $t('精选作品') }}</h2>
        <router-link v-if="enabled('open-source')" to="/open-source">{{ $t('我的开源') }}</router-link>
        <router-link to="/projects">{{ $t('全部作品') }} <Icon name="right" /></router-link>
      </header>
      <ProjectCards class="works-grid" :cards="works" :label="$t('精选作品')" home static-tools />
    </section>

    <section v-if="enabled('about') && (entries.length || site.experience || journeyFailed)" class="part work-history">
      <header>
        <h2>{{ entries.length || !site.experience ? $t('毕业以后') : $t('工作与经历') }}</h2>
        <router-link to="/journey">{{ $t('全部经历') }} <Icon name="right" /></router-link>
      </header>
      <ol v-if="entries.length">
        <li v-for="(item, index) in entries" :key="index">
          <time :datetime="item.date">{{ item.date.replace('-', '.') }}</time>
          <router-link class="category" :to="{path:'/journey', query:{type:item.category}}">{{ $t(categories[item.category]) }}</router-link>
          <h3>
            <router-link v-if="item.link?.startsWith('/')" :to="item.link">{{ item.title }} <Icon name="right" /></router-link>
            <a v-else-if="item.link?.startsWith('https://')" :href="item.link" target="_blank" rel="noopener noreferrer">{{ item.title }} ↗</a>
            <template v-else>{{ item.title }}</template>
          </h3>
        </li>
      </ol>
      <p v-else-if="site.experience">{{ site.experience }}</p>
      <div v-else-if="journeyFailed" role="status">{{ $t('暂时无法读取经历。') }}<button type="button" @click="loadJourney">{{ $t('重新加载') }}</button></div>
    </section>
    <PostFeed class="part" />
    <section v-if="lifeLinks.length" class="life" aria-labelledby="life-heading">
      <img v-if="lifeCover" :key="lifeCover" :src="lifeCover" alt="" width="960" height="402" loading="lazy" decoding="async"
        fetchpriority="low" @load="decodeLocalCard($event.target)" @error="$event.target.hidden = true" />
      <div class="life-copy">
        <h2 id="life-heading">{{ lifeBanner.title }}</h2>
        <p v-if="lifeBanner.description">{{ lifeBanner.description }}</p>
        <nav :aria-label="$t('探索生活')">
          <router-link v-for="link in lifeLinks" :key="link.to" :to="link.to">
            {{ $t(link.label) }} <span aria-hidden="true">↗</span>
          </router-link>
        </nav>
      </div>
    </section>
    <details v-if="sectionEnabled('wall')" class="portfolio" :open="showWall" @toggle="toggleWall">
      <summary>{{ names(site.skills).length ? $t('常用技术与读者留言') : $t('读者留言') }} <Icon name="right" /></summary>
      <PortfolioWall v-if="showWall" />
    </details>
  </div>
</template>

<style scoped>
.home { overflow-wrap:anywhere; }
.copy h1, .copy p, .work-history p { margin:0; }
.home a { text-decoration:none; }
.intro {
  background:var(--paper);
  display:grid;
  grid-template-columns:1fr 46%;
  align-items:center;
  gap:6%;
  padding:clamp(45px,5.3vw,80px) 0 clamp(44px,5vw,76px);
}
.copy h1 { font-size:clamp(38px,4.6vw,64px); line-height:1.22; letter-spacing:-.055em; font-weight:700; }
.copy h1 span { display:inline-block; max-width:100%; }
.copy .name { position:relative; letter-spacing:-.04em; }
.copy h1 svg { fill: var(--spot); width:108%; position:absolute; height:.2em; bottom:-.06em; left:-3%; }
.copy p { margin:26px 0 30px; line-height:1.95; font-size:clamp(16px,1.28vw,18px); color:var(--quiet); max-width:29em; text-wrap:pretty; }
.copy nav { display:flex; gap:8px clamp(20px,2vw,32px); align-items:center; flex-wrap:wrap; }
.copy a, .part header a, summary {
  min-height:44px; display:inline-flex; gap:7px; align-items:center; justify-content:center; font-weight:550;
}
.start { padding:0 21px; background:var(--ink); color:var(--paper); border-radius:10px; }
.start:is(:hover,:focus-visible) { color:var(--spot-ink, #191918); background:var(--spot); }
.part { border-top:1px solid var(--rule); padding:32px 0 42px; }
.part header { display:flex; align-items:center; gap:22px; margin-bottom:18px; }
.part h2 { margin:0 auto 0 0; line-height:1.35; font-weight:650; font-size:clamp(22px,2.2vw,28px); letter-spacing:-.03em; }
.part header a, summary { font-size:14px; gap:3px; font-weight:450; color:var(--quiet); }
.part header a:hover, summary:hover { color:var(--ink); }
/* 首页作品下方是纯色底，保留卡片渐变和光边，省去滚动时的背景采样。 */
.picks .works-grid { --card-filter:none; }
.work-history ol { margin:0; list-style:none; padding:0; }
.work-history li { display:grid; grid-template-columns:100px 100px minmax(0,1fr); align-items:baseline; padding-block:6px; }
.work-history li + li { border-top:1px solid var(--thin); }
.work-history time, .category, .work-history [role=status] { font-size:14px; color:var(--quiet); }
.work-history time { font-variant-numeric:tabular-nums; }
.work-history h3 { margin:0; font-size:17px; font-weight:550; line-height:1.6; }
.work-history li a, .work-history button { display:inline-block; padding-block:10px; }
.work-history h3 svg { vertical-align:middle; }
.work-history li a:hover { color:var(--note); }
.work-history button { color:var(--ink); background:none; border:0; text-decoration:underline; text-underline-offset:4px; }
.work-history p { white-space:pre-line; color:var(--quiet); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.life {
  position:relative; isolation:isolate; overflow:clip; border-radius:clamp(16px,1.8vw,26px);
  display:flex; align-items:flex-end; width:100%; aspect-ratio:2.4; min-height:280px; margin-bottom:20px;
  background:#172c35; color:#fff;
}
/* 原图带白色外边，略微出血。窄屏以雪峰和右侧徒步者之间的位置为中心。 */
.life img {
  position:absolute; z-index:-2; left:-1%; top:-1.5%; width:104%; height:104.5%;
  object-fit:cover; object-position:74% 30%; transform-origin:70% 25%;
}
.life-copy {
  position:relative; min-width:0; max-width:44rem; padding:clamp(20px,3.6vw,56px);
  padding-bottom:clamp(14px,2.8vw,44px); text-shadow:0 1px 3px #0005;
}
/* 遮罩跟随文案高度，长标题也能在浅色照片上看清。 */
.life-copy::before {
  content:''; position:absolute; z-index:-1; inset:-90px -140px 0 0;
  background:linear-gradient(transparent,rgba(4,13,17,.57) 100px,rgba(4,13,17,.74));
  mask-image:linear-gradient(to left,transparent,#000 160px);
  pointer-events:none;
}
.life h2 { margin:0; font-size:clamp(28px,3vw,44px); line-height:1.25; letter-spacing:-.03em; }
.life p { margin:10px 0 14px; font-size:clamp(14px,1.2vw,17px); color:rgba(255,255,255,.9); }
.life nav { display:flex; flex-wrap:wrap; column-gap:clamp(12px,2.2vw,32px); }
.life a { display:inline-flex; align-items:center; gap:4px; min-height:44px; font-weight:550; }
.life a:is(:hover,:focus-visible) { color:#ffe279; outline-color:currentColor; }
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .life img { transition:transform .8s ease-out; }
  html:not([data-motion=off],[data-motion=reduced]) .life:hover img { transform:scale(1.03); }
}
summary { justify-content:flex-start; cursor:pointer; gap:10px; }
summary::-webkit-details-marker { display:none; }
details[open] summary svg { transform:rotate(90deg); }
/* 始终保留可读文字和原有笔刷轮廓，笔画沿书写方向揭开。 */
@keyframes intro {
  from { opacity:.72; transform:translateY(6px); }
}
@keyframes actions { from { opacity:.76; } }
@keyframes sign {
  from { clip-path:polygon(0 0, 0 0, 0 100%, 0 100%); }
  to { clip-path:polygon(0 0, 107% 0, 100% 100%, 0 100%); }
}
@media screen and (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .copy.entering {
    & .greeting, & .name { animation:intro .3s var(--motion-out) backwards; }
    & .name { animation-delay:.15s; }
    & .name svg { animation:sign .35s cubic-bezier(.42,0,.22,1) .3s backwards; }
    & p:not([role=alert]) { animation:intro .3s var(--motion-out) .38s backwards; }
    /* 避免用户在入场时按下按钮，松手时链接已经移开。 */
    & nav { animation:actions .3s ease-out .4s backwards; }
  }
}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .copy a { transition:color .18s, background .18s, transform .18s; }
  html:not([data-motion=off],[data-motion=reduced]) .copy a:active { transform:scale(.97); }
}
@media (max-width:740px) {
  .intro { display:flex; flex-direction:column; align-items:start; padding:40px 0 32px; gap:32px; }
  .copy h1 { font-size:clamp(34px,9.6vw,46px); }
  .copy p { margin:20px 0 22px; max-width:none; font-size:15px; line-height:1.85; }
  .copy nav { gap:6px 18px; font-size:14px; }
  .start { padding:0 16px; }
  .desk-art { width:min(92%,398px); align-self:center; }
  .work-history li { grid-template-columns:78px 1fr; padding-bottom:14px; }
  .work-history h3 { grid-column:1/-1; font-size:16px; }
  .work-history h3 a { margin-block:-10px; }
  .part { padding:22px 0 26px; }
  .part header { gap:14px; margin-bottom:12px; }
  .part header a { font-size:13px; }
  .life { aspect-ratio:auto; }
  .life nav { font-size:14px; column-gap:clamp(12px,4vw,24px); }
  .life p { margin:7px 0 10px; }
}
@media (max-width:410px), (min-width:741px) and (max-width:920px) {
  .copy nav:has(.email) { column-gap:clamp(8px,3vw,14px); }
  .email + .github { min-width:40px; }
  .email + .github span { display:none; }
}
@media (max-width:355px) {
  .copy nav, .copy nav:has(.email) { gap:4px 10px; font-size:13px; }
  .start { padding:0 10px; }
}
.part header:lang(en) { flex-wrap: wrap; row-gap: 6px; }
.work-history li:lang(en) { column-gap: 12px; }
@media (max-width: 480px) {
  .part header:lang(en) h2 { flex-basis: 100%; }
}
</style>
