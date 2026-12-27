<script setup>
import { useAuthTranslate } from './useAuthTranslate'
import { ref } from 'vue'
import AuthField from './AuthField.vue'

const t = useAuthTranslate()
defineProps({ setup: { type: Object, required: true }, busy: Boolean, showCount: Boolean })
const emit = defineEmits(['confirm'])
const digits = ref('')
function confirm() {
  emit('confirm', digits.value)
  digits.value = ''
}
</script>

<template>
  <form class="factor-setup" @submit.prevent="confirm">
    <div>
      <p><b>1</b> {{ t('在手机验证器中点「＋」，选择扫描二维码。') }}</p>
      <svg :aria-label="t('验证器绑定二维码')" role="img" :viewBox="'0 0 ' + setup.size + ' ' + setup.size"
        shape-rendering="crispEdges">
        <path :d="setup.path" />
      </svg>
      <details>
        <summary>{{ t('正在用手机？手动输入密钥') }}</summary>
        {{ t('在验证器中选择手动添加，类型选「基于时间」。密钥仅供本人使用，请勿分享。') }}
        <code>{{ setup.secret }}</code>
      </details>
    </div>
    <p><b>2</b> {{ t('请输入 XIA 下的 6 位动态码，5 分钟内完成绑定。') }}</p>
    <small v-if="showCount" class="count">{{ digits.length }} / 6</small>
    <AuthField id="setup-digits" :label="t('新验证器动态码')" icon="key" v-model.trim="digits"
      inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6}" maxlength="6" />
    <button class="cta" :disabled="busy">{{ busy ? t('验证中…') : t('确认绑定') }}</button>
  </form>
</template>

<style scoped>
.count { justify-self: end; margin-bottom: -10px; font-variant-numeric: tabular-nums; }
.factor-setup { display: grid; gap: 16px; grid-template-columns: minmax(0,1fr); font-size: 14px; line-height: 1.6; }
p { margin: 0; }
b { display:inline-grid; place-items:center; width:21px; height:21px; border-radius:50%; background:var(--spot); color:#191918; }
.factor-setup :deep(.glyph) { width:19px; height:19px; fill:none; stroke:currentColor; stroke-width:1.65; }
.factor-setup svg[role="img"] { width: min(100%, 196px); height: auto; display: block; background:white; stroke:none; fill:black; margin:14px auto 4px; border-radius:8px; }
summary { cursor:pointer; padding:10px 0; text-align:center; font-weight:600; }
code { display:block; padding:10px; background:var(--wash); margin-top:8px; user-select:all; overflow-wrap:anywhere; }
.cta { min-height:48px; color:#191918; background:var(--spot); border:0; border-radius:12px; cursor:pointer; font-weight:650; }
</style>
