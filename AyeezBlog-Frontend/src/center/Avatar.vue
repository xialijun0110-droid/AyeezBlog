<script setup>
import { ref, watch } from 'vue'
const props = defineProps({ user: Object, size: { type: Number, default: 36 } })
const failed = ref(false)
watch(
  () => props.user?.avatar,
  () => (failed.value = false),
)
</script>
<template>
  <span class="portrait" :style="{ width: size + 'px', height: size + 'px', fontSize: size * 0.4 + 'px' }">
    <img
      v-if="user?.avatar && !failed"
      :src="user.avatar"
      alt=""
      referrerpolicy="no-referrer"
      @error="failed = true"
    />
    <template v-else>{{
      Array.from(user?.nickname || user?.displayName || user?.username || '?')[0].toUpperCase()
    }}</template>
  </span>
</template>
<style scoped>
.portrait {
  display: inline-grid;
  place-items: center;
  flex: none;
  border-radius: 50%;
  overflow: hidden;
  font: 700 1em var(--mono);
  background: var(--tint);
  color: var(--ink);
  box-shadow: 0 0 0 1px var(--rule);
}
.portrait img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}
</style>
