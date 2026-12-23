<script setup>
import { computed, watch, ref, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import {
  member,
  refreshMember,
  clearMember,
  unread,
  messages, messageTotal, inboxPage as page, inboxSize, selectInbox, inboxLoading, inboxError,
  center,
  inbox,
  stamp,
  article,
  home,
  settings,
  allowed,
  useAction,
} from './member'
import { getLenis } from '@/plugins/smoothScroll'
import { eventLabel } from './accountEvents'
import Avatar from './Avatar.vue'
import EditProfile from './EditProfile.vue'
import Preferences from './Preferences.vue'
import Bookshelf from './Bookshelf.vue'
import Activity from './Activity.vue'
import AccessPanel from './AccessPanel.vue'

const props = defineProps({ profile: Object, recovery: Boolean, attention: Boolean })
const route = useRoute()
const { busy, error, run } = useAction()
const tabs = {
  profile: '个人资料',
  library: '我的书架',
  inbox: '消息中心',
  activity: '年度足迹',
  preferences: '阅读与隐私',
  security: '登录与安全',
  access: '开发者与数据',
}
const icons = {
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  library: 'M4 4v16M8 4v16M12 7v13M15 4l5 16',
  inbox: 'M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM3 6l9 7 9-7',
  activity: 'M4 20V9m5 11V4m6 16v-7m5 7V7',
  preferences: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  security: 'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5ZM9 12l2 2 4-5',
  access: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
}
const menu = computed(() => !Object.hasOwn(tabs, route.query.tab) && route.hash !== '#grants')
function scrollToTop() {
  const scroll = getLenis()
  if (scroll) scroll.scrollTo(0, { immediate: true })
  else window.scrollTo(0, 0)
}
watch(() => [route.query.tab, route.hash], () => {
  if (!route.hash) scrollToTop()
}, { flush: 'post' })
const tab = computed(() =>
  route.hash === '#grants' ? 'security' : Object.hasOwn(tabs, route.query.tab) ? route.query.tab : 'profile',
)
const ready = computed(() => member.value && props.profile?.id === member.value.id)
const load = () => run(refreshMember)
watch(
  () => props.profile?.id,
  (id, previous) => {
    // 首次挂载时 /me 尚未返回，不清空导航栏已经加载的同账号资料。
    if (!id && !previous) return
    if (member.value && id !== member.value.id) clearMember()
    if (id && !props.recovery) load()
  },
  { immediate: true },
)
watch(() => props.recovery, active => { if (!active && props.profile) load() })
const onlyUnread = ref(true)
const pages = computed(() => Math.ceil((onlyUnread.value ? unread.value : messageTotal.value) / inboxSize))
watch(tab, (t) => {
  error.value = ''
  onlyUnread.value = true
  selectInbox(t === 'inbox' ? true : null)
}, { immediate: true })
onBeforeUnmount(() => { if (tab.value === 'inbox') selectInbox(null) })
function filterMessages(value) {
  onlyUnread.value = value
  selectInbox(value)
}
function changePage(next) {
  selectInbox(onlyUnread.value, next)
  scrollToTop()
}
const messageGroups = computed(() => {
  const groups = new Map()
  for (const item of messages.value) {
    const day = item.stamp ? new Date(Number(item.stamp) * 1000).toLocaleDateString('zh-CN') : '其他'
    if (!groups.has(day)) groups.set(day, [])
    groups.get(day).push(item)
  }
  return groups
})
function mark(item) {
  run(async () => {
    await center('read', { item })
    await inbox()
  })
}
</script>
<template>
  <slot v-if="recovery || !profile" />
  <div v-else class="member-space mc page-width" :class="{ 'show-menu': menu }">
    <aside>
      <h1 class="mobile-title">个人中心</h1>
      <div class="who">
        <Avatar :user="member || profile" :size="46" />
        <div>
          <strong>{{ member?.nickname || profile.username }}</strong
          ><small>@{{ profile.username }}</small>
        </div>
      </div>
      <router-link v-if="attention" class="mobile-title" to="/account?tab=security">请查看账号安全提示 ↗</router-link>
      <p v-if="error" class="mobile-title" role="alert">{{ error }} <button @click="load">重试</button></p>
      <nav aria-label="个人中心">
        <router-link
          v-for="(label, key) in tabs"
          :key="key"
          :to="{ path: '/account', query: { tab: key } }"
          :class="['menu-item', key]"
          :aria-current="key === tab ? 'page' : null"
        >
          <span class="menu-symbol" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path :d="icons[key]" /></svg>
          </span>
          {{ label }} <b v-if="key === 'inbox' && unread">{{ unread }}</b>
        </router-link>
        <router-link v-if="settings.public === '1' && allowed('pages')" class="visit-home" :to="home(profile.username)"
          ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6m0-6L9 15m1-10H5a1 1 0 0 0-1 1v13q0 1 1 1h13q1 0 1-1v-5"/></svg>
          查看主页</router-link
        >
      </nav>
    </aside>
    <div class="workspace" :data-tab="tab">
      <router-link class="center-back" to="/account"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>个人中心</router-link>
      <header class="row">
        <h1>{{ tabs[tab] }}</h1>
        <template v-if="ready && tab === 'profile'">
          <router-link v-if="settings.public === '1'" :to="home(member.username)">预览主页 ↗</router-link>
          <router-link v-else to="/account?tab=preferences">主页未公开 · 设置可见范围 ↗</router-link>
        </template>
      </header>
      <p v-if="error" role="alert">{{ error }} <button @click="load">重试</button></p>
      <p v-if="attention && tab !== 'security'">
        <router-link to="/account?tab=security">请查看账号安全提示 ↗</router-link>
      </p>
      <div v-if="!ready && busy" class="member-loading" role="status">正在读取个人设置…</div>
      <template v-if="ready">
        <EditProfile v-if="tab === 'profile'" :admin="Number(profile.role) === 1" />
        <Bookshelf v-if="tab === 'library'" />
        <Activity v-if="tab === 'activity'" />
        <Preferences v-if="tab === 'preferences'" />
        <section v-if="tab === 'inbox'" class="panel inbox-panel">
          <div class="row inbox-tools">
            <label><input type="checkbox" role="switch" :checked="onlyUnread" @change="filterMessages($event.target.checked)" />只看未读 <b>{{ unread }}</b></label>
            <button :disabled="busy || !unread" @click="mark('all')">全部已读</button>
          </div>
          <div v-if="(busy || inboxLoading) && !messages.length" class="member-loading" role="status">正在读取消息…</div>
          <p v-else-if="inboxError" role="alert">{{ inboxError }} <button @click="changePage(page)">重试</button></p>
          <div v-else-if="!messages.length && !error" class="settings-group center-empty">
            <span aria-hidden="true"></span>暂无{{ onlyUnread ? '未读' : '' }}消息
            <button v-if="onlyUnread && messageTotal" @click="filterMessages(false)">查看全部消息</button>
          </div>
          <section v-for="[day, items] in messageGroups" :key="day" class="message-group">
            <h2>{{ day }}</h2>
            <div class="settings-group">
              <div class="line item-row" v-for="m in items" :key="m.item" :class="{ unread: !Number(m.seen) }">
                <span class="item-symbol" :data-kind="m.item.split('-')[0]" aria-hidden="true"></span>
                <div class="item-copy">
                  <router-link v-if="m.postId" :to="article(m.postId)" @click="mark(m.item)">{{ m.title }} ↗</router-link>
                  <span v-else :title="m.item.startsWith('event-') ? m.title : undefined">{{
                    m.item.startsWith('event-') ? eventLabel(m.title) : m.title
                  }}</span>
                  <small>
                    {{ m.item.startsWith('event-') ? '账号活动' : m.item.startsWith('grant-') ? '应用授权' : m.postId ? '文章动态' : '站内通知' }}
                    · {{ m.stamp ? stamp(m.stamp).split(' ').pop() : '—' }}
                  </small>
                </div>
                <button v-if="!Number(m.seen)" :disabled="busy" @click="mark(m.item)">标为已读</button>
              </div>
            </div>
          </section>
          <nav v-if="pages > 1" class="inbox-pages" aria-label="消息分页">
            <button :disabled="page === 1" @click="changePage(page - 1)">上一页</button>
            <select aria-label="选择消息页码" :value="page" @change="changePage(Number($event.target.value))">
              <option v-for="n in pages" :key="n" :value="n">{{ n }} / {{ pages }}</option>
            </select>
            <button :disabled="page === pages" @click="changePage(page + 1)">下一页</button>
          </nav>
        </section>
        <AccessPanel
          v-if="tab === 'access' || tab === 'security'"
          :key="tab"
          :security="tab === 'security'"
          :profile="profile"
        />
      </template>
      <slot v-if="tab === 'security' || (!ready && !busy)" />
    </div>
  </div>
</template>
