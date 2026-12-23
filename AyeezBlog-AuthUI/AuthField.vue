<script setup>
import { computed, ref, useAttrs, watchEffect } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  showCount: Boolean,
  id: { type: String, required: true },
  label: { type: String, required: true },
  icon: { type: String, required: true },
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
const input = ref(null)
const visible = ref(false)
const attrs = useAttrs()
const bytes = computed(() => props.showCount && props.type === 'password'
  ? new TextEncoder().encode(model.value).length : 0)
const over = computed(() => bytes.value > Number(attrs.maxlength))
watchEffect(() => {
  if (props.showCount && props.type === 'password') {
    input.value?.setCustomValidity(over.value ? '密码不能超过 ' + attrs.maxlength + ' 字节' : '')
  }
})
defineExpose({ focus: () => input.value?.focus(), reportValidity: () => input.value?.reportValidity() })
</script>

<template>
  <div class="auth-field" :class="{ secret: type === 'password' }">
    <input ref="input" v-bind="$attrs" :id="id" v-model="model" :type="visible ? 'text' : type"
      :placeholder="hint || ' '" />
    <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path :d="paths[icon]" /></svg>
    <label :for="id">{{ label }}</label>
    <span v-if="showCount && $attrs.maxlength" class="field-count" :class="{ over }">
      <template v-if="type === 'password'">{{ model.length }} 字符 · {{ bytes }} / {{ $attrs.maxlength }} 字节</template>
      <template v-else>{{ model.length }} / {{ $attrs.maxlength }}</template>
    </span>
    <button v-if="type === 'password'" type="button" :aria-label="visible ? '隐藏密码' : '显示密码'"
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
.field-count {
  position: absolute;
  right: 10px;
  top: 0;
  transform: translateY(-50%);
  border-radius: 8px;
  padding: 0 5px;
  font: 11px/16px system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--quiet);
  background: var(--base);
  pointer-events: none;
}
.field-count.over { color: var(--danger); }
#verify-image ~ .field-count, #auth-code ~ .field-count { right: 5px; }
#auth-totp ~ .field-count { top: 100%; }
.secret input { padding-right: 44px; }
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
