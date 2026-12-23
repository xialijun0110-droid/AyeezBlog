<script setup>
import { site, sectionEnabled } from '../studio'
import ShareLink from '@/components/ShareLink.vue'
import { getTwikooEnvId } from '@/utils/twikoo'
const comments = getTwikooEnvId()
</script>
<template>
  <section class="support">
    <span class="section-label">SUPPORT</span>
    <h1>支持作者</h1>
    <p>{{ site.showcase.supportText }}</p>
    <img v-if="site.showcase.supportImage" :src="site.showcase.supportImage" alt="支持作者" referrerpolicy="no-referrer">
    <a v-if="site.showcase.supportUrl" :href="site.showcase.supportUrl" target="_blank" rel="noopener noreferrer">
      {{ site.showcase.supportLabel }} <span>↗</span>
    </a>
    <div v-if="sectionEnabled('sharing')"><strong>分享 {{ site.name }}</strong><ShareLink path="/" /></div>
    <router-link v-if="sectionEnabled('sharing')" to="/archive">挑一篇文章分享 <span>浏览文章 ↗</span></router-link>
    <a v-if="site.github" :href="'https://github.com/'+site.github" target="_blank" rel="noopener">在 GitHub 关注我 <span>@{{ site.github }} ↗</span></a>
    <router-link v-if="comments" to="/comments">给我留言 <span>留言板 ↗</span></router-link>
    <router-link to="/open-source">支持开源作者 <span>项目仓库 ↗</span></router-link>
  </section>
</template>
<style scoped>
.support { width:min(92%,680px); text-align:center; margin:44px auto; }
h1 { font:700 40px var(--serif); margin:18px auto; }
p,span { color:var(--quiet); font-size:14px; }
p { margin-bottom:36px; white-space:pre-wrap; overflow-wrap:anywhere; }
img { width:min(100%,240px); margin-bottom:22px; }
.support > a, .support > div { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; text-decoration:none; padding:20px 4px; border-top:1px dashed var(--rule); gap:10px; }
</style>
