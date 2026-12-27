<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import { WarningFilled } from '@element-plus/icons-vue'
import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'
const props = defineProps({ user: Object })
const emit = defineEmits(['changed'])
const members = ref(),
  announcement = ref(''),
  busy = ref(false),
  error = ref(''),
  status = ref('')
const switches = {
  library: '收藏、稍后读与点赞',
  notes: '私人笔记',
  comments: '站内评论',
  pages: '个人主页',
  tokens: 'API 令牌',
  assistant: '个人 AI 问答',
}
const commands = {
  avatar: '清除头像',
  nickname: '清除昵称',
  cover: '清除封面',
  reset: '重置验证器和通行密钥',
}
async function run(payload) {
  if (busy.value) return
  busy.value = true
  error.value = status.value = ''
  try {
    if (payload) {
      await api('center/manage', payload)
      if (payload.action === 'notice') announcement.value = ''
      status.value = '操作已生效'
      if (props.user) {
        emit('changed')
        return
      }
    }
    const result = await api('center/manage')
    for (const key of Object.keys(switches)) result.config[key] ??= '1'
    members.value = result
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  if (!props.user) run()
})
let disposed = false
let confirming = false
onBeforeUnmount(() => { disposed = true })
const verification = ref(null)
const verifyOpen = ref(false)
const nameInput = ref()
watch([() => props.user, members], () => { verifyOpen.value = false })

function confirmStep(event) {
  const pending = verification.value
  if (!pending || !verifyOpen.value || event.isComposing || event.repeat) return
  if (busy.value || !pending.isCurrent()) {
    verifyOpen.value = false
    return
  }
  if (!pending.checking) {
    pending.checking = true
    nextTick(() => nameInput.value?.focus())
    return
  }
  verifyOpen.value = false
  if (!pending.name || pending.name !== pending.username) {
    error.value = '用户名不匹配，已取消'
    return
  }
  return run({ ...pending.payload, confirm: pending.name, checked: '1' })
}

