<script setup>
import PostCover from './PostCover.vue'
import { displayDate } from '@/utils/portfolio'
defineProps({ posts: { type: Array, required: true }, cards: Boolean })
</script>

<template>
  <div class="rows">
    <router-link v-for="post in posts" :key="post.id" :to="{ name: 'PostDetail', params: { id: post.id } }"
      :class="{ 'post-card': cards }" :data-no-trail="cards ? '' : null">
      <PostCover v-if="post.cover" :src="post.cover" @error="$event.target.hidden = true" />
      <span>
        <strong>{{ post.title }}</strong>
        <small>{{ post.topics.slice(0, 4).join(' · ') || post.description }}</small>
      </span>
      <time>{{ displayDate(post.date, $locale) }}</time>
      <b aria-hidden="true">↗</b>
    </router-link>
  </div>
</template>

<style scoped>
.rows a { display:flex; gap:18px; align-items:center; padding:17px 6px; color:var(--ink); text-decoration:none; transition:color .14s, background-color .14s; }
.rows a:is(:hover,:focus-visible) { color:var(--note); }
.rows a:not(.post-card) { border-bottom:1px dashed var(--rule); }
.rows a:not(.post-card):is(:hover,:focus-visible) { background:var(--wash); }
.rows .post-card { padding:12px 18px 12px 12px; border-radius:18px; background:var(--base); }
.post-card:not(:focus-visible), .post-card b { outline:1px solid var(--rule); }
.post-card + .post-card { margin-top:12px; }
.post-card img { border-radius:10px; }
.post-card b { display:grid; place-items:center; flex:none; width:28px; height:28px; border-radius:50%; font-size:17px; pointer-events:none; }
.post-card:is(:hover,:focus-visible) b { color:var(--note); }
@media (prefers-contrast:more), (forced-colors:active) {
  .post-card:not(:focus-visible), .post-card b { outline-color:var(--ink); }
}
img { width:88px; aspect-ratio:1.55; object-fit:cover; border-radius:6px; }
span { flex:1; min-width:0; }
strong { font-size:16px; font-weight:600; overflow-wrap:anywhere; }
small { display:block; color:var(--quiet); font-size:12px; margin-top:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
time,b { color:var(--quiet); font:13px var(--mono); }
b { font-size:18px; transition:transform .2s var(--motion-pop); }
a:not(.post-card):is(:hover,:focus-visible) b { transform:translateX(2px) rotate(45deg); color:var(--note); }
a:not(.post-card):active b { transform:scale(.87) rotate(45deg); }
@media (max-width:600px) {
  .rows a { display:grid; grid-template-columns:64px 1fr; gap:4px 12px; padding:14px 0; }
  .rows .post-card { padding:10px; border-radius:16px; }
  img { width:64px; grid-row:span 2; }
  span,time { grid-column:2; }
  span:first-child, span:first-child + time { grid-column:span 2; }
  .post-card:has(> img[hidden]) :is(span,time) { grid-column:1/-1; }
  strong { font-size:14px; }
  time { font-size:11px; }
  b, .post-card b { display:none; }
}
</style>
