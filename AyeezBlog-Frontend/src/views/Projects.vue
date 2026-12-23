<script setup>
import { computed } from 'vue'
import { site } from '../studio'
import { usePublications } from '@/usePublications'
import PostRows from '@/components/PostRows.vue'
const {posts, loading, failed, reload} = usePublications(true, { reusePreview: true })
const writings = computed(() => posts.value.filter(p => p.topics.includes(site.showcase.projectTopic)))
const related = computed(() => writings.value.length
  ? writings.value : posts.value.filter(post => post.topics.includes(site.showcase.writingTopic)).slice(0,4))
const features = site.showcase.cards
</script>
<template>
  <section class="works page-width">
    <span class="section-label">PROJECTS</span>
    <h1>项目展示</h1>
    <p class="intro">在这里体验 {{ site.name }} 的功能，或去看<router-link to="/open-source">开源仓库 ↗</router-link>。</p>
    <section v-if="site.cases"><h2>项目案例</h2><p class="cases">{{ site.cases }}</p></section>
    <h2 v-if="features.length">{{ site.showcase.projectHeading }}</h2>
    <div v-if="features.length" class="features">
      <component v-for="(item,index) in features" :key="index"
        :is="item.path.startsWith('/') ? 'router-link' : 'a'"
        v-bind="item.path.startsWith('/') ? {to:item.path} : {href:item.path,target:'_blank',rel:'noopener noreferrer'}">
        <div class="art"><img :src="'/trail/design/'+item.icon+'.png'" alt=""></div>
        <strong>{{ item.name }} <span>↗</span></strong><p>{{ item.description }}</p>
      </component>
    </div>
    <p v-if="loading" role="status">正在加载文章…</p>
    <p v-else-if="failed" role="alert">文章加载失败。<button @click="reload">重试</button></p>
    <template v-else-if="related.length">
      <h2>{{ writings.length ? '项目手记' : site.showcase.writingTopic }}</h2>
      <PostRows :posts="related" />
    </template>
  </section>
</template>
<style scoped>
.works { margin-block:40px; }
h1 { font:700 42px var(--serif); margin:14px auto; }
h1,.intro { text-align:center; }
h2 { font:700 22px var(--serif); margin:36px 0 16px; border-bottom:1px dashed var(--rule); padding-bottom:12px; }
p { font-size:14px; color:var(--quiet); margin:6px 0; }
.cases { white-space:pre-wrap; overflow-wrap:anywhere; }
.features { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:24px; }
.features a { text-decoration:none; overflow-wrap:anywhere; }
.art { display:grid; place-items:center; aspect-ratio:1.65; background:#faedce; border-radius:9px; margin-bottom:14px; }
.features a:nth-child(2) .art { background:#dbe7f8; }
.features a:nth-child(3) .art { background:#d6eade; }
img { width:44%; transition:transform .4s; }
@media(prefers-reduced-motion:no-preference) { a:hover img { transform:scale(1.06) rotate(-4deg); } }
strong { font-size:18px; }
strong span { float:right; color:var(--quiet); }
@media(max-width:680px){.features{grid-template-columns:1fr} .art{aspect-ratio:2.25} img{width:33%}}
</style>
