<script setup>
import { inject } from 'vue'
const site = inject('site')
const base = import.meta.env.BASE_URL
</script>
<template>
  <span class="blog-brand">
    <img :src="site.logo || base + 'mark.svg'" alt="" width="36" height="36" />
    <b>{{ site.name.replace(' · ', ' ') }}</b>
  </span>
</template>
<style scoped>
.blog-brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  max-width: 100%;
}
img {
  object-fit: cover;
  border-radius: 50%;
}
b {
  font: 600 11px var(--mono);
  letter-spacing: -0.03em;
  color: #211c0e;
  background: var(--spot);
  border-radius: 20px;
  padding: 6px 10px;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 3px 12px #e4b72038;
}
</style>
