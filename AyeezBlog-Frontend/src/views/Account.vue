<script setup>
import { t } from '../i18n/index.js'
import './accountGlass.css'
import { site } from '../studio'
import { isResumeReturn } from '../resume/navigation'
import { mountGalaxy } from '../../../AyeezBlog-AuthUI/galaxy.js'
import { createAccountGalaxy } from './accountGalaxy'
import { passkey } from '../../../AyeezBlog-AuthUI/passkey.js'
import { member, latestEvent, clearMember, loadAuthOptions, loadAccountSession } from '../center/member'
import { deviceLabel, eventLabel, eventTime, methodLabel } from '../center/accountEvents'
import PageBack from '@/components/PageBack.vue'
import CountedInput from '../center/CountedInput.vue'
import MemberCenter from '../center/MemberCenter.vue'
import { computed, onMounted, onUnmounted, reactive, ref, toRefs, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getLenis } from '@/plugins/smoothScroll'
import AuthStage from '../../../AyeezBlog-AuthUI/AuthStage.vue'
import AuthField from '../../../AyeezBlog-AuthUI/AuthField.vue'
import AuthCaptcha from '../../../AyeezBlog-AuthUI/AuthCaptcha.vue'
import { createCaptchaState } from '../../../AyeezBlog-AuthUI/captchaState.mjs'

import AuthChallenge from '../../../AyeezBlog-AuthUI/AuthChallenge.vue'
import FactorSetup from '../../../AyeezBlog-AuthUI/FactorSetup.vue'
import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'
import { notifySessionChange } from '../../../AyeezBlog-AuthUI/sessionActivity.js'

const sky = ref(null)
let galaxy
onMounted(() => { galaxy = mountGalaxy(sky.value, createAccountGalaxy, () => quietSky.value) })
onUnmounted(() => galaxy?.destroy())
const appearance = computed(() => ({
  name: site.displayName.replace(' · ', ' '),
  logo: site.logo || '/mark.svg',
  tagline: t('记录思考，分享创造。'),
  celebrate: () => galaxy?.celebrate(),
}))
const stage = ref(null)
const router = useRouter()
const route = useRoute()
const query = route.query
const options = ref(null),
  profile = ref(null),
  setup = ref(null),
  codes = ref([])
const quietSky = computed(() => !!profile.value || (query.step === 'ok' && !options.value))
const pendingProvider = ref('')
const submitting = ref(false)
const busy = computed(() => submitting.value || !!pendingProvider.value)
const connectingSeconds = ref(0)
const loadingText = computed(() => connectingSeconds.value >= 4
  ? t('正在连接账号服务，首次加载可能稍慢…', 'Connecting to the sign-in service. The first visit may take a little longer…')
  : t('正在连接认证服务…'))
const message = ref(''),
  error = ref(''),
  countdown = ref(0)
const form = reactive({ email: '', username: '', password: '', code: '', totp: '', ticket: '' })
const mode = ref('password'),
  section = ref('')
const names = {
  password: '密码登录',
  email: '邮箱登录',
  register: '注册账号',
  reset: '重置密码',
}
const eventPreview = 4
const expandedEvents = ref(false)
watch(() => [route.query.tab, profile.value?.id], () => { expandedEvents.value = false })
const provider = { github: 'GitHub', google: 'Google' }
const useEmail = computed(() => options.value?.email && ['email', 'register', 'reset'].includes(mode.value))
const signup = computed(() => mode.value === 'register')
const imageMode = computed(() => !profile.value && ['register', 'email', 'password'].includes(mode.value))
const showImage = computed(() => imageMode.value && !(useEmail.value && form.ticket))
const captcha = reactive(createCaptchaState())
const { challenge, refreshing, answer, cooldown, retryLabel } = toRefs(captcha)
const captchaUnavailable = computed(() => showImage.value && (!challenge.value || refreshing.value || !!cooldown.value))
const target = sessionStorage.getItem('xia-return')
const captchaInput = ref(null)
const pending = typeof query.continue === 'string' ? query.continue : query.step ? target : ''
const connecting = pending?.startsWith('/oauth2/authorize?')
const workspace = connecting && new URLSearchParams(pending.split('?')[1]).get('scope')?.split(' ').includes('mcp:access')
const adminLogin = query.admin === '1' || workspace || (query.step && target === 'admin')
const adminHref = computed(() => {
  if (Number(profile.value?.role) !== 1) return ''
  return import.meta.env.DEV
    ? `${location.protocol}//${location.hostname}:${import.meta.env.VITE_ADMIN_PORT || '45174'}/admin/`
    : '/admin/'
})

