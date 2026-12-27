<script setup>
import { t } from '@/i18n/index.js'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { hasPreviousPage } from '@/utils/pageBack'
import Icon from './ReadingIcon.vue'

const props = defineProps({
  fallback: { type: [String, Object], default: '/' },
  fallbackLabel: { type: String, default: '返回首页' },
  iconOnly: Boolean,
})
const route = useRoute()
const router = useRouter()
const canGoBack = computed(() => hasPreviousPage(route.fullPath, router.options.history.state?.back))
const label = computed(() => t(canGoBack.value ? '返回上一页' : props.fallbackLabel))
function goBack() {
  if (canGoBack.value) router.back()
  // 直达详情页时用列表替换当前记录，避免后退又进入同一个详情。
  else router.replace(props.fallback)
}
</script>

<template>
  <button class="page-back" data-no-trail type="button" :aria-label="label" :title="label" @click="goBack">
    <Icon name="left" /><span v-if="!iconOnly">{{ label }}</span>
  </button>
</template>

<style scoped>
.page-back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 40px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--quiet);
  font-size: 14px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
}
.page-back:hover { color: var(--note); }
@media print { .page-back { display: none; } }
</style>
