<script setup>
import PortfolioWall from '@/components/PortfolioWall.vue'
import PostFeed from '@/components/PostFeed.vue'
import { site, sectionEnabled } from '../studio'
import '@/assets/css/portfolio.css'

const entries = [
  { path: { path: '/archive', query: { topic: site.showcase.writingTopic } }, label: '技术笔记', tag: 'WRITING' },
  { path: '/open-source', label: '开源项目', tag: 'WORKS' },
  { path: '/talks', label: '生活随笔', tag: 'JOURNAL' },
]
</script>

<template>
  <div class="portfolio page-width">
    <section class="xa-intro">
      <span class="xa-eyebrow">PORTFOLIO</span>
      <h1>代码<em>&amp;</em>生活</h1>
      <p v-if="site.bio && site.bio !== '技术笔记与开源项目'">
        你好，我是 <b>{{ site.owner || site.name }}</b
        >。<br />{{ site.bio }}
      </p>
      <p v-else>
        你好，我是 <b>{{ site.owner || site.name }}</b
        >，一名喜欢做小工具的全栈开发者。<br />
        这里记录我写的代码、做的项目，还有偶尔冒出来的想法。
      </p>
      <p v-if="site.offline" role="alert">站点信息加载失败，请稍后重试。</p>
    </section>
    <nav class="xa-paths" aria-label="精选栏目">
      <router-link v-for="entry in entries" :key="entry.tag" :to="entry.path">
        <small>{{ entry.tag }}</small
        ><strong>{{ entry.label }}</strong>
        <svg viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.5" fill="none" aria-hidden="true">
          <path d="M5 15 15 5M5 5h10v10" />
        </svg>
      </router-link>
    </nav>
    <PortfolioWall v-if="sectionEnabled('wall')" />
  </div>
  <PostFeed class="page-width" />
</template>
