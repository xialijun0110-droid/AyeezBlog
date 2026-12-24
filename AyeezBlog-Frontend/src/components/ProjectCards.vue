<script setup>
import ProjectArt from './ProjectArt.vue'

defineProps({ cards: Array, label: String, topics: Array, covers: Array })
const emit = defineEmits(['notes'])

function link(item) {
  if (item.kind === 'wave') return { href: item.path, onClick: event => emit('notes', event) }
  return item.path.startsWith('/') ? { to: item.path } : { href: item.path, target: '_blank', rel: 'noopener noreferrer' }
}
</script>
<template>
  <div class="features" :aria-label="label">
    <component v-for="(item,index) in cards" :key="index + item.path"
      :is="item.path.startsWith('/') ? 'router-link' : 'a'" v-bind="link(item)" class="tile">
      <ProjectArt :cover="item.cover" :kind="item.kind" :icon="item.icon" :topics="topics" :covers="covers" />
      <div class="caption">
        <strong>{{ item.name }}</strong>
        <p v-if="item.description">{{ item.description }}</p>
        <ul v-if="item.techStack?.length" aria-label="技术栈">
          <li v-for="tag in item.techStack" :key="tag">{{ tag }}</li>
        </ul><span aria-hidden="true">↗</span>
      </div>
    </component>
  </div>
</template>
<style scoped>
.caption ul { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 12px 0 0; padding: 0; }
.caption li { color: var(--quiet); background: var(--track); border-radius: 6px; font-size: 12px; padding: 3px 8px; }
.features { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }
.features a { grid-column: span 5; display: flex; flex-direction: column; }
.features a:nth-child(4n+1), .features a:nth-child(4n) { grid-column: span 7; }
.features a:last-child:nth-child(odd) { grid-column: 1/-1; }
.caption { padding: 0 54px 22px 24px; position: relative; margin-top: auto; }
.caption strong { font-size: 20px; font-weight: 550; }
.caption p { margin-top: 4px; font-size: 14px; }
.caption span { position: absolute; right: 24px; bottom: 26px; font-size: 20px; transition: transform .25s; }
.tile:hover span { transform: translate(2px,-2px); }
@media(max-width:740px) {
  .features { display: flex; flex-direction: column; gap: 12px; }
  .caption { padding: 0 46px 16px 18px; }
  .caption strong { font-size: 18px; }
}
</style>
