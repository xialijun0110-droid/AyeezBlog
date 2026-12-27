<script setup lang="ts">
import { useAuthTranslate } from './useAuthTranslate'
import { ref, type PropType } from 'vue'
import { usePasswordLimit } from './passwordLimit'

const t = useAuthTranslate()
defineOptions({ inheritAttrs: false })
const props = defineProps({
  showCount: Boolean,
  passwordLimit: Number,
  id: { type: String, required: true },
  label: { type: String, required: true },
  icon: { type: String as PropType<keyof typeof paths>, required: true },
  hint: String,
  type: { type: String, default: 'text' },
})
const paths = {
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2Z',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 15v1',
  image: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 4-5 5 6M16 7a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  key: 'M10 13a6 6 0 1 1 3 3l-2 2H8v3H3v-4l6-6M17 7h.1',
  mail: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM2 6l10 7L22 6',
}
const model = defineModel({ type: String, required: true })
const input = ref<HTMLInputElement | null>(null)
const visible = ref(false)
const { warning, beforeInput } = usePasswordLimit(input, model, () => props.passwordLimit)
defineExpose({ focus: () => input.value?.focus(), reportValidity: () => input.value?.reportValidity() })
</script>

<template>
  <div class="auth-field" :class="{ secret: type === 'password', counted: showCount && $attrs.maxlength }">
    <input ref="input" v-bind="$attrs" :id="id" v-model="model" :type="visible ? 'text' : type"
      @beforeinput="beforeInput" :placeholder="hint || ' '" />
    <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path :d="paths[icon]" /></svg>
    <label :for="id">{{ label }}</label>
    <span v-if="showCount && $attrs.maxlength" class="field-count"
      :class="{ full: model.length === Number($attrs.maxlength) }">
      {{ model.length }} / {{ $attrs.maxlength }}
    </span>
    <span v-if="warning" class="password-warning" role="alert">{{ warning }}</span>
    <button v-if="type === 'password'" type="button" :aria-label="visible ? t('隐藏密码') : t('显示密码')"
      @click="visible = !visible">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
        <circle cx="12" cy="12" r="3"/>
        <path v-if="visible" d="M3 3l18 18"/>
      </svg>
    </button>
  </div>
</template>

<style scoped>
.auth-field {
  position: relative;
  min-width: 0;
  color: var(--quiet);
  border-radius: 12px;
  transition: box-shadow .2s;
}
.auth-field input {
  width: 100%;
  height: 48px;
  padding: 0 12px 0 44px;
  font: inherit;
  font-size: 16px;
  background: color-mix(in srgb, var(--paper) 48%, transparent);
  border: 1px solid var(--field-line);
  color: var(--ink);
  border-radius: inherit;
  transition: border-color .18s;
  outline: none;
}
.secret input { padding-right: 44px; }
.counted {
  container-type: inline-size;
  --count-right: 12px;
  --count-width: 56px;
}
.counted:has(input[maxlength="4"], input[maxlength="6"]) {
  --count-right: 10px;
  --count-width: 28px;
}
.counted input { padding-right: calc(var(--count-right) + var(--count-width) + 6px); }
.field-count {
  position: absolute;
  right: var(--count-right);
  top: 50%;
  transform: translateY(-50%);
  font: 12px/16px system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--quiet);
  pointer-events: none;
}
.field-count.full { color: var(--note); font-weight: 600; }
.password-warning {
  position: absolute;
  right: 10px;
  bottom: -8px;
  padding: 0 5px;
  font-size: 12px;
  line-height: 16px;
  color: var(--danger);
  border-radius: 6px;
  background: var(--base);
}
input::placeholder { color: transparent; font-size: 13px; }
input:focus::placeholder { color: var(--quiet); }
.glyph, label, button { position: absolute; top: 50%; transform: translateY(-50%); }
.glyph { left: 14px; pointer-events: none; }
button {
  right: 2px;
  background: none;
  border: 0;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: inherit;
  border-radius: 10px;
}
button:hover { color: var(--ink); }
label {
  left: 44px;
  border-radius: 12px;
  font: inherit;
  line-height: 20px;
  pointer-events: none;
  white-space: nowrap;
  transition: top .17s, left .17s, background .17s, color .17s, padding .17s, font-size .17s;
}
/* 窄框放不下完整标签和计数时，沿用浮动标签样式。 */
@container (max-width: 178px) {
  .counted label { top: 0; left: 12px; padding-inline: 6px; font-size: 12px; background: var(--base); }
}
@container (max-width: 340px) {
  #auth-totp ~ label { top: 0; left: 12px; padding-inline: 6px; font-size: 12px; background: var(--base); }
}
input:not(:placeholder-shown) ~ label, .auth-field:focus-within label {
  top: 0;
  left: 16px;
  font-size: 12px;
  font-weight: 600;
  padding-inline: 7px;
  background: var(--base);
}
.auth-field::after {
  content: '';
  position: absolute;
  pointer-events: none;
  inset: auto 16px 6px;
  height: 6px;
  background: radial-gradient(circle at calc(100% - 3px) 50%,var(--spot) 2.6px,transparent 3px),
    linear-gradient(90deg, transparent, var(--spot) 75%) left center / calc(100% - 3px) 1.5px no-repeat;
  filter: drop-shadow(0 0 3px #ffcf435c);
  transform-origin: left;
  transform: scaleX(0);
  transition: transform .32s cubic-bezier(.2,.65,.3,1);
}
.auth-field:focus-within {
  color: var(--ink);
  box-shadow: 0 0 0 3px #ffda511f, 0 0 18px #ffcd3826;
}
.auth-field:focus-within input { border-color: var(--spot); }
.auth-field:focus-within label { color: var(--spot-ink, #191918); background: var(--spot); }
.auth-field:focus-within::after { transform: scaleX(1); }
@media (hover:hover) and (pointer:fine) {
  .auth-field:hover:not(:focus-within):not(:has(:disabled)) {
    box-shadow: 0 0 13px #ffcd3821;
    color: var(--ink);
  }
  .auth-field:hover:not(:has(:disabled)) input { border-color: var(--spot); }
  .auth-field:hover:not(:focus-within):not(:has(:disabled)) label {
    top: 0;
    left: 16px;
    font-size: 12px;
    font-weight: 600;
    padding-inline: 7px;
    background: var(--base);
    color: var(--note);
  }
  .auth-field:hover:not(:focus-within):not(:has(:disabled))::after { transform: scaleX(.6); }
}
:global(html.dark .xia-auth .auth-field:focus-within label) {
  color: var(--spot);
  background: var(--base);
  box-shadow: inset 0 0 0 1px #ffda5159;
}
@media (max-width: 400px) {
  .glyph { left: 10px; }
  input::placeholder { font-size: 12px; }
  .auth-field input { padding-left: 36px; }
  label { left: 36px; font-size: 14px; }
}
</style>