// 本站只记录用户名。密码仅通过浏览器凭据管理器保存，二次验证完成前不提交保存请求。
const rememberKey = adminLogin ? 'xia-admin-username' : 'xia-username'
const remember = ref(true)
let pendingLogin, expiry
let restoreVersion = 0
let filledUsername = ''
function cancelRestore() {
  restoreVersion++
  filledUsername = ''
}
async function restoreLogin() {
  if (!remember.value) return
  const version = ++restoreVersion
  let username
  try {
    username = localStorage.getItem(rememberKey)
  } catch {
    remember.value = false
    return
  }
  if (!username || (form.username && form.username !== username)) return
  form.username = username
  if (!window.isSecureContext || !window.PasswordCredential || !navigator.credentials?.get) return
  // 只请求浏览器允许自动填充的同源凭据，不弹窗、不自动提交。
  try {
    const saved = await navigator.credentials.get({ password: true, mediation: 'silent' })
    if (version !== restoreVersion || !remember.value || mode.value !== 'password' || profile.value ||
        form.username !== username || form.password || saved?.type !== 'password' || saved.id !== username) return
    form.password = saved.password
    filledUsername = username
  } catch {
    // 浏览器拒绝静默读取时保留原生密码管理器的自动填充入口。
  }
}
function clearAutoFill() {
  if (filledUsername) form.password = ''
  cancelRestore()
}
function forgetLogin() {
  if (!remember.value) {
    clearAutoFill()
    try {
      localStorage.removeItem(rememberKey)
    } catch {
      error.value = '浏览器限制了本地存储，请在浏览器设置中清除本站数据。'
    }
  }
}
function discardLogin() {
  clearTimeout(expiry)
  pendingLogin = null
}
let disposed = false
onUnmounted(() => { disposed = true; cancelRestore(); discardLogin() })
function prepareLogin() {
  let credential
  if (window.isSecureContext && window.PasswordCredential && navigator.credentials?.store) {
    try {
      credential = new PasswordCredential({ id: form.username, password: form.password })
    } catch {
      // 不支持主动保存的浏览器仍可识别标准的自动填充字段。
    }
  }
  pendingLogin = { username: form.username, credential }
  expiry = setTimeout(discardLogin, 5 * 60 * 1000)
}
async function rememberLogin(current) {
  if (!pendingLogin) return
  const { username, credential } = pendingLogin
  discardLogin()
  if (username !== current.username || (adminLogin && Number(current.role) !== 1)) return
  try {
    localStorage.setItem(rememberKey, username)
    if (credential) await navigator.credentials.store(credential)
  } catch {
    // 用户可拒绝密码管理器，已建立的登录会话仍然有效。
    message.value = '未能保存登录信息，请检查浏览器的密码管理设置。'
  }
}

