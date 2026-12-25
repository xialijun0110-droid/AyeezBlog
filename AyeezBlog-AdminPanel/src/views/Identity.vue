<script setup>
import ListSearch from '@/components/ListSearch.vue'
import MemberAdmin from './MemberAdmin.vue'
import { onMounted, ref, reactive } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { readPageState, savePageState } from '@/utils/navigation'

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
function change(user, action, role) {
  if (!confirm('确认变更 ' + user.username + ' 的账户？该账号会被强制下线，应用授权将失效。')) return
  run(async () => {
    await request('manage/user', {
      id: String(user.id),
      action,
      role: String(role),
      status: user.status ? '0' : '1',
    })
    await load()
  })
}
function toggleDraft(role) {
  if (!confirm('修改该角色的草稿权限？关闭时会清除该角色已有的应用授权。')) return
  run(async () => {
    await request('manage/permission', {
      role: String(role.role_id),
      draft: role.scopes.includes('blog:draft') ? '0' : '1',
    })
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
  if (!confirm('确认移除 ' + client.client_name + ' 及其授权记录？')) return
  run(async () => {
    await request('manage/revoke', { id: client.id })
    result.value = null
    await load()
  })
}
function toggleRegistration() {
  const value = !options.value.registration
  if (!confirm(value ? '允许访客通过图形验证码注册读者账号？' : '暂停新账号注册？现有账号仍可登录。')) return
  run(async () => {
    options.value = await request('manage/registration', { open: String(value) })
  })
}
onMounted(() => run())
</script>
<template>
  <section class="identity">
    <small>XIA / IDENTITY</small>
    <h1>认证与权限</h1>
    <div class="flex">
      <button
        v-for="name in tabs"
        :key="name"
        :aria-pressed="tab === name"
        @click="selectTab(name)"
      >
        {{ name }}
      </button>
      <button :disabled="busy" @click="run()">刷新 ↻</button>
    </div>
    <p role="alert" v-if="error">{{ error }}</p>
    <p role="status" v-if="busy && (!data || (tab === '认证设置' && !options))">正在读取…</p>
    <template v-if="data">
      <article v-if="tab === '用户'">
        <ListSearch v-model="q" label="搜索账号" button-text="查询" placeholder="用户名、昵称或邮箱"
          :search="() => navigate(0)" :busy="busy" page-only />
        <div class="entry" v-for="user in data.users" :key="user.id">
          <div>
            <img v-if="user.avatar" :src="user.avatar" alt="" width="38" height="38" referrerpolicy="no-referrer" style="border-radius:50%;vertical-align:middle;margin-right:8px"/>
            <strong v-if="user.nickname">{{ user.nickname }} · </strong><strong>{{ user.username }} · #{{ user.id }}</strong> {{ user.email }}
            <small
              >{{ user.status ? '启用' : '禁用' }} · {{ user.mfa ? '验证器已绑定' : '未绑定验证器' }} ·
              {{ user.sessions }} 个会话 · {{ user.last_login_at || '暂无登录' }}</small
            >
          </div>
          <div class="flex">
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
        <p v-if="!data.users.length">没有匹配的账号</p>
        <div class="flex">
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
      <article v-if="tab === '角色权限'">
        <p>管理员可管理站点与应用。编辑和读者均不可进入后台。</p>
        <div class="entry" v-for="role in data.roles" :key="role.role_id">
          <strong>{{ role.title }}</strong><code>{{ role.scopes }}</code>
          <button v-if="Number(role.role_id) !== 1" :disabled="busy" @click="toggleDraft(role)">
            {{ role.scopes.includes('blog:draft') ? '关闭草稿权限' : '允许创建草稿' }}
          </button>
        </div>
      </article>
      <article v-if="tab === '授权应用'">
        <h2>OAuth 2.0 / OpenID Connect</h2>
        <p v-if="options">授权码模式 · PKCE S256　<a :href="options.issuer + '/.well-known/openid-configuration'"
          target="_blank" rel="noopener noreferrer">查看服务发现文档 ↗</a></p>
        <p>填写应用实际使用的回调地址。仅在本地调试时使用 HTTP 回环地址。勾选应用需要的最小权限。</p>
        <form @submit.prevent="create">
          <div class="flex">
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
          <button @click="revoke(c)">撤销并移除</button>
        </div>
      </article>
      <article v-if="tab === '登录日志'">
        <div class="entry" v-for="(e, i) in data.events" :key="i">
          <div>
            <strong>{{ e.action }}</strong> · {{ e.uid || '匿名' }} · {{ e.created }} · {{ e.source
            }}<small>{{ e.device }}</small>
          </div>
        </div>
      </article>
      <MemberAdmin v-if="tab === '个人中心'" :key="revision" />
      <article v-if="tab === '认证设置' && options">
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
    </template>
  </section>
</template>
<style scoped>
.identity {
  max-width: 1100px;
  margin: auto;
  color: var(--ink);
  font-size: 14px;
  overflow-wrap: anywhere;
}
h1 {
  font-size: 28px;
  margin: 8px 0 20px;
}
h2 {
  font-size: 18px;
}
small {
  display: block;
  font: 12px/1.8 var(--mono);
  color: var(--quiet);
}
.flex,
.entry {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  align-items: center;
  margin: 12px 0;
}
.entry {
  justify-content: space-between;
  padding: 16px 0;
  border-top: 1px solid var(--rule);
  margin: 0;
}
.entry > div {
  min-width: 0;
}
.list-search { margin: 12px 0; }
article {
  margin-top: 20px;
  background: var(--base);
  border: 1px solid var(--rule);
  border-radius: 14px;
  padding: clamp(14px, 3vw, 28px);
}
button,
input,
select {
  background: var(--paper);
  color: inherit;
  border-radius: 10px;
  border: 1px solid var(--rule);
  padding: 10px;
  font: inherit;
  max-width: 100%;
}
input[type='url'] {
  flex: 1;
  min-width: 160px;
}
button {
  cursor: pointer;
}
button:hover {
  border-color: var(--ink);
}
button:disabled {
  opacity: 0.45;
}
button[aria-pressed='true'],
.primary {
  background: var(--ink);
  color: var(--base);
}
.notice {
  padding: 18px;
  background: var(--wash);
  border-left: 4px solid var(--spot);
  margin: 20px 0;
}
code {
  display: block;
  margin: 8px 0;
}
[role='alert'] {
  color: #bd4a3e;
}
a {
  color: inherit;
  text-decoration: underline;
}
</style>
