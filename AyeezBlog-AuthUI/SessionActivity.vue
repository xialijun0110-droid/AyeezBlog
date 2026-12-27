<script setup>
import { useAuthTranslate } from './useAuthTranslate'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { monitorSession } from './sessionActivity'

const t = useAuthTranslate()
const props = defineProps({ admin: Boolean, guest: Boolean })
const emit = defineEmits(['expired', 'changed'])
const warning = ref('')
let stop
onMounted(() => {
  const endpoint = props.admin ? '/api/admin/session/activity' : '/api/auth/session/activity'
  stop = monitorSession(endpoint, value => { warning.value = value }, () => emit('expired'), {
    guest: props.guest,
    changed: () => emit('changed'),
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <Teleport to="body">
    <div v-if="warning" class="session-warning" role="status">
      <template v-if="warning === 'absolute'">{{ t('本次登录将在 1 分钟内到期，请保存内容并重新登录。') }}</template>
      <template v-else>
        {{ t('即将因长时间未操作退出登录') }}
        <!-- 和编辑、点击等操作共用同一套活跃上报。 -->
        <button type="button">{{ t('继续使用') }}</button>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.session-warning {
  position: fixed;
  z-index: 10000;
  inset: auto 0 calc(20px + env(safe-area-inset-bottom));
  margin: auto;
  width: fit-content;
  max-width: calc(100% - 32px);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--ink);
  color: var(--base);
  box-shadow: 0 4px 18px #0002;
  font-size: 14px;
}
.session-warning button {
  flex: none;
  background: var(--base);
  color: var(--ink);
  border: 0;
  border-radius: 8px;
  padding: 8px 12px;
  font: inherit;
  cursor: pointer;
}
</style>