// 保留服务端原始错误供验证码聚焦逻辑使用，只有展示层随语言变化。
const displayError = computed(() => {
  const remaining = error.value?.match(/^图形验证码错误，还可尝试 (\d+) 次$/)
  return remaining
    ? t(error.value, 'Incorrect CAPTCHA. Attempts left: ' + remaining[1])
    : t(error.value)
})
function blocked(e) {
  if (!e.retryAfter) return false
  captcha.lock(e.retryAfter)
  error.value = ''
  return true
}
async function refreshImage(manual = false) {
  if (!showImage.value || (manual && busy.value) || !captcha.beginRefresh({ keepImage: manual })) return
  const id = captcha.refreshId
  let replacement
  try {
    const next = await api(signup.value ? 'captcha' : 'login/captcha')
    if (!captcha.isCurrent(id) || !showImage.value) return
    if (!next?.id || !next.image) throw new Error('图形验证码加载失败，请重试')
    // 新图解码完成后再一起替换图片和验证 ID，避免换图时闪白。
    const image = new Image()
    image.src = next.image
    await image.decode().catch(() => { throw new Error('图形验证码加载失败，请重试') })
    if (!captcha.isCurrent(id) || !showImage.value) return
    replacement = next
    if (manual && !busy.value) error.value = message.value = ''
  } catch (e) {
    if (!captcha.isCurrent(id) || !showImage.value) return
    replacement = null
    // 自动换图与第三方登录独立进行，不能覆盖先到的授权提示。
    if (!manual && error.value) {
      if (e.retryAfter) captcha.lock(e.retryAfter)
    } else if (!blocked(e)) error.value = e.message || '图形验证码加载失败，请重试'
  } finally {
    captcha.finishRefresh(replacement, id)
  }
}
function verification() {
  return { captchaId: challenge.value?.id, captcha: answer.value }
}
const timer = setInterval(() => {
  if (!options.value && busy.value) connectingSeconds.value++
  if (countdown.value) countdown.value--
  if (!busy.value && captcha.tick() && showImage.value) refreshImage()
}, 1000)
onUnmounted(() => {
  clearInterval(timer)
  captcha.clear()
})
// 跳转授权后页面可能进入浏览器的往返缓存，后退时恢复登录入口。
function restoreProvider(event) {
  if (event.persisted) pendingProvider.value = ''
}
onMounted(() => window.addEventListener('pageshow', restoreProvider))
onUnmounted(() => window.removeEventListener('pageshow', restoreProvider))
async function run(task, { independentLogin = false, providerName = '' } = {}) {
  // 换图期间禁止用旧验证码提交，独立的登录方式仍可使用。
  if (busy.value || (refreshing.value && !independentLogin)) return
  if (providerName) pendingProvider.value = providerName
  else submitting.value = true
  error.value = message.value = ''
  try {
    await task()
  } catch (e) {
    pendingProvider.value = ''
    if (!options.value) {
      error.value = (e.status && e.message) || '认证服务暂不可用，请稍后再试'
      return
    }
    // 设备验证或第三方授权失败时，保留密码表单中已填写的验证码。
    const networkFailure = providerName && (e instanceof TypeError || [502, 503, 504].includes(e.status))
    if (independentLogin) {
      error.value = networkFailure ? providerFailure('network') : e.message
      return
    }
    if (options.value && imageMode.value && blocked(e)) return
    error.value = networkFailure ? providerFailure('network') : e.message
    if (imageMode.value && options.value) {
      if (useEmail.value && form.ticket) {
        form.ticket = form.code = ''
      }
      // 登录请求已经结束，换图时只禁用依赖验证码的操作。
      void refreshImage().then(() => {
        if (!busy.value && challenge.value && error.value.includes('图形验证码')) {
          requestAnimationFrame(() => captchaInput.value?.focus())
        }
      })
    }
  } finally {
    // location.assign 返回时浏览器可能还未离页，授权按钮需继续防重复点击。
    submitting.value = false
  }
}
function clear() {
  cancelRestore()
  Object.assign(form, { ticket: '', code: '', password: '', totp: '' })
  setup.value = null
  section.value = ''
}
async function choose(value) {
  if (refreshing.value && value !== 'mfa') return
  if (value !== 'mfa') discardLogin()
  if (mode.value === 'password' && value !== 'mfa') form.username = ''
  clear()
  if (value === 'password' && route.query.step) {
    const nextQuery = { ...route.query }
    delete nextQuery.step
    if (adminLogin && !workspace) nextQuery.admin = '1'
    if (connecting) nextQuery.continue = pending
    router.replace({ query: nextQuery })
  }
  if (signup.value || value === 'register') {
    form.username = form.email = ''
    const nextQuery = { ...route.query }
    if (value === 'register') nextQuery.register = '1'
    else delete nextQuery.register
    router.replace({ query: nextQuery })
    // 同一路径切换登录和注册时，路由保留滚动位置，需让标题重新露出导航下方。
    const scroll = getLenis()
    if (scroll) scroll.scrollTo(0, { immediate: true })
    else window.scrollTo(0, 0)
  }
  message.value = error.value = ''
  // 往返二次验证时作废未完成的换图，但保留登录验证码已有的冷却时间。
  if (value === 'mfa' || mode.value === 'mfa' || mode.value === 'enroll') captcha.clear()
  else captcha.reset()
  mode.value = value
  if (value === 'password') void restoreLogin()
  if (showImage.value) {
    if (busy.value) await refreshImage()
    else await run(refreshImage)
  }
}
function resume() {
  const next = sessionStorage.getItem('xia-return')
  sessionStorage.removeItem('xia-return')
  if (isResumeReturn(next)) return router.replace(next)
  if (next?.startsWith('/oauth2/authorize?')) return location.replace(next)
  if (next === 'admin') {
    if (!adminHref.value) error.value = '当前账号没有管理权限'
    else location.replace(adminHref.value)
  }
}
function providerFailure(reason) {
  switch (reason) {
    case 'github-unlinked': return '此 GitHub 账号尚未绑定。请用原账号登录，在「登录与安全」的「登录方式」中绑定 GitHub。'
    case 'unlinked': return '此第三方账号尚未绑定。请先登录原账号，再到「登录方式」中绑定。'
    case 'cancelled': return '已取消第三方授权，可重新授权或使用密码登录。'
    case 'network': return '暂时无法连接授权服务，请检查网络后重试。'
    default: return '第三方授权未完成，请重新授权或使用密码登录。'
  }
}
function connect() {
  return run(async () => {
    connectingSeconds.value = 0
    // 与导航共用登录配置，同时复核当前身份。二次验证回调尚无正式会话。
    const [config, current] = await Promise.all([
      loadAuthOptions(),
      query.step === 'mfa' ? null : loadAccountSession(),
    ])
    if (disposed) return
    options.value = config
    if (query.admin === '1') sessionStorage.setItem('xia-return', 'admin')
    else if (isResumeReturn(query.continue) || (typeof query.continue === 'string' && query.continue.startsWith('/oauth2/authorize?')))
      sessionStorage.setItem('xia-return', query.continue)
    else if (!query.step && target) sessionStorage.removeItem('xia-return')
    if (query.step === 'mfa') return choose('mfa')
    if (query.step === 'failed') error.value = providerFailure(query.reason)
    mode.value =
      options.value.email && localStorage.getItem('xia-method') !== 'password' ? 'email' : 'password'
    if (!current || (member.value && current.id !== member.value.id)) clearMember()
    profile.value = current
    // 第三方登录由后端回调建立会话，没有前端登录请求的成功响应。
    if (current && query.step === 'ok') notifySessionChange()
    if (!profile.value && query.step === 'ok') error.value = '登录未生效，请检查浏览器是否允许本站 Cookie。'
    if (profile.value && query.recovered === '1') {
      message.value = '已使用恢复码，请尽快重新绑定验证器。'
      router.replace({ path: '/account' })
    } else if (profile.value && !error.value) resume()
    else if (!profile.value && options.value.registration && query.register === '1' && !adminLogin) {
      mode.value = 'register'
    }
    if (!profile.value && mode.value === 'password') void restoreLogin()
    // 登录图加载期间也允许直接发起通行密钥和 GitHub 登录。
    if (signup.value) await refreshImage()
    else if (showImage.value) refreshImage()
  })
}
onMounted(connect)
function send() {
  return run(async () => {
    if (imageMode.value && form.ticket) {
      form.ticket = form.code = ''
      await refreshImage()
      return
    }
    if (showImage.value && !captchaInput.value?.reportValidity()) return
    const purpose = profile.value ? 'bind' : mode.value === 'email' ? 'login' : mode.value
    form.ticket = (await api('email/send', { email: form.email, purpose, ...verification() })).ticket
    captcha.clear()
    countdown.value = 60
    message.value = '验证码已发送，5 分钟内有效。'
  })
}
function submit(key = false) {
  run(async () => {
    const paths = {
      email: 'login/email',
      password: 'login/password',
      register: 'register',
      reset: 'password/reset',
    }
    const payload = mode.value === 'email'
      ? { email: form.email, code: form.code, ticket: form.ticket }
      : { ...form, ...(showImage.value ? verification() : {}) }
    const result = key === true
      ? await passkey('login', { admin: adminLogin ? '1' : '0' })
      : await api(paths[mode.value], payload)
    if (mode.value === 'reset') {
      await choose('password')
      message.value = '密码已修改，请重新登录。'
      return
    }
    if (['email', 'password'].includes(mode.value)) localStorage.setItem('xia-method', mode.value)
    if (mode.value === 'password' && key !== true && remember.value && result.next !== 'enroll') prepareLogin()
    if (result.next === 'mfa') return choose('mfa')
    if (result.next === 'enroll') {
      clear()
      captcha.clear()
      setup.value = result.setup
      mode.value = 'enroll'
      return
    }
    clear()
    const current = await api('me').catch(e => { discardLogin(); throw e })
    if (!current) {
      discardLogin()
      throw Error('登录未生效，请检查浏览器是否允许本站 Cookie。')
    }
    await rememberLogin(current)
    if (!stage.value) return
    // 会话已生效，成功动效不阻塞跳转。
    if (!adminLogin || Number(current.role) === 1) void stage.value.celebrate()
    profile.value = current
    resume()
  }, { independentLogin: key === true })
}
async function verified(current, recovery) {
  await rememberLogin(current)
  if (disposed) return
  clear()
  mode.value = 'password'
  profile.value = current
  if (recovery) {
    message.value = '已使用恢复码，请尽快重新绑定验证器。'
    sessionStorage.removeItem('xia-return')
    router.replace({ path: '/account' })
  } else {
    if (route.query.step && !sessionStorage.getItem('xia-return')) router.replace({ path: '/account' })
    resume()
  }
}
async function saved() {
  await choose('password')
  message.value = '绑定成功。请重新登录并使用下一组动态码。'
}
function directProviderLogin(name) {
  return name === 'github' && !signup.value && !profile.value
}
function social(name) {
  const independentLogin = directProviderLogin(name)
  if (!independentLogin && showImage.value && !captchaInput.value?.reportValidity()) return
  run(async () => {
    const intent = profile.value ? 'bind' : signup.value ? 'register' : 'login'
    const link = await api('provider/' + name, independentLogin ? { intent } : { intent, ...verification() })
    if (!link?.url) throw new Error('未能获取授权地址，请重试')
    location.assign(link.url)
  }, { independentLogin, providerName: name })
}
function logout(all = false) {
  run(async () => {
    await api(all ? 'logout-all' : 'logout', {})
    sessionStorage.removeItem('xia-return')
    location.replace('/account')
  })
}
// 账号信息和安全日志来自不同接口。仅在安全页收到新事件或重新进入时补读。
watch([
  () => route.hash === '#grants' || route.query.tab === 'security',
  latestEvent,
], async ([active], _, onCleanup) => {
  const current = profile.value
  if (!active || !current || current.id !== member.value?.id || busy.value) return
  let stale = false
  onCleanup(() => { stale = true })
  try {
    const next = await api('me')
    if (!stale && current === profile.value && next?.id === current.id && !busy.value) profile.value = next
  } catch (e) {
    if (!stale && current === profile.value) error.value = e.message
  }
})
function security(action, params = {}) {
  run(async () => {
    if (
      ['disable', 'unbind', 'regenerate', 'device', 'grant', 'enable', 'password', 'bind'].includes(action) &&
      !window.confirm(t('确认本次安全变更？关联的会话或旧凭据可能立即失效。'))
    )
      return
    const res = await api('security/' + action, params)
    if (action === 'setup') {
      clear()
      setup.value = res
      return
    }
    clear()
    if (res.codes) codes.value = res.codes
    // 启用验证器会撤销会话，不能让后续的登录跳转遮住一次性恢复码。
    profile.value = action === 'enable' ? null : await api('me')
    if (!profile.value) clearMember()
    if (!profile.value && !codes.value.length) await choose('password')
    message.value = profile.value ? '设置已更新。' : '安全设置已更新，请重新登录。'
  })
}
function closeCodes() {
  codes.value = []
  if (!profile.value) {
    mode.value = 'password'
    choose('password')
  }
}
function edit(key) {
  const prev = section.value
  clear()
  section.value = prev === key ? '' : key
}
</script>

