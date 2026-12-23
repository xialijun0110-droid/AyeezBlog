<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getLenis } from '@/plugins/smoothScroll'
import AuthStage from '../../../AyeezBlog-AuthUI/AuthStage.vue'
import AuthField from '../../../AyeezBlog-AuthUI/AuthField.vue'
import AuthCaptcha from '../../../AyeezBlog-AuthUI/AuthCaptcha.vue'

import AuthChallenge from '../../../AyeezBlog-AuthUI/AuthChallenge.vue'
import FactorSetup from '../../../AyeezBlog-AuthUI/FactorSetup.vue'
import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'

const stage = ref(null)
const router = useRouter()
const route = useRoute()
const query = route.query
const options = ref(null),
  profile = ref(null),
  setup = ref(null),
  codes = ref([])
const busy = ref(false),
  message = ref(''),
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
const provider = { github: 'GitHub', google: 'Google' }
const useEmail = computed(() => options.value?.email && ['email', 'register', 'reset'].includes(mode.value))
const signup = computed(() => mode.value === 'register')
const imageMode = computed(() => !profile.value && ['register', 'email', 'password'].includes(mode.value))
const showImage = computed(() => imageMode.value && !(useEmail.value && form.ticket))
const challenge = ref(null)
const answer = ref('')
const target = sessionStorage.getItem('xia-return')
const retryAt = ref(0)
const cooldown = ref(0)
const retryLabel = computed(() => Math.floor(cooldown.value / 60) + ':' + String(cooldown.value % 60).padStart(2, '0'))
const captchaInput = ref(null)
const pending = typeof query.continue === 'string' ? query.continue : query.step ? target : ''
const connecting = pending?.startsWith('/oauth2/authorize?')
const workspace = connecting && new URLSearchParams(pending.split('?')[1]).get('scope')?.split(' ').includes('mcp:access')
const adminLogin = query.admin === '1' || workspace || (query.step && target === 'admin')

