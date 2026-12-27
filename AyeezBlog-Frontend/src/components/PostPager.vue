<script setup>
import '@/assets/css/project-glass.css'

defineProps({ page: Number, totalPages: Number, loading: Boolean })
defineEmits(['change'])
</script>

<template>
  <nav v-if="totalPages > 1" class="pager article-glass" :aria-label="$t('文章翻页')" data-no-trail>
    <button class="pager-btn" type="button" :disabled="loading || page <= 1" @click="$emit('change', page - 1)">{{ $t('上一页') }}</button>
    <span aria-live="polite" aria-atomic="true">{{ page }} / {{ totalPages }}</span>
    <button class="pager-btn" type="button" :disabled="loading || page >= totalPages" @click="$emit('change', page + 1)">{{ $t('下一页') }}</button>
  </nav>
</template>

<style scoped>
.pager { display:flex; align-items:center; gap:14px; width:fit-content; margin:28px auto 0; padding:4px; border-radius:28px; }
span { font-size:13px; font-variant-numeric:tabular-nums; color:var(--quiet); }
button { font-size:14px; padding:8px 14px; border:1px solid var(--rule); background:var(--base); border-radius:22px; min-height:44px; }
button:hover { background:var(--wash); }
button:disabled { background:transparent; border-color:transparent; opacity:.5; }
@media (max-width:740px) {
  button { flex:auto; padding:7px 9px; font-size:13px; }
}
</style>
