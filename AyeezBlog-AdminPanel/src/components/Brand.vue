<script setup>
import { computed, inject } from 'vue'
import { brandLabel } from '../../../AyeezBlog-AuthUI/brand.js'
defineProps({ admin: Boolean })
const site = inject('site')
const label = computed(() => brandLabel(site.name).replace(' · ', ' '))
const base = import.meta.env.BASE_URL
</script>
<template>
  <span class="blog-brand" :class="{ admin }">
    <img :src="site.logo || base + 'mark.svg'" :alt="label ? '' : site.name" width="36" height="36" />
    <b v-if="label || admin">{{ label || '管理后台' }}</b>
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
.admin img { width: 30px; height: 30px; }
.admin b {
  padding: 0;
  font: 650 15px var(--el-font-family);
  letter-spacing: normal;
  color: var(--ink);
  background: none;
  box-shadow: none;
  text-transform: none;
}
</style>
