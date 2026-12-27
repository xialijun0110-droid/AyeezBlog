<script setup>
import ListSearch from '@/components/ListSearch.vue'
import MemberAdmin from './MemberAdmin.vue'
import { ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { onBeforeUnmount, onMounted, ref, reactive } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { readPageState, savePageState, vFadeOnChange } from '@/utils/navigation'

const data = ref(),
  options = ref(),
  error = ref(''),
  busy = ref(false),
  result = ref()
const revision = ref(0)
const tabs = ['用户', '角色权限', '授权应用', '登录日志', '个人中心', '认证设置']
const previous = readPageState()
const tab = ref(tabs.includes(previous.tab) ? previous.tab : '用户'),
  q = ref(''),
  page = ref(Number.isSafeInteger(previous.page) && previous.page >= 0 ? previous.page : 0)
// 账号查询可能含邮箱，仅保留未筛选的页码。
onBeforeRouteLeave((to, from) => savePageState(from, { tab: tab.value, page: q.value ? 0 : page.value }))
const scopes = ['openid', 'profile', 'email', 'blog:read', 'blog:draft', 'mcp:access']
const form = reactive({ name: '', redirect: '', type: 'server', scopes: ['openid', 'profile'] })
async function request(path, body) {
  const r = await fetch('/api/auth/' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Ayeez-Admin-Request': '1' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await r.json().catch(() => ({}))
  if (!r.ok)
    throw Error(
      json.message ||
        (r.status === 404 ? '统一认证尚未启用。请先完成数据库迁移。' : '无法加载，请重新登录。'),
    )
  return json
}
async function load(target = page.value, refreshOptions = true) {
  data.value = await request('manage?q=' + encodeURIComponent(q.value) + '&page=' + target)
  page.value = target
  revision.value++
  if (refreshOptions || !options.value) options.value = await request('options')
}
async function run(action = load) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function selectTab(name) {
  if (tab.value === name) return
  tab.value = name
  result.value = null
}
async function navigate(value) {
  if (busy.value) return
  await run(() => load(value, false))
  if (!error.value) return data.value.users.length
}
function selectRole(user, event) {
  change(user, 'role', event.target.value)
  event.target.value = user.role
}
let confirming = false
let disposed = false
onBeforeUnmount(() => { disposed = true })
async function confirmChange(message, action) {
  if (busy.value || confirming) return
  const currentTab = tab.value
  const currentRevision = revision.value
  confirming = true
  try {
    await ElMessageBox.confirm(message, '确认操作', {
      type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消',
    })
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') error.value = e.message || String(e)
    return
  } finally {
    confirming = false
  }
  // 等待确认期间离开页面或刷新列表时，原操作对象已失效。
  if (disposed || currentTab !== tab.value || currentRevision !== revision.value) return
  return run(action)
}
function change(user, action, role) {
  const message = '确认变更 ' + user.username + ' 的账户？该账号会被强制下线，应用授权将失效。'
  const payload = {
    id: String(user.id),
    action,
    role: String(role),
    status: user.status ? '0' : '1',
  }
  return confirmChange(message, async () => {
    await request('manage/user', payload)
    await load()
  })
}
function toggleDraft(role) {
  const payload = {
    role: String(role.role_id),
    draft: role.scopes.includes('blog:draft') ? '0' : '1',
  }
  return confirmChange('修改该角色的草稿权限？关闭时会清除该角色已有的应用授权。', async () => {
    await request('manage/permission', payload)
    await load()
  })
}
function create() {
  run(async () => {
    result.value = await request('manage/clients', { ...form, scopes: form.scopes.join(' ') })
    await load()
  })
}
function revoke(client) {
  const id = client.id
  return confirmChange('确认移除 ' + client.client_name + ' 及其授权记录？', async () => {
    await request('manage/revoke', { id })
    result.value = null
    await load()
  })
}
function toggleRegistration() {
  const value = !options.value.registration
  const message = value ? '允许访客通过图形验证码注册读者账号？' : '暂停新账号注册？现有账号仍可登录。'
  return confirmChange(message, async () => {
    options.value = await request('manage/registration', { open: String(value) })
  })
}
onMounted(() => run())
</script>
<template>
  <section class="identity">
    <header>
      <h1 class="page-title">认证与权限</h1>
      <el-button :icon="Refresh" :loading="busy" :disabled="busy" @click="run()">刷新</el-button>
    </header>
    <div class="identity-tabs" role="group" aria-label="认证与权限">
      <button
        v-for="name in tabs"
        :key="name"
        type="button"
        :aria-pressed="tab === name"
        @click="selectTab(name)"
      >
        {{ name }}
      </button>
    </div>
    <p role="alert" v-if="error">{{ error }}</p>
    <p role="status" v-if="busy && (!data || (tab === '认证设置' && !options))">正在读取…</p>
    <div v-if="data" v-fade-on-change="tab">
      <article v-if="tab === '用户'" class="page-card">
        <ListSearch v-model="q" label="搜索账号" button-text="查询" placeholder="用户名、昵称或邮箱"
          :search="() => navigate(0)" :busy="busy" page-only />
        <div class="entry" v-for="user in data.users" :key="user.id">
          <div class="account">
            <img v-if="user.avatar" :src="user.avatar" alt="" width="36" height="36" referrerpolicy="no-referrer" />
            <div>
              <strong v-if="user.nickname">{{ user.nickname }} · </strong><strong>{{ user.username }}</strong>
              <span class="account-id">#{{ user.id }} {{ user.email }}</span>
              <small>
                <span :class="{ danger: !user.status }">{{ user.status ? '启用' : '禁用' }}</span> ·
                {{ user.mfa ? '验证器已绑定' : '未绑定验证器' }} ·
                {{ user.sessions }} 个会话 · {{ user.last_login_at || '暂无登录' }}
              </small>
            </div>
          </div>
          <div class="flex account-actions">
            <select
              :aria-label="user.username + ' 的角色'"
              :value="user.role"
              @change="selectRole(user, $event)"
            >
              <option v-for="role in data.roles" :key="role.role_id" :value="role.role_id">
                {{ role.title }}
              </option>
            </select>
            <button @click="change(user, 'status')">{{ user.status ? '禁用' : '启用' }}</button>
            <button @click="change(user, 'revoke')">强制下线</button>
            <MemberAdmin v-if="Number(user.role)!==1" :user="user" @changed="run()" />
          </div>
        </div>
        <el-empty v-if="!data.users.length" description="没有匹配的账号" />
        <div class="flex pager">
          <button
            :disabled="busy || !page"
            @click="navigate(page - 1)"
          >
            上一页</button
          >{{ page + 1
          }}<button
            :disabled="busy || data.users.length < 30"
            @click="navigate(page + 1)"
          >
            下一页
          </button>
        </div>
      </article>
      <article v-if="tab === '角色权限'" class="page-card">
        <p>管理员可管理站点与应用。编辑和读者均不可进入后台。</p>
        <div class="entry" v-for="role in data.roles" :key="role.role_id">
          <strong>{{ role.title }}</strong><code>{{ role.scopes }}</code>
          <button v-if="Number(role.role_id) !== 1" :disabled="busy" @click="toggleDraft(role)">
            {{ role.scopes.includes('blog:draft') ? '关闭草稿权限' : '允许创建草稿' }}
          </button>
        </div>
      </article>
      <article v-if="tab === '授权应用'" class="page-card">
        <h2>OAuth 2.0 / OpenID Connect</h2>
        <p v-if="options">授权码模式 · PKCE S256　<a :href="options.issuer + '/.well-known/openid-configuration'"
          target="_blank" rel="noopener noreferrer">查看服务发现文档 ↗</a></p>
        <p>填写应用实际使用的回调地址。仅在本地调试时使用 HTTP 回环地址。勾选应用需要的最小权限。</p>
        <form @submit.prevent="create">
          <div class="flex client-fields">
            <input v-model="form.name" required placeholder="应用名称" aria-label="应用名称" />
            <select v-model="form.type" aria-label="客户端类型">
              <option value="server">后端应用</option>
              <option value="public">公共客户端</option>
            </select>
            <input
              required
              type="url"
              v-model.trim="form.redirect"
              placeholder="完整回调地址"
              aria-label="完整回调地址"
            />
          </div>
          <div class="flex">
            <label v-for="scope in scopes" :key="scope"
              ><input type="checkbox" :value="scope" v-model="form.scopes" :disabled="scope === 'openid'" />
              {{ scope }}</label
            >
          </div>
          <button class="primary" :disabled="busy">创建应用</button>
        </form>
        <div class="notice" v-if="result">
          <p>Client ID · {{ result.clientId }}</p>
          <p v-if="result.secret">客户端密钥仅展示一次，请保存在服务端密钥配置中。</p>
          <code>{{ result.secret }}</code><button @click="result = null">完成</button>
        </div>
        <div class="entry" v-for="c in data.clients" :key="c.id">
          <div>
            <strong>{{ c.client_name }}</strong> · {{ c.client_id
            }}<small>{{ c.redirect_uris }} · {{ c.scopes }}</small>
          </div>
          <button class="danger" @click="revoke(c)">撤销并移除</button>
        </div>
      </article>
      <article v-if="tab === '登录日志'" class="page-card">
        <el-empty v-if="data.events?.length === 0" description="暂无登录日志" />
        <div class="entry" v-for="(e, i) in data.events" :key="i">
          <div>
            <strong>{{ e.action }}</strong> · {{ e.uid || '匿名' }} · {{ e.created }} · {{ e.source
            }}<small>{{ e.device }}</small>
          </div>
        </div>
      </article>
      <MemberAdmin v-if="tab === '个人中心'" :key="revision" />
      <article v-if="tab === '认证设置' && options" class="page-card">
        <h2>账号注册</h2>
        <div class="entry" v-if="options.registrationAllowed">
          <div><strong>{{ options.registration ? '开放注册' : '已暂停注册' }}</strong>
            <small>注册需通过 4 位数字图形验证码，默认仅授予读者权限。</small></div>
          <button :disabled="busy" @click="toggleRegistration">{{ options.registration ? '暂停注册' : '开放注册' }}</button>
        </div>
        <p v-else>当前环境未开放注册。</p>
        <h2>登录方式</h2>
        <div
          class="entry"
          v-for="(value, key) in {
            邮箱验证码: options.email,
            GitHub: options.providers.includes('github'),
            Google: options.providers.includes('google'),
            管理员双因素认证: true,
          }"
          :key="key"
        >
          {{ key }}<strong>{{ value ? '已配置' : '未开启' }}</strong>
        </div>
        <p>签发地址 · {{ options.issuer }}</p>
        <p>敏感凭据仅在服务端配置。调整权限和应用前，请在 5 分钟内重新登录。</p>
        <a :href="options.issuer + '/account?tab=security'" target="_blank" rel="noopener noreferrer">个人安全中心 ↗</a>
      </article>
    </div>
  </section>
</template>
<style scoped>
.identity {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  color: var(--ink);
  font-size: 14px;
  overflow-wrap: anywhere;
}
header,
.identity :deep(:where(.flex, .entry)) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
header,
.identity :deep(.entry) {
  justify-content: space-between;
}
.identity-tabs {
  display: flex;
  gap: 16px;
  border-bottom: 1px solid var(--rule);
}
.identity-tabs button {
  position: relative;
  padding: 0 4px;
  min-height: 38px;
  background: transparent;
  border: 0;
  color: var(--quiet);
  font: inherit;
  cursor: pointer;
}
.identity-tabs button::after {
  content: '';
  position: absolute;
  inset: auto 4px -1px;
  height: 3px;
  background: var(--spot);
  border-radius: 3px;
  transform: scaleX(0);
}
.identity-tabs button:hover,
.identity-tabs [aria-pressed='true'] {
  color: var(--ink);
}
.identity-tabs [aria-pressed='true'] {
  font-weight: 600;
}
.identity-tabs [aria-pressed='true']::after {
  transform: scaleX(1);
}
@media (prefers-reduced-motion: no-preference) {
  .identity-tabs button::after {
    transition: transform 160ms var(--admin-ease);
  }
}
.identity :deep(h2) {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 8px;
}
.entry + h2,
p + h2 {
  margin-top: 12px;
}
.identity :deep(small),
.account-id,
p {
  color: var(--quiet);
  font-size: 13px;
}
.identity :deep(small) {
  display: block;
  margin-top: 3px;
}
.account-id {
  margin-left: 6px;
}
.identity :deep(.entry) {
  padding: 10px 0;
  border-top: 1px solid var(--thin);
}
.identity :deep(.entry:first-child) {
  padding-top: 0;
  border-top: 0;
}
.identity :deep(.entry:last-child) {
  padding-bottom: 0;
}
.identity :deep(.entry > div) {
  min-width: 0;
}
.account {
  display: flex;
  align-items: center;
  flex: 1 1 240px;
  gap: 10px;
}
.account img {
  flex: none;
  object-fit: cover;
  border-radius: 50%;
}
.account-actions {
  max-width: 100%;
}
.account-actions:has(details[open]),
.account-actions .member-controls:has(details[open]) {
  flex-basis: 100%;
}
.list-search,
form,
p,
.notice {
  margin-bottom: 12px;
}
p:last-child,
.identity > p {
  margin-bottom: 0;
}
.pager {
  justify-content: center;
  padding-top: 12px;
  border-top: 1px solid var(--thin);
  font-variant-numeric: tabular-nums;
}
form {
  display: grid;
  gap: 8px;
}
.client-fields input[type='url'] {
  flex: 1 1 180px;
}
form .primary {
  justify-self: start;
}
/* 用户列表和个人中心共用原生控件，保留搜索栏的 Element Plus 样式。 */
.identity :deep(:where(button:not(.el-button, [aria-pressed]), summary, input:not([type='checkbox'], .el-input__inner), select)) {
  max-width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: 5px 10px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  background: var(--base);
  color: var(--ink);
  font: inherit;
}
.identity :deep(:is(button:not(.el-button):enabled, summary, select:enabled, label)) {
  cursor: pointer;
}
.identity :deep(:is(button:not(.el-button, [aria-pressed]):enabled, summary):hover) {
  border-color: var(--field-hover);
  background: var(--wash);
}
.identity :deep(:is(button:not(.el-button), summary, a):focus-visible) {
  outline: 2px solid var(--note);
  outline-offset: 2px;
}
.identity :deep(button:not(.el-button):disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}
.identity :deep(button.primary) {
  background: var(--ink);
  color: var(--base);
  border-color: var(--ink);
}
.identity :deep(button.primary:enabled:hover) {
  background: var(--el-color-primary-light-3);
}
.identity :deep(label) {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  gap: 6px;
}
.identity :deep(input[type='checkbox']) {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--note);
}
.identity :deep(.danger),
.identity :deep([role='alert']) {
  color: var(--danger);
}
.notice {
  padding: var(--panel-padding);
  background: var(--wash);
  border-left: 3px solid var(--spot);
  border-radius: 8px;
}
code {
  font-size: 13px;
}
.notice code {
  display: block;
  margin-bottom: 8px;
}
a {
  color: var(--note);
  text-underline-offset: 3px;
}
@media (max-width: 768px) {
  header .el-button {
    min-height: 44px;
  }
  .identity-tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    border-bottom: 0;
  }
  .identity-tabs button {
    border-radius: 8px;
    background: var(--base);
    min-height: 44px;
  }
  .identity-tabs [aria-pressed='true'] {
    background: color-mix(in srgb, var(--spot) 18%, var(--base));
  }
  .identity-tabs button::after {
    inset: auto 30% 0;
  }
  .identity .account-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
  .account-actions .member-controls:has(details[open]),
  .account-actions button:last-child {
    grid-column: 1 / -1;
  }
  .client-fields > *,
  form .primary {
    width: 100%;
  }
  .identity :deep(:where(button:not(.el-button), summary, input:not([type='checkbox'], .el-input__inner), select, label)) {
    min-height: 44px;
  }
}
</style>
