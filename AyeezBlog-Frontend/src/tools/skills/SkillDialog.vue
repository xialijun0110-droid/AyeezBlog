<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import ToolIcon from '../ToolIcon.vue'

defineProps({ title: String })
defineEmits(['close'])
const dialog = ref(null)
onMounted(() => dialog.value.showModal())
onBeforeUnmount(() => dialog.value.close())
</script>

<template>
  <dialog ref="dialog" data-lenis-prevent :aria-label="title" @cancel.prevent="$emit('close')" @click.self="$emit('close')">
    <div class="dialog-inner">
      <div class="row">
        <h2>{{ title }}</h2>
        <button class="square" :aria-label="$t('关闭')" @click="$emit('close')"><ToolIcon n="x" /></button>
      </div>
      <slot />
    </div>
  </dialog>
</template>
