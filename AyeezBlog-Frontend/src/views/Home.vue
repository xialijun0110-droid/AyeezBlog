<script setup>
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import ProjectCards from '@/components/ProjectCards.vue'
import PostFeed from '@/components/PostFeed.vue'
import Icon from '@/components/ReadingIcon.vue'
import AuthorNow from '@/components/AuthorNow.vue'
import { site, sectionEnabled } from '@/studio'
import { shortBio, publicContact } from '@/utils/authorProfile'
import { featuredProjects } from '@/utils/projectShowcase'
import { categories } from '@/utils/journey'
import { useRecentJourney } from '@/useRecentJourney'
import { useCompactNav } from '@/useCompactNav'

const PortfolioWall = defineAsyncComponent(() => import('@/components/PortfolioWall.vue'))
const showWall = ref(false)
const compact = useCompactNav()
const enabled = key => site.menu.includes(key)
const works = computed(() => featuredProjects(site.showcase.cards))
const introduction = computed(() => shortBio(site.bio))
const contact = computed(() => publicContact(site.profile))
const { entries, journeyFailed, loadJourney } = useRecentJourney()
onMounted(loadJourney)
</script>

<template>
  <div class="home page-width">
    <section class="intro">
      <div class="copy">
        <h1>你好，我是 <span>{{ site.name === 'XIA' ? site.name : site.owner || site.name }}<svg viewBox="0 0 144 15" preserveAspectRatio="none" aria-hidden="true">
          <path d="M5 10Q62 -3 138 5Q147 8 138 10Q77 8 8 15Q-2 16 5 10Z" />
        </svg></span></h1>
        <p v-if="site.offline" role="alert">站点信息加载失败，请稍后重试。</p>
        <p v-else-if="introduction">{{ introduction }}</p>
        <nav aria-label="认识我">
          <template v-if="enabled('about')">
            <router-link v-if="compact" class="start" to="/resume"><Icon name="file" /> 个人简历</router-link>
            <router-link v-if="compact" to="/journey">我的经历 <Icon name="right" /></router-link>
            <router-link v-else class="start" to="/about"><Icon name="profile" /> 关于我 <Icon name="right" /></router-link>
            <a v-if="contact" class="email" :href="contact.href">联系我</a>
          </template>
          <a v-if="compact && site.github" class="github" aria-label="GitHub" title="GitHub" :href="'https://github.com/' + site.github" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 32 32" width="18" height="18" fill="currentColor" aria-hidden="true"><use href="#tech-2" /></svg>
            <span>GitHub</span>
          </a>
        </nav>
      </div>
      <div class="desk-art">
        <img class="desk" src="@/assets/imgs/west-lake-desk.webp" width="1536" height="1024" fetchpriority="high"
          alt="西湖边的书桌，窗外是落日、拱桥和远山">
      </div>
    </section>

    <AuthorNow v-if="enabled('about')" compact />
    <section v-if="enabled('projects') && works.length" class="part picks">
      <header>
        <h2>精选作品</h2>
        <router-link v-if="enabled('open-source')" to="/open-source">开源项目</router-link>
        <router-link to="/projects">全部作品 <Icon name="right" /></router-link>
      </header>
      <ProjectCards class="works-grid" :cards="works" label="精选作品" home static-tools />
    </section>

    <section v-if="enabled('about') && (entries.length || site.experience || journeyFailed)" class="part work-history">
      <header>
        <h2>{{ entries.length || !site.experience ? '毕业以后' : '工作与经历' }}</h2>
        <router-link to="/journey">全部经历 <Icon name="right" /></router-link>
      </header>
      <ol v-if="entries.length">
        <li v-for="(item, index) in entries" :key="index">
          <time :datetime="item.date">{{ item.date.replace('-', '.') }}</time>
          <router-link class="category" :to="{path:'/journey', query:{type:item.category}}">{{ categories[item.category] }}</router-link>
          <h3>
            <router-link v-if="item.link?.startsWith('/')" :to="item.link">{{ item.title }} <Icon name="right" /></router-link>
            <a v-else-if="item.link?.startsWith('https://')" :href="item.link" target="_blank" rel="noopener noreferrer">{{ item.title }} ↗</a>
            <template v-else>{{ item.title }}</template>
          </h3>
        </li>
      </ol>
      <p v-else-if="site.experience">{{ site.experience }}</p>
      <div v-else-if="journeyFailed" role="status">暂时无法读取经历。<button type="button" @click="loadJourney">重新加载</button></div>
    </section>
    <PostFeed class="part" />
    <section v-if="enabled('talks') || enabled('albums')" class="part life">
      <header>
        <h2>代码之外</h2>
        <router-link v-if="enabled('talks')" to="/talks">生活随笔 <Icon name="right" /></router-link>
        <router-link v-if="enabled('albums')" to="/albums">摄影相册 <Icon name="right" /></router-link>
      </header>
    </section>
    <details v-if="sectionEnabled('wall')" class="portfolio" @toggle="showWall = $event.target.open">
      <summary>常用技术与读者留言 <Icon name="right" /></summary>
      <PortfolioWall v-if="showWall" />
    </details>
  </div>
