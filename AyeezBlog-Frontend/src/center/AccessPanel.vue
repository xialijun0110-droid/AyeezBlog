<script setup>
import { t } from '../i18n/index.js'
import CountedInput from './CountedInput.vue'
import MemberPrompt from './MemberPrompt.vue'
import { computed, onMounted, ref, reactive } from 'vue'
import { center, stamp, allowed, member, useAction } from './member'
import { passkey } from '../../../AyeezBlog-AuthUI/passkey.js'
const props = defineProps({ security: Boolean, profile: Object })
const keys = ref(null),
  access = ref(),
  label = ref(''),
  secret = ref('')
const checks = computed(() => [
  ['验证器', props.profile.mfa, t('已开启'), t('未开启')],
  ['恢复码', props.profile.codes, t('剩余 ' + props.profile.codes + ' 个', props.profile.codes + ' left'), t('暂无可用')],
  ['邮箱', props.profile.email, t('已绑定', 'Linked'), t('未绑定', 'Not linked')],
  ['通行密钥', keys.value?.length, t('已添加'), t(keys.value ? '未添加' : error.value ? '读取失败' : '读取中…')],
])
const form = reactive({ label: '', scope: 'profile', days: '30' })
const { busy, error, status, run } = useAction()
async function load() {
  if (props.security) keys.value = await center('keys')
  else access.value = await center('access')
}
onMounted(() => run(load))
function add() {
  if (!keys.value) return
  if (keys.value.some((k) => k.label === label.value.trim())) {
    error.value = '请换一个设备名称'
    return
  }
  run(async () => {
    await passkey('add', { label: label.value.trim() })
    label.value = ''
    await load()
  }, '通行密钥已添加')
}
function modify(path, data, question) {
  if (question && !confirm(t(question))) return
  run(async () => {
    secret.value = ''
    const response = await center(path, data)
    if (response.token) {
      secret.value = response.token
      form.label = ''
    }
    await load()
  }, '已更新')
}
function close() {
  if (access.value.closing) return modify('closure', { action: 'cancel' }, '撤回注销申请？')
  confirming.value = true
}
const confirming = ref(false)
function requestClosure(username) {
  confirming.value = false
  if (username) modify('closure', { username })
}
function download() {
  run(async () => {
    const [library, messages, keys] = await Promise.all(
      [center('library'), recentMessages(), center('keys')],
    )
    const { username, email, identities, events, grants } = props.profile
    const data = { ...member.value, username, email, identities, events, grants, library, messages, keys }
    for (const key of ['avatar', 'cover']) {
      if (!data[key]?.startsWith('/api/auth/center/image/')) continue
      const r = await fetch(data[key])
      if (!r.ok) throw Error('图片读取失败，请刷新重试')
      const blob = await r.blob()
      data[key] = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = 'xia-' + username + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  })
}

// 数据导出沿用最近 150 条的范围，只在用户主动导出时逐页读取。
async function recentMessages() {
  const items = []
  for (let page = 1; page <= 3; page++) {
    const data = await center('messages?size=50&page=' + page)
    items.push(...data.items)
    if (items.length >= data.total) break
  }
  return items
}
</script>
<template>
  <section class="panel">
    <div v-if="busy && !(security ? keys : access)" class="member-loading" role="status">
      {{ security ? $t('正在读取安全设置…') : $t('正在读取开发者设置…') }}
    </div>
    <fieldset v-else :disabled="busy">
      <template v-if="security">
        <h2>{{ $t('安全检查') }}</h2>
        <ul class="security-checks">
          <li v-for="[name, ok, active, inactive] in checks" :key="name">
            <svg viewBox="0 0 24 24" aria-hidden="true" :class="{ verified: ok }">
              <circle cx="12" cy="12" r="10" />
              <path :d="ok ? 'M7.5 12l3 3 6-6' : 'M8 12h8'" />
            </svg>
            <div>{{ $t(name) }}<small>{{ ok ? active : inactive }}</small></div>
          </li>
        </ul>
        <h2>{{ $t('通行密钥') }}</h2>
        <div class="settings-group">
          <p>{{ $t('使用指纹、面容或设备解锁登录。已开启的二次验证仍然有效。请在登录后 5 分钟内增删。') }}</p>
          <form class="actions key-form" @submit.prevent="add">
            <CountedInput v-model="label" :label="$t('设备名称')" :limit="60" required :placeholder="$t('设备名称，如我的 Mac')" />
            <button class="primary" :disabled="!keys">{{ $t('添加通行密钥') }}</button>
          </form>
          <div class="line" v-for="key in keys" :key="key.label">
            <span
              >{{ key.label }}<small>{{ stamp(key.created) }}</small></span
            >
            <button
              @click="modify('keys/remove', { label: key.label }, '移除后此密钥无法再登录本站，确认移除？')"
            >
              {{ $t('移除') }}
            </button>
          </div>
        </div>
      </template>
      <template v-else-if="access">
        <h2>{{ $t('个人 API 令牌') }}</h2>
        <div class="settings-group">
          <p>{{ $t('令牌只允许读取指定内容。请在登录后 5 分钟内操作，不要公开令牌。') }}</p>
          <form v-if="allowed('tokens')" @submit.prevent="modify('token', { ...form, label: form.label.trim() })">
            <CountedInput v-model="form.label" :label="$t('令牌名称')" :limit="50" required />
            <div class="pairs">
              <label
                >{{ $t('权限') }}<select v-model="form.scope">
                  <option value="profile">{{ $t('基础资料') }}</option>
                  <option value="bookmarks">{{ $t('收藏列表') }}</option>
                </select></label
              >
              <label
                >{{ $t('有效期') }}<select v-model="form.days">
                  <option v-for="d in [7, 30, 90]" :value="String(d)" :key="d">{{ d }} {{ $t('天', 'days') }}</option>
                </select></label
              >
            </div>
            <div class="actions"><button class="primary">{{ $t('生成令牌') }}</button></div>
            <small>GET /api/auth/center/v1/{{ form.scope }} · Authorization: Bearer &lt;{{ $t('令牌') }}&gt;</small>
          </form>
          <div role="status" v-if="secret">
            <p>{{ $t('仅显示一次，请立即妥善保管') }}</p>
            <code>{{ secret }}</code> <button @click="secret = ''">{{ $t('已保存，隐藏') }}</button>
          </div>
          <div v-for="t in access.tokens" :key="t.id" class="line">
            <div>
              {{ t.label }} · {{ t.scope
              }}<small>{{ $t('到期') }} {{ stamp(t.expires) }} {{ $t('· 最近使用') }} {{ stamp(t.used) }}</small>
            </div>
            <button @click="modify('token', { action: 'remove', id: t.id }, '撤销后无法恢复，继续？')">
              {{ $t('撤销', 'Revoke') }}
            </button>
          </div>
          <div class="line">
            <router-link to="/account?tab=security#grants">{{ $t('管理 OAuth 授权与 XIA-MCP ↗') }}</router-link>
          </div>
        </div>
        <h2>{{ $t('数据与账号') }}</h2>
        <div class="settings-group">
          <p>{{ $t('JSON 文件含个人资料、设置、书架、笔记和近期消息等信息，请妥善保管。') }}</p>
          <div class="actions">
            <button @click="download">{{ $t('导出我的数据') }}</button>
            <button v-if="Number(profile.role) !== 1" @click="close">
              {{ access.closing ? $t('撤回注销申请') : $t('申请注销') }}
            </button>
            <small v-else>{{ $t('站长需先交接管理权限才能注销。') }}</small>
          </div>
        </div>
        <MemberPrompt v-if="confirming" :label="$t('用户名')" :limit="50" required
          @cancel="confirming = false" @confirm="requestClosure">
          <p>{{ $t('审批后将禁用账号，清除身份信息、站内评论、笔记和收藏。建议先导出数据。请输入用户名确认。') }}</p>
        </MemberPrompt>
      </template>
      <p v-if="busy">{{ $t('处理中…') }}</p>
      <p role="alert" v-if="error">{{ $t(error) }} <button @click="run(load)">{{ $t('重新读取') }}</button></p>
      <p v-if="status" role="status">{{ $t(status) }}</p>
    </fieldset>
  </section>
</template>
