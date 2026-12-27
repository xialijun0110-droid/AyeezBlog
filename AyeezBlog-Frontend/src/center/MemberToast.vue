<script setup>
import { watch } from 'vue'

const status = defineModel({ type: String, required: true })
watch(status, (text, _, onCleanup) => {
  if (!text) return
  const timer = setTimeout(() => { status.value = '' }, 3000)
  onCleanup(() => clearTimeout(timer))
})
</script>
<template>
  <Teleport to="body">
    <Transition name="profile-message">
      <div v-if="status" role="status" class="profile-success">
        <slot name="icon">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="10" fill="var(--spot)" />
            <path d="m5.5 10 3 3 6-6" pathLength="1" fill="none" stroke="var(--spot-ink, #191918)" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </slot>
        {{ $t(status) }}
      </div>
    </Transition>
  </Teleport>
</template>
<style scoped>
.profile-success {
  position: fixed;
  z-index: 3000;
  top: calc(20px + env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 12px 18px;
  border-radius: 14px;
  border: 1px solid var(--rule);
  background: var(--paper);
  color: var(--ink);
  font: 600 14px/1.5 system-ui;
  box-shadow: 0 6px 24px #0002;
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .profile-message-enter-active {
    transition: opacity .16s, translate .24s var(--motion-pop, ease-out);
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .profile-message-leave-active {
    transition: opacity .14s, translate .14s ease-in;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .profile-message-enter-active path {
    stroke-dasharray: 1;
    animation: draw-check .16s .06s ease-out backwards;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .profile-message-enter-from { opacity: 0; translate: 0 -10px; }
  html:not([data-motion="off"], [data-motion="reduced"]) .profile-message-leave-to { opacity: 0; translate: 0 -5px; }
}
@keyframes draw-check { from { stroke-dashoffset: 1; } }
</style>