<template>
  <canvas ref="sky" class="account-sky" :class="{ quiet: quietSky }" aria-hidden="true" />
  <!-- 验证器及一次性恢复码只保留表单内的返回或确认操作。 -->
  <div v-if="!codes.length && (profile || !['mfa', 'enroll'].includes(mode))" class="account-back page-width" data-no-trail>
    <PageBack :disabled="busy" />
  </div>
  <AuthChallenge show-count v-if="!profile && !codes.length && (mode === 'mfa' || mode === 'enroll')" :admin="!!adminLogin"
    :appearance="appearance" :setup="setup" @back="choose('password')" @verified="verified" @saved="saved" />
  <AuthStage v-else-if="options && !profile && !codes.length" ref="stage" :admin="!!adminLogin" :signup="signup"
    :failure="error || !!cooldown" :appearance="appearance"
    :subtitle="!adminLogin && !connecting && !signup && mode !== 'reset' ? $t('登录你的 ' + appearance.name + ' 账号', 'Sign in to your ' + appearance.name + ' account') : ''"
    :title="mode === 'reset' || signup ? $t(names[mode]) : connecting ? $t('授权登录') : adminLogin ? $t('后台登录') : $t('欢迎回来')">
    <p v-if="message" role="status">{{ $t(message) }}</p>
    <p v-if="workspace">{{ $t('请使用管理员账号登录，再确认 XIA-MCP 的访问权限。') }}</p>
    <p v-else-if="adminLogin">{{ $t('请使用管理员账号登录。') }}</p>
    <p v-else-if="connecting">{{ $t('登录后请核对应用名称和授权范围。') }}</p>
    <fieldset :disabled="busy">
      <div v-if="options.email && !signup && mode !== 'reset'" class="row tabs" role="group" :aria-label="$t('登录方式')">
        <button v-for="key in ['email', 'password']" :key="key" :aria-pressed="mode === key" @click="choose(key)">
          {{ $t(names[key]) }}
        </button>
      </div>
      <form :key="mode" @submit.prevent="submit" :autocomplete="mode === 'password' && remember ? 'on' : 'off'">
        <AuthField show-count v-if="mode === 'password' || signup" id="auth-username" icon="user" :label="$t('用户名')"
          v-model.trim="form.username" @input="clearAutoFill" required name="username" :autocomplete="signup ? 'off' : 'username'" autocapitalize="none" spellcheck="false"
          :maxlength="signup ? 40 : 50" :pattern="signup ? '[a-zA-Z0-9_\\-]{3,40}' : undefined"
          :hint="signup ? $t('3 至 40 位字母、数字、横线或下划线') : ''" />
        <AuthField show-count v-if="useEmail" id="auth-email" :label="$t('邮箱')" icon="mail" type="email" required
          v-model.trim="form.email" maxlength="254" autocomplete="email" hint="you@example.com" />
        <AuthField :password-limit="72" v-if="mode !== 'email'" id="auth-password" name="password" icon="lock" :label="$t('密码')"
          required v-model="form.password" @input="cancelRestore" type="password" maxlength="72"
          :minlength="mode === 'password' ? undefined : 12"
          :autocomplete="mode === 'password' ? 'current-password' : 'new-password'"
          :hint="mode === 'password' ? '' : $t('至少 12 位')" />
        <AuthCaptcha show-count v-if="showImage" ref="captchaInput" v-model="answer" :busy="busy || refreshing"
          :refreshing="refreshing" :challenge="challenge" :retry="cooldown ? retryLabel : ''" @refresh="refreshImage(true)" />
        <div v-if="mode === 'password'" class="login-preferences">
          <label :title="$t('本站仅记住用户名，密码由浏览器的密码管理器保存和填充')">
            <input type="checkbox" v-model="remember" @change="forgetLogin" />
            {{ $t('记住账号密码') }}
          </label>
          <button v-if="options.email" type="button" class="link" @click="choose('reset')">{{ $t('忘记密码') }}</button>
        </div>
        <div v-if="useEmail" class="code-row">
          <AuthField show-count id="auth-code" icon="key" :label="$t('邮箱验证码')"
            required v-model.trim="form.code" inputmode="numeric"
            autocomplete="one-time-code" maxlength="6"
            :hint="$t('6 位验证码')" />
          <button type="button"
            :disabled="!form.email || !!countdown || captchaUnavailable" @click="send">
            {{ countdown ? countdown + ' s' : form.ticket && imageMode ? $t('重新验证') : $t('获取验证码') }}
          </button>
        </div>
        <AuthField show-count v-if="mode === 'reset'" id="auth-totp" :label="$t('验证器动态码（已开启时必填）')" icon="key"
          v-model="form.totp" maxlength="6" inputmode="numeric" />
        <p v-if="error" role="alert">{{ displayError }}</p>
        <button class="cta" :aria-busy="submitting" :disabled="(useEmail && !form.ticket) || captchaUnavailable">
          <span v-if="submitting" class="motion-busy" aria-hidden="true"></span>
          {{ submitting ? $t('请稍候…') : signup || mode === 'reset' ? $t(names[mode]) : $t('登录') }}
        </button>
      </form>
      <div v-if="mode !== 'reset' && !form.ticket" class="login-methods">
        <button v-if="!signup" class="provider" type="button" @click="submit(true)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 13a6 6 0 1 1 3 3l-2 2H8v3H3v-4l7-7M17 7h.1" />
          </svg>
          {{ $t('使用通行密钥') }}
        </button>
        <button v-for="name in options.providers" :key="name" type="button" class="provider" :aria-busy="pendingProvider === name"
          :disabled="!directProviderLogin(name) && captchaUnavailable" @click="social(name)">
          <span v-if="pendingProvider === name" class="motion-busy" aria-hidden="true"></span>
          <i v-else :class="name" aria-hidden="true"></i>{{ $t(provider[name] + (signup ? ' 注册' : ' 登录'), provider[name] + (signup ? ' sign-up' : ' sign-in')) }}
        </button>
      </div>
      <div v-if="signup || mode === 'reset'" class="alternate">
        <button type="button" @click="choose('password')">{{ $t('返回登录 ↗') }}</button>
      </div>
      <div v-else-if="options.registration && !adminLogin" class="alternate">
        {{ $t('还没有账号？') }} <button type="button" @click="choose('register')">{{ $t('注册账号') }}</button>
      </div>
    </fieldset>
  </AuthStage>
  <MemberCenter v-else :profile="profile" :admin-href="adminHref" :recovery="!!codes.length" :attention="!!message || !!error">
  <template v-if="query.step === 'ok' && !error" #loading>
    <div class="member-loading" role="status">{{ options ? $t('正在加载…') : loadingText }}</div>
  </template>
  <section class="identity" :class="{ wide: profile && !codes.length }">
    <p v-if="message" role="status">{{ $t(message) }}</p>
    <p v-if="error && (profile || !options)" role="alert">{{ displayError }}</p>
    <article v-if="codes.length">
      <h1>{{ $t('保存恢复码') }}</h1>
      <p>{{ $t('只显示一次，每个恢复码只能用一次。请离线保存，不要分享。') }}</p>
      <div class="codes">
        <code v-for="c in codes" :key="c">{{ c }}</code>
      </div>
      <button class="primary" @click="closeCodes">{{ $t('我已安全保存') }}</button>
    </article>
    <article v-else-if="!options">
      <button v-if="error" type="button" class="primary" :disabled="busy" @click="connect">{{ $t('重试') }}</button>
      <div v-else class="member-loading" role="status">{{ loadingText }}</div>
    </article>
    <template v-else>
      <fieldset :disabled="busy">
        <article>
          <h2>{{ $t('登录方式') }}</h2>
          <div class="settings-group">
            <p>{{ $t('修改安全设置需要在最近 5 分钟内登录。更换身份凭据后，请重新登录。') }}</p>
            <div class="line" v-for="name in options.providers" :key="name">
              <strong class="provider-title"><i :class="name" aria-hidden="true"></i>{{ provider[name] }}</strong>
              <button v-if="profile.identities.includes(name)" @click="security('unbind', { provider: name })">
                {{ $t('解除绑定') }}
              </button>
              <button v-else @click="social(name)">{{ $t('绑定账号 ↗') }}</button>
            </div>
            <div class="line">
              <strong>{{ $t('账号凭据') }}</strong>
              <div class="row">
                <button @click="edit('password')">{{ $t('设置密码') }}</button>
                <button v-if="options.email" @click="edit('bind')">{{ $t('绑定邮箱') }}</button>
              </div>
            </div>
            <form
              v-if="section === 'password'"
              @submit.prevent="security('password', { password: form.password })"
            >
              <CountedInput v-model="form.password" :label="$t('新密码')" type="password" autocomplete="new-password"
                minlength="12" :limit="72" byte-limit required />
              <button>{{ $t('保存密码') }}</button>
            </form>
            <form
              v-if="section === 'bind'"
              @submit.prevent="security('bind', { email: form.email, ticket: form.ticket, code: form.code })"
            >
              <CountedInput v-model="form.email" :label="$t('新邮箱')" type="email" :limit="254" required />
              <div class="row">
                <CountedInput v-model="form.code" :label="$t('邮箱验证码')" :limit="6" inputmode="numeric"
                  autocomplete="one-time-code" pattern="[0-9]{6}" required />
                <button type="button" :disabled="!!countdown" @click="send">
                  {{ countdown || $t('获取验证码') }}</button><button>{{ $t('绑定') }}</button>
              </div>
            </form>
          </div>
        </article>
        <article>
          <h2>{{ $t('二次验证') }}</h2>
          <div class="settings-group">
            <div class="line" v-if="!setup">
              <strong>{{ $t('验证器 ·') }} {{ profile.mfa ? $t('已开启') : $t('未绑定') }}</strong>
              <button @click="security('setup')">{{ profile.mfa ? $t('重新绑定') : $t('启用验证器') }}</button>
            </div>
            <p v-if="!profile.mfa && !setup">{{ $t('可选。开启后，每次登录都需要手机验证器的 6 位动态码。') }}</p>
            <FactorSetup v-if="setup" show-count :key="setup.ticket" :setup="setup" :busy="busy"
              @confirm="code => security('enable', { ticket: setup.ticket, code })" />
            <button v-if="setup" @click="clear()">{{ $t('取消绑定') }}</button>
            <p v-if="profile.mfa && !profile.codes" role="status">{{ $t('暂无可用恢复码。建议现在生成并离线保存，以便更换手机时登录。') }}</p>
            <template v-if="profile.mfa && !setup">
              <div class="line">
                <span>{{ $t('剩余 ' + profile.codes + ' 个恢复码', 'Recovery codes left: ' + profile.codes) }}</span
                ><button @click="security('regenerate')">{{ $t('生成新恢复码') }}</button>
              </div>
              <form class="row" v-if="Number(profile.role) !== 1"
                @submit.prevent="security('disable', { code: form.totp })">
                <CountedInput v-model="form.totp" :label="$t('当前动态码')" :aria-label="$t('关闭验证器动态码')"
                  :limit="6" inputmode="numeric" pattern="[0-9]{6}" required />
                <button>{{ $t('关闭验证器') }}</button>
              </form>
            </template>
          </div>
        </article>
        <article>
          <div class="row">
            <h2>{{ $t('登录设备') }}</h2>
            <button @click="logout(true)">{{ $t('全部退出') }}</button>
          </div>
          <div class="settings-group device-list">
            <p v-if="!profile.sessions.length">{{ $t('暂无登录设备') }}</p>
            <div class="line" v-for="s in profile.sessions" :key="s.device">
              <span class="item-symbol" :data-kind="/Mobile|Android|iPhone|iPad/i.test(s.agent) ? 'mobile' : 'desktop'" aria-hidden="true"></span>
              <div>
                <strong :title="s.agent">{{ deviceLabel(s.agent) }}</strong>
                <small>{{ methodLabel(s.method) }} {{ $t('· 最近活跃') }} {{ new Date(s.seen * 1000).toLocaleString($locale, { hour12: false }) }}</small>
              </div>
              <span v-if="Number(s.here)" class="current-device">{{ $t('本机') }}</span>
              <button v-else @click="security('device', { device: s.device })">{{ $t('下线') }}</button>
            </div>
          </div>
        </article>
        <article>
          <h2 id="grants">{{ $t('已授权应用') }}</h2>
          <div class="settings-group device-list">
            <p v-if="profile.grants.length">{{ $t('撤销后应用将无法继续访问，重新登录时需要再次授权。') }}</p>
            <div v-else class="grant-empty">
              <span class="item-symbol" data-kind="grant" aria-hidden="true"></span>
              {{ $t('暂无授权') }}
            </div>
            <div class="line" v-for="g in profile.grants" :key="g.id">
              <span class="item-symbol" data-kind="grant" aria-hidden="true"></span>
              <div>
                <strong>{{ g.client_name }}</strong>
                <small>{{ g.authorities }}</small>
              </div>
              <button @click="security('grant', { client: g.id })">{{ $t('撤销授权') }}</button>
            </div>
          </div>
        </article>
        <article v-if="profile.events.length">
          <div class="row">
            <h2>{{ $t('近期活动') }}</h2>
            <button v-if="profile.events.length > eventPreview" aria-controls="account-events"
              :aria-expanded="expandedEvents" @click="expandedEvents = !expandedEvents">
              {{ expandedEvents ? $t('收起') : $t('查看全部（' + profile.events.length + '）', 'View all (' + profile.events.length + ')') }}
            </button>
          </div>
          <div class="settings-group event-list" id="account-events">
            <div class="line" v-for="(e, index) in expandedEvents ? profile.events : profile.events.slice(0, eventPreview)" :key="index">
              <span class="item-symbol" :data-kind="e.action.endsWith(':failed') ? 'failed' : e.action.startsWith('login:') ? 'login' : 'event'" aria-hidden="true"></span>
              <div>
                <strong :title="e.action">{{ eventLabel(e.action) }}</strong>
                <small v-if="e.source">{{ $t('来源 IP ·') }} {{ e.source }}</small>
              </div>
              <time>{{ eventTime(e.created) }}</time>
            </div>
          </div>
        </article>
      </fieldset>
      <div class="line account-summary">
        <div>
          <strong>{{ member?.nickname || profile.username }}</strong> <span>@{{ profile.username }}</span>
          <small>{{ $t('账号 #') }}{{ profile.id }} · {{ profile.email || $t('尚未绑定邮箱') }} ·
            {{ [$t('读者'), $t('管理员'), $t('编辑', 'Editor')][profile.role] }}</small>
        </div>
        <button @click="logout()">{{ $t('退出登录') }}</button>
      </div>
    </template>
    <router-link class="privacy" to="/privacy">{{ $t('隐私政策 ↗') }}</router-link>
  </section>
  </MemberCenter>
