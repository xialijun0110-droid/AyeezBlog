<script setup>
import { computed } from 'vue'
import ToolIcon from '../ToolIcon.vue'

const props = defineProps({ id: String, big: Boolean })
const badges = {
  'java-review': ['code', 'blue'], 'weekly-report': ['file-text', 'butter'], 'excel-analysis': ['table', 'mint'],
  'tech-writing': ['feather', 'violet'], 'ui-review': ['palette', 'pink'], 'sql-tuning': ['database', 'orange'],
  'resume-polish': ['file-cv', 'orange'], 'meeting-notes': ['messages', 'blue'], 'chart-choice': ['chart-bar', 'mint'],
  'release-notes': ['notes', 'butter'], 'color-palette': ['color-swatch', 'violet'], 'api-tests': ['terminal-2', 'blue'],
  'funnel-check': ['filter', 'violet'], microcopy: ['pencil', 'pink'], 'story-outline': ['movie', 'orange'],
  'github.frontend-design': ['palette', 'violet'], 'github.baseline-ui': ['layout-grid', 'pink'],
  'github.fixing-motion-performance': ['activity', 'orange'], 'github.create-adaptable-composable': ['code', 'mint'],
  'github.fixing-accessibility': ['circle-check', 'blue'], 'github.fixing-metadata': ['file-text', 'butter']
}
const badge = computed(() => Object.hasOwn(badges, props.id) ? badges[props.id] : ['sparkles', 'butter'])
</script>

<template>
  <span class="badge" :class="[badge[1], { big }]">
    <ToolIcon :n="badge[0]" :s="big ? 34 : 24" />
  </span>
</template>