</template>

<style scoped>
.home { overflow-wrap:anywhere; }
.copy h1, .copy p, .work-history p { margin:0; }
.home a { text-decoration:none; }
.intro {
  /* 转场期间主内容会形成独立的混合层，插画始终使用同一底色。 */
  background:var(--paper);
  display:grid;
  grid-template-columns:1fr 46%;
  align-items:center;
  gap:6%;
  padding:clamp(45px,5.3vw,80px) 0 clamp(44px,5vw,76px);
}
.copy h1 { font-size:clamp(38px,4.6vw,64px); line-height:1.22; letter-spacing:-.055em; font-weight:700; }
.copy h1 span { position:relative; display:inline-block; max-width:100%; letter-spacing:-.04em; }
.copy h1 svg { fill: var(--spot); width:108%; position:absolute; height:.2em; bottom:-.06em; left:-3%; }
.copy p { margin:26px 0 30px; line-height:1.95; font-size:clamp(16px,1.28vw,18px); color:var(--quiet); max-width:29em; text-wrap:pretty; }
.copy nav { display:flex; gap:8px clamp(20px,2vw,32px); align-items:center; flex-wrap:wrap; }
.copy a, .part header a, summary {
  min-height:44px; display:inline-flex; gap:7px; align-items:center; justify-content:center; font-weight:550;
}
.start { padding:0 21px; background:var(--ink); color:var(--paper); border-radius:10px; }
.start:is(:hover,:focus-visible) { color:var(--spot-ink, #191918); background:var(--spot); }
/* 混合模式无法插值。两层复用同一张图，随页面底色交叉淡化。 */
.desk-art { position:relative; }
.desk { display:block; width:100%; height:auto; mix-blend-mode:multiply; opacity:calc(100% - var(--theme-dark)); }
.desk-art::after {
  content:''; position:absolute; inset:0; pointer-events:none;
  background:url('@/assets/imgs/west-lake-desk.webp') center / 100% 100% no-repeat;
  mix-blend-mode:screen; filter:invert(1) hue-rotate(180deg) brightness(1.65); opacity:var(--theme-dark);
}
.part { border-top:1px solid var(--rule); padding:32px 0 42px; }
.part header { display:flex; align-items:center; gap:22px; margin-bottom:18px; }
.part h2 { margin:0 auto 0 0; line-height:1.35; font-weight:650; font-size:clamp(22px,2.2vw,28px); letter-spacing:-.03em; }
.part header a, summary { font-size:14px; gap:3px; font-weight:450; color:var(--quiet); }
.part header a:hover, summary:hover { color:var(--ink); }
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
.life { padding-bottom:0; }
summary { justify-content:flex-start; cursor:pointer; gap:10px; }
summary::-webkit-details-marker { display:none; }
details[open] summary svg { transform:rotate(90deg); }
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) .copy a { transition:color .18s, background .18s, transform .18s; }
  .copy a:active { transform:scale(.97); }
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
  .life { padding-bottom:0; }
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
</style>
