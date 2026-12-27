<script setup>
import { useAuthTranslate } from './useAuthTranslate'
import { ref } from 'vue'
import AuthField from './AuthField.vue'

const t = useAuthTranslate()
defineProps({ showCount: Boolean, challenge: Object, busy: Boolean, refreshing: Boolean, retry: String })
defineEmits(['refresh'])
const answer = defineModel({ type: String, required: true })
const field = ref(null)
function sanitize(event) {
  // 直接同步原生输入，避免清除非数字时模型值未变、视图却残留字符。
  event.target.value = event.target.value.replace(/[^0-9]/g, '')
}
defineExpose({ focus: () => field.value?.focus(), reportValidity: () => field.value?.reportValidity() })
</script>

<template>
  <div class="captcha">
    <AuthField :show-count="showCount" id="verify-image" ref="field" v-model="answer" icon="image" :label="t('图形验证码')"
      maxlength="4" minlength="4" pattern="[0-9]{4}" required :disabled="!!retry || busy"
      aria-describedby="captcha-hint" spellcheck="false" autocomplete="off" inputmode="numeric"
      @input.capture="sanitize" />
    <button type="button" :aria-label="t('换一张图形验证码')" :aria-busy="refreshing"
      :disabled="busy || !!retry" @click="$emit('refresh')">
      <img v-if="challenge" :src="challenge.image" :alt="t('图形验证码')" width="152" height="48" />
      <span v-else>{{ retry || (busy ? t('加载中…') : t('重新加载')) }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 10a9 9 0 0 1 15-5l3 3m0-6v6h-6M21 14a9 9 0 0 1-15 5l-3-3m0 6v-6h6"/>
      </svg>
    </button>
    <small id="captcha-hint" :class="{ warning: retry }">
      {{ retry ? t('输错次数已达上限，倒计时结束后可重新验证。') : t('2 分钟内有效，连续输错 5 次需等 10 分钟。') }}
    </small>
  </div>
</template>

<style scoped>
.captcha {
  position: relative;
  margin-bottom: 6px;
  display: grid;
  grid-template-columns: minmax(0,1fr) min(45%,160px);
  column-gap: 12px;
  align-items: center;
}
button {
  border: 0;
  background: none;
  color: var(--quiet);
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px;
  align-items: center;
  padding: 0;
  height: 48px;
  font: inherit;
}
img { width: 100%; height: auto; border-radius: 8px; background: #fff6cf; }
svg { transition: transform .3s; }
button[aria-busy="true"]:disabled { opacity: 1; cursor: progress; }
@media (prefers-reduced-motion: no-preference) {
  button[aria-busy="true"] svg { animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
}
button:enabled:hover svg { transform: rotate(60deg); }
small { grid-column: 1/-1; font-size: 12px; color: var(--quiet); }
.warning { color: var(--danger); margin-top: 6px; }
small:not(.warning) {
  position: absolute;
  top: calc(100% + 3px);
  line-height: 15px;
  opacity: 0;
  pointer-events: none;
  transition: opacity .15s;
}
.captcha:focus-within small:not(.warning) {
  opacity: 1;
}
@media (max-width: 400px) {
  .captcha { column-gap: 8px; }
  button { gap: 6px; }
}
@media (max-width: 350px) {
  .captcha { grid-template-columns: minmax(0,1fr) 41%; }
  button { display: block; }
  button svg { display: none; }
  small { font-size: 11px; }
}
</style>
