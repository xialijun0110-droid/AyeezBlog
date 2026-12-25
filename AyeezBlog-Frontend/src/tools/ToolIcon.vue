<script setup>
import sprite from './icons.svg'

defineProps({ n: String, s: { type: Number, default: 18 } })
</script>

<template>
  <svg class="icon" aria-hidden="true" :width="s" :height="s">
    <use :href="sprite + '#' + n" />
  </svg>
</template>

<style scoped>
.icon { display:inline-block; flex:none; vertical-align:middle; }
</style>