</template>

<style scoped>
.account-glass:lang(en) .captcha { margin-bottom: 24px; }
.account-glass:lang(en) .captcha:has(+ .login-preferences) { margin-bottom: 26px; }
.identity:lang(en) button { white-space: normal; }
.account-back { padding-top: clamp(8px, 2vh, 24px); }
.account-back + :deep(.member-space) { margin-top: 10px; }
@media (max-width: 740px) {
  /* 手机端的设置子页已有返回个人中心的入口。 */
  .account-back:has(~ .member-space:not(.show-menu)) { display: none; }
}
.identity {
  --field-line: var(--rule);
  width: min(440px, 94%);
  margin: clamp(20px, 6vh, 76px) auto 32px;
  color: var(--ink);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.wide {
  width: min(720px, 94%);
}
article {
  border: 1px solid var(--rule);
  background: var(--base);
  border-radius: 18px;
  padding: clamp(18px, 4vw, 34px);
  margin: 18px 0;
}
fieldset {
  padding: 0;
  border: 0;
  min-width: 0;
  margin: 0;
}
h1 {
  font-size: 29px;
  letter-spacing: -1px;
  margin: 0;
}
h2 {
  font-size: 18px;
  margin: 20px 0 10px;
}
p,
small,
a {
  color: var(--quiet);
  display: block;
  margin: 10px 0;
  line-height: 1.7;
}
p[role='alert'] {
  color: var(--danger);
}
.row,
.line {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 12px 0;
}
.line {
  justify-content: space-between;
  flex-wrap: wrap;
  border-top: 1px solid var(--rule);
  padding-top: 12px;
}
.line > div {
  min-width: 0;
  flex: 1;
}
.line .row {
  justify-content: flex-end;
  flex-wrap: wrap;
}
button,
input {
  font: inherit;
  background: var(--paper);
  color: inherit;
  border: 1px solid var(--rule);
  border-radius: 10px;
  padding: 12px;
  min-width: 0;
}
button {
  cursor: pointer;
  white-space: nowrap;
  font-weight: 550;
}
button:hover {
  border-color: var(--ink);
}
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.row button {
  flex: 1;
}
input {
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin-top: 7px;
}
.row input {
  margin: 0;
  flex: 2;
}
label {
  display: block;
  margin: 16px 0;
}
button.primary {
  background: var(--ink);
  color: var(--base);
  width: 100%;
  margin-top: 10px;
  font-weight: 650;
}
.tabs {
  margin: 0 0 22px;
  background: var(--wash);
  border-radius: 12px;
  padding: 4px;
}
.tabs button,
.link {
  border: 0;
  background: none;
  color: var(--quiet);
}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .tabs button {
    transition: transform .18s var(--motion-pop), background-color .14s, color .14s, box-shadow .14s;
  }
  .tabs button:enabled:active { transform: scale(.96); }
  .tabs + form {
    transition: opacity .15s var(--motion-out);
    @starting-style { opacity: .6; }
  }
}
.tabs button[aria-pressed='true'] {
  background: var(--base);
  color: var(--ink);
  box-shadow: 0 1px 5px #0001;
}
.codes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
  gap: 8px;
}
.login-preferences {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  margin-block: -9px -8px;
  font-size: 13px;
  color: var(--quiet);
}
.login-preferences label { display: flex; align-items: center; gap: 7px; margin: 0; cursor: pointer; min-height: 32px; }
.login-preferences input { width: 15px; height: 15px; padding: 0; margin: 0; accent-color: var(--spot); }
.login-preferences label:hover { color: var(--ink); }
.login-preferences .link { padding: 0; min-height: 34px; }
.code-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.provider i, .provider-title i { width: 20px; height: 20px; background: currentColor; mask: var(--icon) center/contain no-repeat; }
.login-methods .provider[aria-busy="true"] { opacity: 1; cursor: progress; }
.github { --icon: url('@fortawesome/fontawesome-free/svgs/brands/github.svg'); }
.google { --icon: url('@fortawesome/fontawesome-free/svgs/brands/google.svg'); }
.privacy { text-align: center; width: fit-content; margin: 12px auto; padding: 10px; font-size: 13px; }
@media (max-width: 480px) {
  .identity { width: calc(100% - 28px); margin-top: 18px; }
}
</style>
