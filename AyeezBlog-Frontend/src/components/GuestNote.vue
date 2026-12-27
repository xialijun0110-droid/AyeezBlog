<script setup>
import { displayDate } from '@/utils/portfolio'
defineProps({ item: { type: Object, required: true }, index: Number, pinned: Boolean })
</script>
<template>
  <article class="xa-comment">
    <p class="xa-quote" :title="item.quote">{{ item.quote }}</p>
    <div class="xa-person">
      <img class="xa-face" :src="'/faces/' + (index % 6) + '.svg'" alt="" width="30" height="30" />
      <span
        ><b>{{ item.name || $t('匿名') }}</b
        ><small>{{ item.label || displayDate(item.created, $locale) || $t('读者') }}</small></span
      >
      <svg v-if="pinned" class="xa-mark" viewBox="0 0 24 24" aria-hidden="true">
        <path v-if="index === 0" d="M3 20L12 4l9 16Z" fill="currentColor" />
        <path v-else d="M3 17L17 3M7 21L21 7M17 21L21 17" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
    </div>
  </article>
</template>
