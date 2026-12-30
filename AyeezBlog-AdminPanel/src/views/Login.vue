<template>
  <AuthChallenge v-if="second" admin :setup="setup" @back="back()" @saved="back(true)" @verified="finish" />
  <AuthStage v-else ref="stage" admin title="后台登录" :failure="errorMsg || !!cooldown">
    <fieldset :disabled="loading">
      <form @submit.prevent="handleLogin">
        <AuthField id="admin-user" v-model="loginForm.username" label="用户名" icon="user"
          autocomplete="username" required />
        <AuthField id="admin-password" v-model="loginForm.password" label="密码" icon="lock"
          type="password" :password-limit="72" maxlength="72" autocomplete="current-password" required />
        <AuthCaptcha v-if="!legacy" ref="imageInput" v-model="digits" :challenge="challenge" :busy="fetching"
          :retry="cooldown ? retryLabel : ''" @refresh="refresh()" />
        <AuthField v-if="legacy" id="admin-totp" v-model="loginForm.code" icon="key"
          label="验证器动态码（未启用时留空）"
          maxlength="6" inputmode="numeric" autocomplete="one-time-code" />
        <p v-if="saved" role="status">绑定成功。请重新登录并使用下一组动态码。</p>
        <p v-if="errorMsg" role="alert">{{ errorMsg }}</p>
        <button class="cta" :disabled="!legacy && (!challenge || fetching || !!cooldown)">
          {{ loading ? '登录中...' : '登录' }}
        </button>
      </form>
      <button v-if="!legacy" class="provider" type="button" :disabled="!identity" @click="handleLogin(true)">使用通行密钥</button>
    </fieldset>
    <div v-if="identity" class="alternate"><a :href="identity">使用 XIA 统一登录 ↗</a></div>
  </AuthStage>
</template>

<script setup>
import { passkey } from '../../../AyeezBlog-AuthUI/passkey.js'

import { nextTick, onMounted, onUnmounted, reactive, ref, toRefs } from 'vue'
import { useRouter } from 'vue-router'
import { loginApi } from '@/api/index'
import AuthStage from '../../../AyeezBlog-AuthUI/AuthStage.vue'
import AuthField from '../../../AyeezBlog-AuthUI/AuthField.vue'
import AuthCaptcha from '../../../AyeezBlog-AuthUI/AuthCaptcha.vue'
import { createCaptchaState } from '../../../AyeezBlog-AuthUI/captchaState.mjs'

import AuthChallenge from '../../../AyeezBlog-AuthUI/AuthChallenge.vue'
import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'

const setup = ref(null)
const second = ref(false)
const saved = ref(false)
const stage = ref(null)
const router = useRouter()
const loginForm = reactive({ username: '', password: '', code: '' })
const identity = ref('')
const legacy = ref(false)
const loading = ref(false)
const errorMsg = ref('')
const captcha = reactive(createCaptchaState())
const { challenge, answer: digits, refreshing: fetching, cooldown, retryLabel } = toRefs(captcha)
const imageInput = ref(null)
let timer

function lock(seconds) {
  captcha.lock(seconds)
  errorMsg.value = ''
  clearInterval(timer)
  timer = setInterval(() => {
    if (captcha.tick()) {
      clearInterval(timer)
      refresh()
    }
  }, 1000)
}

const controller = new AbortController()
onUnmounted(() => {
  clearInterval(timer)
  captcha.clear()
  controller.abort()
})
const get = path => fetch('/api/auth/' + path, { cache: 'no-store', signal: controller.signal })

async function refresh(keepError = false) {
  if (second.value || legacy.value || !captcha.beginRefresh()) return
  const id = captcha.refreshId
  if (keepError !== true) errorMsg.value = ''
  let replacement
  try {
    // 只有明确未启用统一认证时才沿用旧版后台。网络异常保留重试入口。
    if (!identity.value) {
      const options = await get('options')
      if (!captcha.isCurrent(id)) return
      if (options.status === 404) {
        legacy.value = true
        return
      }
      if (!options.ok) throw new Error('认证服务不可用，请重试')
      const data = await options.json()
      if (!captcha.isCurrent(id)) return
      if (!data.issuer) throw new Error('无法获取登录配置，请重试')
      identity.value = data.issuer + '/account?admin=1'
    }
    const response = await get('login/captcha')
    const data = await response.json()
    if (!captcha.isCurrent(id)) return
    if (response.status === 429 && data.retryAfter > 0) return lock(Number(data.retryAfter))
    if (!response.ok || !data.id || !data.image) throw new Error(data.message || '图形验证码加载失败，请重试')
    replacement = data
  } catch (error) {
    if (!captcha.isCurrent(id)) return
    if (!errorMsg.value) errorMsg.value = error.message || '图形验证码加载失败，请重试'
  } finally {
    captcha.finishRefresh(replacement, id)
  }
}
onMounted(() => refresh())

function back(afterSetup = false) {
  second.value = false
  setup.value = null
  saved.value = afterSetup
  refresh()
}
function finish(current, recovery) {
  if (recovery) {
    location.assign(new URL('/account?recovered=1', identity.value).href)
    return
  }
  router.push('/')
}

async function handleLogin(key = false) {
  if (loading.value || (key !== true && (fetching.value || cooldown.value))) return
  if (key !== true && !legacy.value && (!challenge.value || digits.value.length !== 4)) {
    errorMsg.value = '请输入 4 位数字图形验证码'
    imageInput.value?.focus()
    return
  }
  loading.value = true
  errorMsg.value = ''
  try {
    saved.value = false
    if (!legacy.value) {
      const result = key === true
        ? await passkey('login', { admin: '1' })
        : await api('login/admin', {
        username: loginForm.username, password: loginForm.password, captchaId: challenge.value.id, captcha: digits.value,
      })
      if (!['mfa', 'enroll'].includes(result.next)) throw Error('未能进入二次验证，请重试')
      setup.value = result.setup || null
      loginForm.password = ''
      captcha.clear()
      second.value = true
      return
    }
    await loginApi({ ...loginForm })
    await stage.value?.celebrate()
    if (!controller.signal.aborted) await router.push('/')
  } catch (error) {
    if (controller.signal.aborted) return
    if (key === true) {
      errorMsg.value = error.message || '通行密钥登录失败，请重试'
      return
    }
    loginForm.code = ''
    if (error.retryAfter > 0) return lock(error.retryAfter)
    errorMsg.value = error.response?.data?.message || error.message || '登录失败，请检查账号、密码和验证码'
    void refresh(true).then(() => {
      if (!loading.value && errorMsg.value && challenge.value) nextTick(() => imageInput.value?.focus())
    })
  } finally {
    loading.value = false
  }
}
</script>
