<script setup>
import { onMounted, ref } from 'vue'
import CountedInput from './CountedInput.vue'

const props = defineProps({
  label: { type: String, required: true },
  limit: { type: Number, required: true },
  initial: { type: String, default: '' },
  placeholder: String,
  required: Boolean,
})
const emit = defineEmits(['cancel', 'confirm'])
const dialog = ref(null)
const value = ref(props.initial)
onMounted(() => dialog.value.showModal())
</script>

<template>
  <dialog ref="dialog" :aria-label="label" @cancel.prevent="emit('cancel')">
    <form @submit.prevent="emit('confirm', value)">
      <slot />
      <CountedInput v-model="value" :label="label" :placeholder="placeholder" :limit="limit" :required="required" autofocus />
      <div class="actions">
        <button type="button" @click="emit('cancel')">{{ $t('取消') }}</button>
        <button class="primary">{{ $t('确认') }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(390px, 100% - 32px);
  padding: 20px;
  border: 1px solid var(--rule);
  border-radius: 16px;
  background: var(--base);
  color: var(--ink);
}
dialog::backdrop { background: #0005; }
dialog .actions { justify-content: flex-end; margin-bottom: 0; }
</style>
