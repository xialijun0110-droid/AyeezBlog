<script setup>
defineProps({
  name: { type: String, required: true },
  topic: { type: Object, required: true },
})
</script>

<template>
  <router-link class="skill-link" :to="{ name: 'Archive', query: { topic: topic.name } }"
    :aria-label="$t(`查看 ${name} 相关文章 · ${topic.count} 篇`, `View ${topic.count} ${name} ${topic.count === 1 ? 'post' : 'posts'}`)">
    <span class="skill-label">{{ name }}</span>
    <small aria-hidden="true">{{ topic.count }} {{ $t('篇', topic.count === 1 ? 'post' : 'posts') }}</small>
  </router-link>
</template>

<style scoped>
.skill-link {
  display: flex; align-items: center; min-width: 0; gap: 5px; text-decoration: none;
  scroll-margin-top: inherit;
}
.skill-label { text-decoration: underline dotted var(--rule); }
/* 英文篇数比中文长，优先让整段计数换行，保留技术名称。 */
.skill-link:lang(en) { flex-wrap: wrap; row-gap: 0; }
@media screen and (max-width: 400px) {
  .skill-link:lang(en) { font-size: 14px; }
}
.skill-link:is(:hover, :focus-visible) .skill-label { text-decoration-color: currentColor; }
/* 用外层技能项定位，让名称旁的图标也可以点击。 */
.skill-link::after { content: ''; position: absolute; inset: var(--skill-hit-area, -5px); }
small { white-space: nowrap; color: var(--note); font-size: 12px; font-variant-numeric: tabular-nums; }
/* 预留篇数的宽度，悬停时不挤动相邻技能。触屏接入鼠标后也直接展示。 */
@media screen and (width > 720px) and (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .skill-link:not(:hover, :focus-visible) small { visibility: hidden; }
}
@media print {
  .skill-link { color: inherit; }
  .skill-label { text-decoration: none; }
  .skill-link::after { content: none; }
  small { display: none; }
}
</style>
