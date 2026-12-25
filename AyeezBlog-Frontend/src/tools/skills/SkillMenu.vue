<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import ToolIcon from '../ToolIcon.vue'

defineProps({ label: String, primary: Boolean })
const menu = ref(null)
const trigger = ref(null)
const open = ref(false)

function dismiss(event) {
  if (open.value && !menu.value.contains(event.target)) open.value = false
}
function onEscape() {
  open.value = false
  trigger.value.focus()
}

onMounted(() => {
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
</script>

<template>
  <div ref="menu" class="menu" @keydown.esc="onEscape">
    <button ref="trigger" :class="primary ? 'btn primary' : 'bare'" :aria-label="label" :aria-expanded="open" @click="open = !open">
      <slot name="trigger" />
      <ToolIcon n="chevron-down" :s="15" />
    </button>
    <div v-if="open" class="popover" @click="open = false"><slot /></div>
  </div>
</template>
