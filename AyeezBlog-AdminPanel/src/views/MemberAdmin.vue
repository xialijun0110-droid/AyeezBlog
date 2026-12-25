<script setup>
import { onMounted, ref } from 'vue'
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
function manage(action, row = {}) {
  const payload = { action, id: String(row.id ?? row.uid ?? '') }
  if (action === 'config') Object.assign(payload, members.value.config)
  else if (action === 'notice') payload.body = announcement.value
  else if (action === 'reset' || action === 'close') {
    if (
      !confirm(
        '请先通过可信渠道核实 ' +
          row.username +
          ' 的身份。' +
          (action === 'reset'
            ? '这会移除验证器、恢复码和通行密钥并撤销授权。'
            : '这会清除账号资料、凭据、评论、笔记与书架并禁用账号，无法撤销。'),
      )
    )
      return
    payload.confirm = prompt('再次输入该用户名确认')
    if (payload.confirm !== row.username) {
      error.value = '用户名不匹配，已取消'
      return
    }
    payload.checked = '1'
  } else if (
    !confirm(
      '确认' +
        { ...commands, moderate: '移除这条评论', withdraw: '撤回此公告', reject: '退回注销申请' }[action] +
        '？',
    )
  )
    return
  run(payload)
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
        <article>
          <h2>用户概览</h2>
          <div class="flex">
            <strong>用户 {{ members.stats.total }}</strong>
            <span>近 7 天注册 {{ members.stats.joined }}</span
            ><span>近 7 天登录 {{ members.stats.active }}</span>
            <span
              >前 7 天新增用户中，近 7 天回访 {{ members.stats.retained }} / {{ members.stats.cohort }}</span
            >
          </div>
          <small>功能关闭后禁止新增，用户可保留或删除原有私人内容。请在登录后 5 分钟内更改。</small>
          <div class="flex">
            <label v-for="(label, k) in switches" :key="k"
              ><input type="checkbox" v-model="members.config[k]" true-value="1" false-value="0" />
              {{ label }}</label
            >
          </div>
          <div class="flex">
            <label
              >昵称限制词
              <input maxlength="500" v-model="members.config.blocked" placeholder="多个词用逗号分隔"
            /></label>
            <button @click="manage('config')">保存设置</button>
          </div>
        </article>
        <article>
          <h2>站内公告</h2>
          <form class="flex" @submit.prevent="manage('notice')">
            <input
              required
              maxlength="450"
              v-model.trim="announcement"
              aria-label="公告内容"
              placeholder="所有登录用户均可见"
            /><button :disabled="!announcement">发布公告</button>
          </form>
          <div v-for="n in members.notices" :key="n.id" class="entry">
            {{ n.body }}<button @click="manage('withdraw', n)">撤回</button>
          </div>
          <small v-if="!members.notices.length">暂无公告</small>
        </article>
        <article>
          <h2>待处理注销</h2>
          <div v-for="c in members.closures" :key="c.uid" class="entry">
            {{ c.username }} · {{ new Date(c.requested * 1000).toLocaleString() }}
            <div class="flex">
              <button @click="manage('reject', c)">退回</button
              ><button @click="manage('close', c)">核实后注销</button>
            </div>
          </div>
          <small v-if="!members.closures.length">暂无申请</small>
        </article>
        <article>
          <h2>站内评论 · 最近 100 条</h2>
          <div v-for="c in members.comments" :key="c.id" class="entry">
            <div>
              <small
                >{{ c.username }} · {{ c.title }} · {{ new Date(c.created * 1000).toLocaleString() }}</small
              >{{ c.body }}
            </div>
            <button @click="manage('moderate', c)">移除</button>
          </div>
          <small v-if="!members.comments.length">暂无评论。原有 Twikoo 评论仍独立管理。</small>
        </article>
      </template>
      <p v-else-if="busy">正在读取…</p>
    </fieldset>
  </div>
</template>
<style scoped>
fieldset {
  border: none;
  padding: 0;
  margin: 0;
  min-width: 0;
}
summary {
  cursor: pointer;
}
article {
  padding: 22px;
  margin-top: 18px;
  background: var(--base);
  border: 1px solid var(--rule);
  border-radius: 14px;
}
h2 {
  font-size: 18px;
}
small {
  display: block;
  color: var(--quiet);
}
.flex,
.entry {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: center;
  margin: 12px 0;
}
.entry {
  justify-content: space-between;
  padding: 12px 0;
  border-top: 1px dashed var(--rule);
}
button,
input:not([type='checkbox']) {
  border: 1px solid var(--rule);
  background: var(--paper);
  padding: 10px;
  border-radius: 9px;
  color: var(--ink);
  max-width: 100%;
  font: inherit;
}
button {
  cursor: pointer;
}
button:hover {
  background: var(--wash);
}
form input {
  flex: 1;
}
[role='alert'] {
  color: var(--danger);
}
</style>
