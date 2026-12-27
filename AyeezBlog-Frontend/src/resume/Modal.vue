<script setup>
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import Icon from '@/components/ReadingIcon.vue'
defineProps({ title:String, wide:Boolean })
defineEmits(['close'])
const dialog=ref()
const heading=useId()
onMounted(()=>dialog.value.showModal())
// 先关闭原生对话框再卸载，让浏览器把键盘焦点交还给入口按钮。
onBeforeUnmount(()=>dialog.value?.close())
</script>

<template>
  <dialog class="cv-modal" :class="{'cv-wide':wide}" :aria-labelledby="heading" ref="dialog" data-lenis-prevent @cancel.prevent="$emit('close')">
    <div class="cv-between modal-head"><h2 :id="heading">{{title}}</h2><button type="button" class="cv-icon" :aria-label="$t('关闭')" @click="$emit('close')"><Icon name="close"/></button></div>
    <slot/>
  </dialog>
</template>

<style scoped>
.modal-head {flex-wrap:nowrap;gap:10px}
.modal-head h2 {min-width:0;overflow-wrap:anywhere}
.modal-head .cv-icon {flex:none}
@media (pointer:coarse) {
  .modal-head .cv-icon {width:44px;min-height:44px}
  .cv-modal :deep(.cv-control) {font-size:16px}
}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) .cv-modal[open] {
    animation:cv-modal-in .17s var(--motion-out,cubic-bezier(.2,.75,.25,1));
  }
  html:not([data-motion="off"],[data-motion="reduced"]) .cv-modal[open]::backdrop {
    animation:cv-shade-in .15s ease-out;
  }
}
@keyframes cv-modal-in {from {opacity:0;translate:0 8px}}
@keyframes cv-shade-in {from {opacity:0}}
</style>
