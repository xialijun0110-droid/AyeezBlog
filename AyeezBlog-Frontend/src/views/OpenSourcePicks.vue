<script setup>
import { site } from '@/studio'
import LakeTimeline from '@/components/picks/LakeTimeline.vue'
import BitsPlayground from '@/components/picks/BitsPlayground.vue'
import '@/assets/css/project-glass.css'

const picks = [
  {
    name: 'Anime.js', category: 'JavaScript 动画引擎', demo: LakeTimeline,
    website: 'https://animejs.com/', repo: 'juliangarnier/anime', color: '#ffbf54',
    note: '我喜欢它的时间线。把小船的出发时间往后挪半秒，画桥和月升的节奏都不用跟着改。',
    example: '本页的西湖月升动画',
  },
  {
    name: 'Vue Bits', category: 'Vue 动效组件库', demo: BitsPlayground,
    website: 'https://vue-bits.dev/', repo: 'DavidHDev/vue-bits', color: '#55cdaa',
    note: '给照片加个转场，挑一个组件就够了。我选了像素切换，让方块像水波一样从画面中心散开。',
    example: '本页的西湖昼夜切换',
    link: { menu: 'albums', to: '/albums', label: '摄影相册的封面切换' },
  },
]
</script>

<template>
  <section class="picks page-width">
    <header>
      <h1>{{ $t('开源推荐') }}<span>{{ $t('。', '.') }}</span></h1>
      <p>{{ $t('我为什么喜欢这些项目，又用它们做了什么。') }}</p>
      <router-link v-if="site.menu.includes('open-source')" to="/open-source">{{ $t('我的开源 →') }}</router-link>
    </header>
    <div class="shelf">
      <article v-for="item in picks" :key="item.repo" class="project-glass" :style="{ '--glow': item.color }" data-no-trail>
        <component :is="item.demo" />
        <div class="details">
          <h2>{{ item.name }} <small>{{ $t(item.category) }}</small></h2>
          <p>{{ item.note }}</p>
          <div class="example">
            <span>{{ $t('本站实例') }}</span>
            <router-link v-if="item.link && site.menu.includes(item.link.menu)" :to="item.link.to">{{ $t(item.link.label) }} →</router-link>
            <template v-else>{{ $t(item.example) }}</template>
          </div>
          <div class="links">
            <a :href="item.website" target="_blank" rel="noopener noreferrer" :aria-label="item.name+$t(' 官网')">{{ $t('官网 ↗') }}</a>
            <a :href="'https://github.com/' + item.repo" target="_blank" rel="noopener noreferrer" :aria-label="item.name+$t(' GitHub 仓库')">
              <svg width="17" height="17" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><use href="#tech-2" /></svg>
              GitHub ↗
            </a>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.picks { padding-block:clamp(24px,3vw,40px) 64px; }
header { display:grid; grid-template-columns:1fr auto; gap:8px 14px; align-items:center; margin-bottom:28px; }
h1, h2, p { margin:0; }
h1 { font-size:clamp(30px,5vw,46px); line-height:1.3; letter-spacing:-.035em; }
h1 span { color:var(--note); }
header a { grid-column:2; grid-row:1 / 3; align-self:end; }
a { font-size:14px; display:inline-flex; align-items:center; gap:7px; min-height:42px; text-decoration:none; color:var(--ink); }
a:is(:hover,:focus-visible) { color:var(--note); text-decoration:underline; text-underline-offset:4px; }
p, small { color:var(--quiet); font-size:14px; line-height:1.8; }
.shelf { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(18px,2vw,32px); }
article { padding:7px; display:flex; flex-direction:column; --glow-strength:17%; --card-filter:none; }
.details { flex:1; display:flex; flex-direction:column; padding:16px clamp(11px,1.2vw,22px) 5px; }
h2 { font-size:24px; letter-spacing:-.025em; display:flex; align-items:baseline; flex-wrap:wrap; gap:0 12px; line-height:1.4; }
small { font-weight:400; letter-spacing:normal; font-size:13px; }
.details p { margin:7px 0 2px; text-wrap:pretty; }
.example { margin-top:auto; min-height:42px; display:flex; align-items:center; gap:12px; font-size:14px; }
.example span { flex:none; font-size:12px; color:var(--quiet); }
.example a { text-decoration:underline; text-decoration-color:var(--rule); text-underline-offset:4px; }
.example a:is(:hover,:focus-visible) { text-decoration-color:currentColor; }
.links { padding-top:5px; display:flex; gap:24px; border-top:1px solid var(--rule); }
.links a { font-weight:550; }
.shelf :deep(.demo) { position:relative; display:block; width:100%; overflow:hidden; border-radius:19px; aspect-ratio:1.9; isolation:isolate; }
.shelf :deep(.demo-controls) {
  display:flex; align-items:center; gap:10px; padding:5px 0; margin:0 12px; min-height:56px; border-bottom:1px solid var(--rule);
}
.shelf :deep(:where(button)) { border:0; background:none; padding:0; font-size:14px; color:var(--ink); }
.shelf :deep(button.demo:focus-visible) { outline-offset:-4px; outline-color:#ffe2a3; }
@media(max-width:760px) {
  .shelf { grid-template-columns:1fr; gap:26px; }
  header { margin-bottom:20px; }
  header p { grid-column:1/-1; }
  header a { grid-row:1; }
}
</style>