function blocked(e) {
  if (!e.retryAfter) return false
  cooldown.value = e.retryAfter
  retryAt.value = Date.now() + e.retryAfter * 1000
  challenge.value = null
  answer.value = error.value = ''
  return true
}
async function refreshImage() {
  if (!showImage.value || cooldown.value) return
  answer.value = ''
  challenge.value = null
  try {
    challenge.value = await api(signup.value ? 'captcha' : 'login/captcha')
  } catch (e) {
    if (!blocked(e)) error.value = e.message
  }
}
function verification() {
  return { captchaId: challenge.value?.id, captcha: answer.value }
}
const timer = setInterval(() => {
  if (countdown.value) countdown.value--
  if (cooldown.value && !busy.value) {
    cooldown.value = Math.max(0, Math.ceil((retryAt.value - Date.now()) / 1000))
    if (!cooldown.value && showImage.value) run(refreshImage)
  }
}, 1000)
onUnmounted(() => clearInterval(timer))
async function run(task) {
  if (busy.value) return
  busy.value = true
  error.value = message.value = ''
  try {
    await task()
  } catch (e) {
    if (imageMode.value && blocked(e)) return
    error.value = e.message
    if (imageMode.value && options.value) {
      if (useEmail.value && form.ticket) {
        form.ticket = form.code = ''
      }
      await refreshImage()
    }
  } finally {
    busy.value = false
    if (showImage.value && error.value.includes('图形验证码')) {
      requestAnimationFrame(() => captchaInput.value?.focus())
    }
  }
}
function clear() {
  Object.assign(form, { ticket: '', code: '', password: '', totp: '' })
  setup.value = null
  section.value = ''
}
async function choose(value) {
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
  mode.value = value
  // 登录与注册分别计数。切换场景后以服务端返回的锁定状态为准。
  answer.value = ''
  challenge.value = null
  cooldown.value = retryAt.value = 0
  if (showImage.value) {
    if (busy.value) await refreshImage()
    else await run(refreshImage)
  }
}
function resume() {
  const next = sessionStorage.getItem('xia-return')
  sessionStorage.removeItem('xia-return')
  if (next?.startsWith('/oauth2/authorize?')) return location.replace(next)
  if (next === 'admin') {
    if (Number(profile.value?.role) !== 1) error.value = '当前账号没有管理权限'
    else
      location.replace(
        import.meta.env.DEV
          ? location.protocol +
              '//' +
              location.hostname +
              ':' +
              (import.meta.env.VITE_ADMIN_PORT || '45174') +
              '/admin/'
          : '/admin/',
      )
  }
}
onMounted(() =>
  run(async () => {
    options.value = await api('options')
    if (query.admin === '1') sessionStorage.setItem('xia-return', 'admin')
    else if (typeof query.continue === 'string' && query.continue.startsWith('/oauth2/authorize?'))
      sessionStorage.setItem('xia-return', query.continue)
    else if (!query.step && target) sessionStorage.removeItem('xia-return')
    if (query.step === 'mfa') return choose('mfa')
    if (query.step === 'failed') error.value = '第三方登录未完成。首次使用请先注册，已有账号请登录后绑定。'
    mode.value =
      options.value.email && localStorage.getItem('xia-method') !== 'password' ? 'email' : 'password'
    const current = await api('me')
    if (current && query.step === 'ok' && !error.value && (!adminLogin || Number(current.role) === 1)) {
      await stage.value?.celebrate()
    }
    profile.value = current
    if (current && query.recovered === '1') {
      message.value = '已使用恢复码，请尽快重新绑定验证器。'
      router.replace({ path: '/account' })
    } else if (current && !error.value) resume()
    else if (!profile.value && options.value.registration && query.register === '1' && !adminLogin) {
      mode.value = 'register'
    }
    if (showImage.value) await refreshImage()
  }),
)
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
    challenge.value = null
    answer.value = ''
    countdown.value = 60
    message.value = '验证码已发送，5 分钟内有效。'
  })
}
function submit() {
  run(async () => {
    const paths = {
      email: 'login/email',
      password: 'login/password',
      register: 'register',
      reset: 'password/reset',
    }
    const result = await api(paths[mode.value], showImage.value ? { ...form, ...verification() } : { ...form })
    if (mode.value === 'reset') {
      await choose('password')
      message.value = '密码已修改，请重新登录。'
      return
    }
    if (['email', 'password'].includes(mode.value)) localStorage.setItem('xia-method', mode.value)
    if (result.next === 'mfa') return choose('mfa')
    if (result.next === 'enroll') {
      clear()
      challenge.value = null
      answer.value = ''
      setup.value = result.setup
      mode.value = 'enroll'
      return
    }
    clear()
    const current = await api('me')
    if (!current) throw Error('登录未生效，请检查浏览器是否允许本站 Cookie。')
    // 二次验证分支已提前返回，只有会话生效后才播放成功动效。
    if (!adminLogin || Number(current.role) === 1) await stage.value?.celebrate()
    if (!stage.value) return
    profile.value = current
    resume()
  })
}
function verified(current, recovery) {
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
function startProvider(name) {
  if (showImage.value && !captchaInput.value?.reportValidity()) return
  social(name)
}
function social(name) {
  run(async () => {
    const link = await api('provider/' + name, { intent: profile.value ? 'bind' : signup.value ? 'register' : 'login', ...verification() })
    location.assign(link.url)
  })
}
function logout(all = false) {
  run(async () => {
    await api(all ? 'logout-all' : 'logout', {})
    sessionStorage.removeItem('xia-return')
    location.replace('/account')
  })
}
function security(action, params = {}) {
  run(async () => {
    if (
      ['disable', 'unbind', 'regenerate', 'device', 'grant', 'enable', 'password', 'bind'].includes(action) &&
      !window.confirm('确认本次安全变更？关联的会话或旧凭据可能立即失效。')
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
  <AuthChallenge v-if="!profile && !codes.length && (mode === 'mfa' || mode === 'enroll')" :admin="!!adminLogin"
    :setup="setup" @back="choose('password')" @verified="verified" @saved="saved" />
  <AuthStage v-else-if="options && !profile && !codes.length" ref="stage" :admin="!!adminLogin" :signup="signup"
    :failure="error || !!cooldown"
    :title="mode === 'reset' || signup ? names[mode] : connecting ? '授权登录' : adminLogin ? '后台登录' : '欢迎回来'">
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="workspace">请使用管理员账号登录，再确认 XIA-MCP 的访问权限。</p>
    <p v-else-if="adminLogin">请使用管理员账号登录。</p>
    <p v-else-if="connecting">登录后请核对应用名称和授权范围。</p>
    <fieldset :disabled="busy">
      <div v-if="options.email && !signup && mode !== 'reset'" class="row tabs">
        <button v-for="key in ['email', 'password']" :key="key" :aria-pressed="mode === key" @click="choose(key)">
          {{ names[key] }}
        </button>
      </div>
      <form :key="mode" @submit.prevent="submit" autocomplete="off">
        <AuthField v-if="mode === 'password' || signup" id="auth-username" icon="user" label="用户名"
          v-model.trim="form.username" required autocomplete="off" autocapitalize="none" spellcheck="false"
          :maxlength="signup ? 40 : 50" :pattern="signup ? '[a-zA-Z0-9_\\-]{3,40}' : undefined"
          :hint="signup ? '3 至 40 位字母、数字、横线或下划线' : ''" />
        <AuthField v-if="useEmail" id="auth-email" label="邮箱" icon="mail" type="email" required
          v-model.trim="form.email" autocomplete="email" hint="you@example.com" />
        <AuthField v-if="mode !== 'email'" id="auth-password" icon="lock" label="密码"
          required v-model="form.password" type="password"
          :minlength="mode === 'password' ? undefined : 12"
          :autocomplete="mode === 'password' ? 'current-password' : 'new-password'"
          :hint="mode === 'password' ? '' : '至少 12 位'" />
        <button v-if="options.email && mode === 'password'" type="button" class="forgot link"
          @click="choose('reset')">忘记密码</button>
        <AuthCaptcha v-if="showImage" ref="captchaInput" v-model="answer" :busy="busy"
          :challenge="challenge" :retry="cooldown ? retryLabel : ''" @refresh="run(refreshImage)" />
        <div v-if="useEmail" class="code-row">
          <AuthField id="auth-code" icon="key" label="邮箱验证码"
            required v-model.trim="form.code" inputmode="numeric"
            autocomplete="one-time-code" maxlength="6"
            hint="6 位验证码" />
          <button type="button"
            :disabled="!form.email || !!countdown || (showImage && (!challenge || !!cooldown))" @click="send">
            {{ countdown ? countdown + ' s' : form.ticket && imageMode ? '重新验证' : '获取验证码' }}
          </button>
        </div>
        <AuthField v-if="mode === 'reset'" id="auth-totp" label="验证器动态码（已开启时必填）" icon="key"
          v-model="form.totp" maxlength="6" inputmode="numeric" />
        <p v-if="error" role="alert">{{ error }}</p>
        <button class="cta" :disabled="(useEmail && !form.ticket) || (showImage && (!challenge || !!cooldown))">
          {{ busy ? '请稍候…' : signup || mode === 'reset' ? names[mode] : '登录' }}
        </button>
      </form>
      <template v-if="mode !== 'reset' && !form.ticket">
        <button v-for="name in options.providers" :key="name" type="button" class="provider"
          :disabled="showImage && (!challenge || !!cooldown)" @click="startProvider(name)">
          <i :class="name" aria-hidden="true"></i>用 {{ provider[name] }} {{ signup ? '注册' : '登录' }}
        </button>
      </template>
      <div v-if="signup || mode === 'reset'" class="alternate">
        <button type="button" @click="choose('password')">返回登录 ↗</button>
      </div>
      <div v-else-if="options.registration && !adminLogin" class="alternate">
        还没有账号？ <button type="button" @click="choose('register')">注册账号 ↗</button>
      </div>
    </fieldset>
  </AuthStage>
  <section v-else class="identity" :class="{ wide: profile && !codes.length }">
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error && (profile || !options)" role="alert">{{ error }}</p>
    <article v-if="codes.length">
      <h1>保存恢复码</h1>
      <p>只显示一次，每个恢复码只能用一次。请离线保存，不要分享。</p>
      <div class="codes">
        <code v-for="c in codes" :key="c">{{ c }}</code>
      </div>
      <button class="primary" @click="closeCodes">我已安全保存</button>
    </article>
    <article v-else-if="!options">
      <p>{{ error ? '请联系站点管理员或稍后重试。' : '正在连接认证服务…' }}</p>
    </article>
    <template v-else>
      <div class="line">
        <h1>{{ profile.username }}</h1>
        <button @click="logout()">退出登录</button>
      </div>
      <p>
        账号 #{{ profile.id }} · {{ profile.email || '尚未绑定邮箱' }} ·
        {{ ['读者', '管理员', '编辑'][profile.role] }}
      </p>
      <fieldset :disabled="busy">
        <article>
          <h2>登录与安全</h2>
          <p>修改安全设置需要在最近 5 分钟内登录。更换身份凭据后，请重新登录。</p>
          <div class="line" v-for="name in options.providers" :key="name">
            <strong>{{ provider[name] }}</strong>
            <button v-if="profile.identities.includes(name)" @click="security('unbind', { provider: name })">
              解除绑定
            </button>
            <button v-else @click="social(name)">绑定账号 ↗</button>
          </div>
          <div class="line">
            <strong>账号凭据</strong>
            <div class="row">
              <button @click="edit('password')">设置密码</button>
              <button v-if="options.email" @click="edit('bind')">绑定邮箱</button>
            </div>
          </div>
          <form
            v-if="section === 'password'"
            @submit.prevent="security('password', { password: form.password })"
          >
            <label
              >新密码<input
                v-model="form.password"
                type="password"
                autocomplete="new-password"
                minlength="12"
                required /></label
            ><button>保存密码</button>
          </form>
          <form
            v-if="section === 'bind'"
            @submit.prevent="security('bind', { email: form.email, ticket: form.ticket, code: form.code })"
          >
            <label>新邮箱<input v-model="form.email" type="email" required /></label>
            <div class="row">
              <input aria-label="邮箱验证码" v-model="form.code" placeholder="邮箱验证码" required />
              <button type="button" :disabled="!!countdown" @click="send">
                {{ countdown || '获取验证码' }}</button><button>绑定</button>
            </div>
          </form>
          <div class="line" v-if="!setup">
            <strong>验证器 · {{ profile.mfa ? '已开启' : '未绑定' }}</strong>
            <button @click="security('setup')">{{ profile.mfa ? '重新绑定' : '启用验证器' }}</button>
          </div>
          <p v-if="!profile.mfa && !setup">可选。开启后，每次登录都需要手机验证器的 6 位动态码。</p>
          <FactorSetup v-if="setup" :key="setup.ticket" :setup="setup" :busy="busy"
            @confirm="code => security('enable', { ticket: setup.ticket, code })" />
          <button v-if="setup" @click="clear()">取消绑定</button>
          <p v-if="profile.mfa && !profile.codes" role="status">暂无可用恢复码。建议现在生成并离线保存，以便更换手机时登录。</p>
          <template v-if="profile.mfa && !setup">
            <div class="line">
              <span>剩余 {{ profile.codes }} 个恢复码</span
              ><button @click="security('regenerate')">生成新恢复码</button>
            </div>
            <div class="row" v-if="Number(profile.role) !== 1">
              <input v-model="form.code" placeholder="当前动态码" aria-label="关闭验证器动态码" /><button
                @click="security('disable', { code: form.code })"
              >
                关闭验证器
              </button>
            </div>
          </template>
        </article>
        <article>
          <div class="line">
            <h2>登录设备</h2>
            <button @click="logout(true)">全部退出</button>
          </div>
          <div class="line" v-for="s in profile.sessions" :key="s.device">
            <div>
              {{ s.method }} · {{ new Date(s.seen * 1000).toLocaleString() }}<small>{{ s.agent }}</small>
            </div>
            <span v-if="Number(s.here)">本机</span
            ><button v-else @click="security('device', { device: s.device })">下线</button>
          </div>
          <h2 id="grants">已授权应用</h2>
          <p v-if="profile.grants.length">撤销后应用将无法继续访问，重新登录时需要再次授权。</p>
          <p v-if="!profile.grants.length">暂无授权</p>
          <div class="line" v-for="g in profile.grants" :key="g.id">
            <div>
              {{ g.client_name }}<small>{{ g.authorities }}</small>
            </div>
            <button @click="security('grant', { client: g.id })">撤销授权</button>
          </div>
          <h2>近期活动</h2>
          <small v-for="e in profile.events" :key="e.created + e.action"
            >{{ e.created }} · {{ e.action }} · {{ e.source }}</small
          >
        </article>
      </fieldset>
    </template>
    <router-link class="privacy" to="/privacy">隐私政策 ↗</router-link>
  </section>
</template>

<style scoped>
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
.forgot { justify-self: end; margin-block: -15px; }
.code-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.provider i { width: 20px; height: 20px; background: currentColor; mask: var(--icon) center/contain no-repeat; }
.github { --icon: url('@fortawesome/fontawesome-free/svgs/brands/github.svg'); }
.google { --icon: url('@fortawesome/fontawesome-free/svgs/brands/google.svg'); }
.privacy { text-align: center; width: fit-content; margin: 12px auto; padding: 10px; font-size: 13px; }
@media (max-width: 480px) {
  .identity { width: calc(100% - 28px); margin-top: 18px; }
}
</style>
