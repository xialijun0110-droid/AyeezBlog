<script setup>
import PostCover from './PostCover.vue'
import { displayDate } from '@/utils/portfolio'
defineProps({ posts: { type: Array, required: true } })
</script>

<template>
  <div class="rows">
    <router-link v-for="post in posts" :key="post.id" :to="{ name: 'PostDetail', params: { id: post.id } }">
      <PostCover v-if="post.cover" :src="post.cover" @error="$event.target.hidden = true" />
      <span>
        <strong>{{ post.title }}</strong>
        <small>{{ post.topics.slice(0, 4).join(' · ') || post.description }}</small>
      </span>
      <time>{{ displayDate(post.date) }}</time>
      <b aria-hidden="true">↗</b>
    </router-link>
  </div>
</template>

<style scoped>
.rows a { display:flex; gap:18px; align-items:center; padding:17px 6px; border-bottom:1px dashed var(--rule); color:var(--ink); text-decoration:none; }
.rows a:hover, .rows a:focus-visible { color:var(--note); background:var(--wash); }
img { width:88px; aspect-ratio:1.55; object-fit:cover; border-radius:6px; }
span { flex:1; min-width:0; }
strong { font-size:16px; font-weight:600; overflow-wrap:anywhere; }
small { display:block; color:var(--quiet); font-size:12px; margin-top:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
time,b { color:var(--quiet); font:13px var(--mono); }
b { font-size:18px; transition:transform .25s; }
a:hover b { transform:rotate(45deg); }
@media (max-width:600px) {
  .rows a { display:grid; grid-template-columns:64px 1fr; gap:4px 12px; padding:14px 0; }
  img { width:64px; grid-row:span 2; }
  span,time { grid-column:2; }
  span:first-child, span:first-child + time { grid-column:span 2; }
  strong { font-size:14px; }
  time { font-size:11px; }
  b { display:none; }
}
</style>