async function manage(action, row = {}) {
  if (busy.value || confirming || verification.value) return
  const payload = { action, id: String(row.id ?? row.uid ?? '') }
  if (action === 'config') Object.assign(payload, members.value.config)
  else if (action === 'notice') payload.body = announcement.value
  else {
    const username = row.username
    const currentUser = props.user
    const currentMembers = members.value
    const isCurrent = () => !disposed && currentUser === props.user && currentMembers === members.value
    const verify = action === 'reset' || action === 'close'
    const message = verify
      ? '请先通过可信渠道核实 ' + username + ' 的身份。' +
        (action === 'reset'
          ? '这会移除验证器、恢复码和通行密钥并撤销授权。'
          : '这会清除账号资料、凭据、评论、笔记与书架并禁用账号，无法撤销。')
      : '确认' +
        { ...commands, moderate: '移除这条评论', withdraw: '撤回此公告', reject: '退回注销申请' }[action] +
        '？'
    if (verify) {
      verification.value = {
        message, username, payload, checking: false, name: '',
        isCurrent: () => isCurrent() && row.username === username && String(row.id ?? row.uid ?? '') === payload.id,
      }
      verifyOpen.value = true
      return
    }
    confirming = true
    try {
      await ElMessageBox.confirm(message, '确认操作', {
        type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消',
      })
      if (!isCurrent()) return
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') error.value = e.message || String(e)
      return
    } finally {
      confirming = false
    }
  }
  return run(payload)
}
</script>
<template>
  <div class="member-controls">
    <p role="alert" v-if="error">{{ error }} <button v-if="!user" @click="run()">刷新</button></p>
    <p role="status" v-if="status">{{ status }}</p>
    <p role="status" v-else-if="busy && !user && !members">正在读取个人中心…</p>
    <fieldset :disabled="busy">
      <details v-if="user">
        <summary>资料与安全</summary>
        <div class="flex">
          <button v-for="(name, k) in commands" :key="k" @click="manage(k, user)">{{ name }}</button>
        </div>
      </details>
      <template v-else-if="members">
        <article class="page-card">
          <h2>用户概览</h2>
          <div class="flex stats">
            <strong>用户 {{ members.stats.total }}</strong>
            <span>近 7 天注册 {{ members.stats.joined }}</span
            ><span>近 7 天登录 {{ members.stats.active }}</span>
            <span
              >前 7 天新增用户中，近 7 天回访 {{ members.stats.retained }} / {{ members.stats.cohort }}</span
            >
          </div>
          <small class="instructions">功能关闭后禁止新增，用户可保留或删除原有私人内容。请在登录后 5 分钟内更改。</small>
          <div class="flex">
            <label v-for="(label, k) in switches" :key="k"
              ><input type="checkbox" v-model="members.config[k]" true-value="1" false-value="0" />
              {{ label }}</label
            >
          </div>
          <div class="flex restrictions">
            <label
              >昵称限制词
              <input maxlength="500" v-model="members.config.blocked" placeholder="多个词用逗号分隔"
            /></label>
            <button class="primary" @click="manage('config')">保存设置</button>
          </div>
        </article>
        <article class="page-card">
          <h2>站内公告</h2>
          <form class="flex" @submit.prevent="manage('notice')">
            <input
              required
              maxlength="450"
              v-model.trim="announcement"
              aria-label="公告内容"
              placeholder="所有登录用户均可见"
            /><button class="primary" :disabled="!announcement">发布公告</button>
          </form>
          <div v-for="n in members.notices" :key="n.id" class="entry">
            {{ n.body }}<button @click="manage('withdraw', n)">撤回</button>
          </div>
          <small v-if="!members.notices.length">暂无公告</small>
        </article>
        <article class="page-card">
          <h2>待处理注销</h2>
          <div v-for="c in members.closures" :key="c.uid" class="entry">
            {{ c.username }} · {{ new Date(c.requested * 1000).toLocaleString() }}
            <div class="flex">
              <button @click="manage('reject', c)">退回</button
              ><button class="danger" @click="manage('close', c)">核实后注销</button>
            </div>
          </div>
          <small v-if="!members.closures.length">暂无申请</small>
        </article>
        <article class="page-card">
          <h2>站内评论 · 最近 100 条</h2>
          <div v-for="c in members.comments" :key="c.id" class="entry">
            <div>
              <small
                >{{ c.username }} · {{ c.title }} · {{ new Date(c.created * 1000).toLocaleString() }}</small
              >{{ c.body }}
            </div>
            <button class="danger" @click="manage('moderate', c)">移除</button>
          </div>
          <small v-if="!members.comments.length">暂无评论。原有 Twikoo 评论仍独立管理。</small>
        </article>
      </template>
      <p v-else-if="busy">正在读取…</p>
    </fieldset>
    <el-dialog
      v-if="verification"
      v-model="verifyOpen"
      append-to-body
      width="420px"
      :title="verification.checking ? '核实身份' : '确认操作'"
      @close="verifyOpen = false"
      @closed="verification = null"
    >
      <div class="verification-steps">
        <div class="verification-warning" :aria-hidden="verification.checking">
          <el-icon color="var(--el-color-warning)" :size="22"><WarningFilled /></el-icon>
          <span>{{ verification.message }}</span>
        </div>
        <div class="verification-name" :aria-hidden="!verification.checking">
          再次输入该用户名确认
          <el-input
            ref="nameInput"
            v-model="verification.name"
            :disabled="!verification.checking"
            aria-label="再次输入该用户名确认"
            autocomplete="off"
            @keydown.enter="confirmStep"
          />
        </div>
      </div>
      <template #footer>
        <el-button @click="verifyOpen = false">取消</el-button>
        <el-button :type="verification.checking ? 'danger' : 'primary'" @click="confirmStep">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<style scoped>
/* 两步共用同一个网格位置，按较高内容预留空间，避免切换时按钮跳动。 */
.verification-steps {
  display: grid;
  align-items: center;
}
.verification-steps > div {
  grid-area: 1 / 1;
  min-width: 0;
}
.verification-warning {
  display: flex;
  align-items: center;
  gap: 10px;
}
.verification-name {
  display: grid;
  gap: 8px;
}
.verification-steps > [aria-hidden='true'] {
  visibility: hidden;
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .verification-steps > div {
    transition: opacity .14s var(--admin-ease);
  }
  .verification-steps > [aria-hidden='true'] {
    transition-property: opacity, visibility;
  }
}
.member-controls {
  min-width: 0;
  max-width: 100%;
}
fieldset {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
summary {
  width: fit-content;
}
details .flex {
  margin-top: 8px;
  padding: var(--panel-padding);
  border-radius: 8px;
  background: var(--wash);
}
p {
  margin-bottom: 8px;
}
[role='status'] {
  color: var(--note);
}
.stats {
  padding: var(--panel-padding);
  margin-bottom: 10px;
  border-radius: 8px;
  background: var(--paper);
  font-variant-numeric: tabular-nums;
}
.stats > span {
  padding-left: 8px;
  border-left: 1px solid var(--rule);
}
.instructions,
form {
  margin-bottom: 8px;
}
.restrictions {
  margin-top: 8px;
}
.restrictions label,
form input {
  flex: 1 1 220px;
  min-width: 0;
}
.restrictions label {
  flex-wrap: wrap;
}
.restrictions input {
  flex: 1 1 150px;
}
@media (max-width: 768px) {
  summary {
    width: 100%;
    text-align: center;
    align-content: center;
  }
  .restrictions label,
  .restrictions button,
  form button {
    flex-basis: 100%;
  }
  details button {
    flex: auto;
  }
}
</style>
