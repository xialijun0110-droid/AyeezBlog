<script setup>
import { useAuthTranslate } from './useAuthTranslate'
import { computed, nextTick, ref } from 'vue'
import AuthStage from './AuthStage.vue'
import AuthField from './AuthField.vue'
import FactorSetup from './FactorSetup.vue'
import { api } from './authRequest.js'

const t = useAuthTranslate()
const props = defineProps({ showCount: Boolean, appearance: Object, admin: Boolean, setup: Object })
const emit = defineEmits(['back', 'verified', 'saved'])
const stage = ref(null)
const input = ref(null)
const codes = ref([])
const recovery = ref(false)
const busy = ref(false)
const error = ref('')
const code = ref('')
const title = computed(() => codes.value.length ? '保存恢复码' : props.setup ? '绑定验证器'
  : recovery.value ? '恢复码登录' : '验证器动态码')

function toggle() {
  recovery.value = !recovery.value
  error.value = code.value = ''
  nextTick(() => input.value?.focus())
}

async function verify(value) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (props.setup) {
      const result = await api('mfa/enroll', { ticket: props.setup.ticket, code: value })
      codes.value = result.codes
      return
    }
    const result = await api(recovery.value ? 'mfa/recovery' : 'mfa/verify', { code: value })
    if (result.next !== 'ok') throw Error('验证未完成，请重新登录。')
    const current = await api('me')
    if (!current || (props.admin && Number(current.role) !== 1)) throw Error('请返回登录，确认账号及权限。')
    await stage.value?.celebrate()
    if (stage.value) emit('verified', current, recovery.value)
  } catch (e) {
    error.value = e.message
    code.value = ''
    nextTick(() => input.value?.focus())
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthStage :appearance="appearance" ref="stage" :admin="admin || !!setup" :title="t(title)" :failure="error">
    <template v-if="codes.length">
      <p role="status">{{ t('已绑定。请离线保存这 10 个恢复码，换手机时可用。每个仅能使用一次，离开后不再显示。') }}</p>
      <div class="backup"><code v-for="item in codes" :key="item">{{ item }}</code></div>
      <button class="cta" @click="emit('saved')">{{ t('已保存，返回登录') }}</button>
    </template>
    <fieldset v-else :disabled="busy">
      <FactorSetup :show-count="showCount" v-if="setup" :setup="setup" :busy="busy" @confirm="verify" />
      <form v-else @submit.prevent="verify(code)">
        <p v-if="recovery">{{ t('请输入绑定时保存的 16 位恢复码。登录后，请在「登录与安全」中重新绑定验证器。') }}</p>
        <p v-else>{{ t('打开手机验证器，找到 XIA，输入当前显示的 6 位数字。') }}</p>
        <AuthField :show-count="showCount" :key="title" id="auth-code" ref="input" icon="key" :label="recovery ? t('恢复码') : t(title)"
          required v-model.trim="code" :inputmode="recovery ? 'text' : 'numeric'" autocomplete="one-time-code"
          autocapitalize="none" spellcheck="false" :maxlength="recovery ? 16 : 6"
          :pattern="recovery ? '[A-Za-z0-9_\\-]{16}' : '[0-9]{6}'" :hint="recovery ? t('16 位恢复码') : t('6 位动态码')" />
        <details :key="title + '-help'">
          <summary>{{ recovery ? t('找不到恢复码？') : t('在哪里看动态码？') }}</summary>
          <p v-if="recovery">{{ t('找回原验证器，或在仍可登录的设备上进入「账号与安全」生成新恢复码。两者都不可用时，请联系站点管理员核验身份。') }}</p>
          <p v-else>{{ t('打开绑定时用的验证器应用，例如 Google 或 Microsoft Authenticator。数字每 30 秒更新一次，不会通过短信或邮件发送。') }}</p>
        </details>
        <button class="cta">{{ busy ? t('验证中…') : t('完成验证') }}</button>
      </form>
      <p v-if="error" role="alert">{{ t(error) }}</p>
      <div class="links">
        <button v-if="!setup" type="button" @click="toggle">
          {{ recovery ? t('使用动态码') : t('换手机了？使用恢复码') }}
        </button>
        <button type="button" @click="emit('back')">{{ t('返回登录') }}</button>
      </div>
    </fieldset>
  </AuthStage>
</template>

<style scoped>
p { margin:0; font-size:14px; line-height:1.7; color:var(--quiet); }
.links { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; margin-top:10px; }
.links button, summary { background:none; border:none; color:var(--ink); font-size:14px; font-weight:550; padding:12px 0; min-height:44px; cursor:pointer; }
.links button:hover, summary:hover { text-decoration:underline 2px var(--spot); text-underline-offset:5px; }
details { margin-block:-10px; }
p[role="alert"] { margin-top:14px; }
.backup { display:grid; grid-template-columns:repeat(auto-fit,minmax(142px,1fr)); padding:14px 6px; gap:10px; margin:18px 0; border-radius:12px; background:var(--wash); text-align:center; font-size:13px; }
</style>
